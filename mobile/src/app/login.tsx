import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text, TextInput } from "react-native";

import { AppButton, Heading, Screen, mobileStyles } from "@/components/Ui";
import { TurnstileChallenge } from "@/components/TurnstileChallenge";
import { apiJson, apiUrl } from "@/lib/api";
import { mc } from "@/lib/copy";
import { AUTH_URL } from "@/lib/config";
import { authClient } from "@/lib/auth-client";
import { appConfigResponseSchema } from "@shared/resources";
import { isLang } from "@shared/i18n/locales";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ lang?: string }>();
  const lang = isLang(params.lang) ? params.lang : "en";
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [challengeKey, setChallengeKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiJson<unknown>("/api/v1/config")
      .then((response) => {
        const parsed = appConfigResponseSchema.parse(response);
        if (active) setSiteKey(parsed.turnstileSiteKey);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : mc("error", lang));
      });
    return () => {
      active = false;
    };
  }, [lang]);

  async function googleSignIn() {
    setBusy(true);
    setError(null);
    try {
      const result = await authClient.signIn.social({ provider: "google", callbackURL: "/library" });
      if (result.error) throw new Error(result.error.message || mc("error", lang));
      router.replace("/library");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : mc("error", lang));
      setBusy(false);
    }
  }

  async function sendCode() {
    const value = email.trim().toLowerCase();
    if (!EMAIL_RE.test(value)) {
      setError(mc("invalidEmail", lang));
      return;
    }
    if (!turnstileToken) {
      setError(mc("verifyHuman", lang));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`${AUTH_URL}/email-otp/send-verification-otp`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Origin: new URL(apiUrl("/")).origin,
          "x-turnstile-token": turnstileToken,
        },
        body: JSON.stringify({ email: value, type: "sign-in" }),
      });
      setTurnstileToken("");
      setChallengeKey((key) => key + 1);
      if (!response.ok) throw new Error(response.status === 429 ? mc("tooManyRequests", lang) : mc("error", lang));
      setEmail(value);
      setStep("code");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : mc("error", lang));
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode() {
    if (!/^\d{6}$/.test(code)) {
      setError(mc("invalidCode", lang));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await authClient.$fetch("/sign-in/email-otp", {
        method: "POST",
        body: { email, otp: code },
      });
      if (result.error) throw new Error(result.error.message || mc("error", lang));
      router.replace("/library");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : mc("error", lang));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Link href="/" style={mobileStyles.muted}>{mc("back", lang)}</Link>
      <Heading>{mc("signIn", lang)}</Heading>
      <Text style={mobileStyles.muted}>{mc("passwordless", lang)}</Text>
      {error ? <Text accessibilityRole="alert" style={mobileStyles.error}>{error}</Text> : null}
      {step === "email" ? (
        <>
          <AppButton label={mc("continueGoogle", lang)} disabled={busy} onPress={() => void googleSignIn()} />
          <TextInput
            accessibilityLabel={mc("email", lang)}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            maxLength={200}
            onChangeText={setEmail}
            placeholder={mc("email", lang)}
            style={mobileStyles.field}
            value={email}
          />
          {siteKey ? <TurnstileChallenge key={challengeKey} siteKey={siteKey} onToken={setTurnstileToken} /> : null}
          <AppButton label={mc("sendCode", lang)} disabled={busy || !turnstileToken} onPress={() => void sendCode()} secondary />
        </>
      ) : (
        <>
          <Text style={mobileStyles.muted}>{mc("codeSent", lang, { email })}</Text>
          <TextInput
            accessibilityLabel={mc("code", lang)}
            autoComplete="one-time-code"
            keyboardType="number-pad"
            maxLength={6}
            onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 6))}
            placeholder={mc("code", lang)}
            style={mobileStyles.field}
            value={code}
          />
          <AppButton label={mc("verify", lang)} disabled={busy || code.length !== 6} onPress={() => void verifyCode()} />
          <AppButton label={mc("chooseEmail", lang)} secondary onPress={() => setStep("email")} />
        </>
      )}
    </Screen>
  );
}
