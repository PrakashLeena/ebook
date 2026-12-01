import { Link, useLocalSearchParams, useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";
import { Alert, Text, TextInput, View } from "react-native";

import { AppButton, Card, Heading, Screen, mobileStyles } from "@/components/Ui";
import { apiJson, ApiError } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { mc } from "@/lib/copy";
import { accountResponseSchema, type AccountProfile, type AccountSession } from "@shared/account";
import { isLang, LANGS, type Lang, type Level } from "@shared/i18n/locales";
import { GRADE_LABEL, LEVEL_SHORT, MEDIUM_LABEL } from "@shared/i18n/dictionary";

const LANGUAGE_NAME: Record<Lang, Record<Lang, string>> = {
  en: { en: "English", si: "ඉංග්‍රීසි", ta: "ஆங்கிலம்" },
  si: { en: "Sinhala", si: "සිංහල", ta: "சிங்களம்" },
  ta: { en: "Tamil", si: "දෙමළ", ta: "தமிழ்" },
};

export default function AccountScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ lang?: string }>();
  const [storedLang, setStoredLang] = useState<Lang>("en");
  const [langOverride, setLangOverride] = useState<Lang | null>(null);
  const lang = langOverride ?? (isLang(params.lang) ? params.lang : storedLang);
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [phone, setPhone] = useState("");
  const [medium, setMedium] = useState<Lang>("en");
  const [level, setLevel] = useState<Level | "">("");
  const [grade, setGrade] = useState<number | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAccount = useCallback(async () => {
    try {
      const response = accountResponseSchema.parse(await apiJson<unknown>("/api/account", { authenticated: true }));
      setProfile(response.profile);
      setSessions(response.sessions);
      setPhone(response.profile.phone ?? "");
      setMedium(response.profile.preferredMedium ?? response.profile.preferredLang ?? "en");
      setLevel(response.profile.level ?? "");
      setGrade(response.profile.grade ?? "");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        router.replace({ pathname: "/login", params: { lang } });
        return;
      }
      setError(cause instanceof Error ? cause.message : mc("error", lang));
    }
  }, [lang, router]);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem("ebook.language")
      .then((value) => {
        if (active && isLang(value)) setStoredLang(value);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : mc("error", lang));
      });
    return () => {
      active = false;
    };
  }, [lang]);

  async function saveProfile() {
    setBusy(true);
    setError(null);
    try {
      const response = accountResponseSchema.parse(
        await apiJson<unknown>("/api/account", {
          method: "PATCH",
          authenticated: true,
          body: { phone: phone.trim() || undefined, preferredMedium: medium, level: level || undefined, grade: grade || undefined },
        }),
      );
      setProfile(response.profile);
      setSessions(response.sessions);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : mc("error", lang));
    } finally {
      setBusy(false);
    }
  }

  async function changeAppLanguage(value: Lang) {
    try {
      await AsyncStorage.setItem("ebook.language", value);
      setStoredLang(value);
      setLangOverride(value);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : mc("error", lang));
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error(result.error.message);
      router.replace("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : mc("error", lang));
    } finally {
      setBusy(false);
    }
  }

  async function revokeSession(session: AccountSession) {
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/account/sessions/${encodeURIComponent(session.id)}`, { method: "DELETE", authenticated: true });
      await loadAccount();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : mc("error", lang));
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete() {
    Alert.alert(mc("deleteAccount", lang), mc("deleteConfirm", lang), [
      { text: mc("cancel", lang), style: "cancel" },
      {
        text: mc("deleteAccount", lang),
        style: "destructive",
        onPress: () => void deleteAccount(),
      },
    ]);
  }

  async function deleteAccount() {
    setBusy(true);
    setError(null);
    try {
      await apiJson("/api/account", { method: "DELETE", authenticated: true });
      await Promise.all([SecureStore.deleteItemAsync("ebookapp_cookie"), SecureStore.deleteItemAsync("ebookapp_session_data")]);
      router.replace("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : mc("error", lang));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Link href="/" style={mobileStyles.muted}>{mc("back", lang)}</Link>
      <Heading>{mc("account", lang)}</Heading>
      {error ? <Text accessibilityRole="alert" style={mobileStyles.error}>{error}</Text> : null}
      <Card>
        <Text style={mobileStyles.title}>{mc("appLanguage", lang)}</Text>
        <View style={mobileStyles.row}>
          {LANGS.map((value) => (
            <AppButton key={value} secondary={lang !== value} label={LANGUAGE_NAME[value][lang]} onPress={() => void changeAppLanguage(value)} />
          ))}
        </View>
      </Card>
      {profile ? (
        <Card>
          <Text style={mobileStyles.title}>{profile.name || profile.email}</Text>
          <Text style={mobileStyles.muted}>{profile.email}</Text>
          <TextInput
            accessibilityLabel={mc("phone", lang)}
            keyboardType="phone-pad"
            maxLength={20}
            onChangeText={setPhone}
            placeholder={mc("phone", lang)}
            style={mobileStyles.field}
            value={phone}
          />
          <Text style={mobileStyles.muted}>{mc("chooseMedium", lang)}</Text>
          <View style={mobileStyles.row}>
            {LANGS.map((value) => (
              <AppButton key={value} secondary={medium !== value} label={MEDIUM_LABEL[value][lang]} onPress={() => setMedium(value)} />
            ))}
          </View>
          <Text style={mobileStyles.muted}>{mc("levels", lang)}</Text>
          <View style={mobileStyles.row}>
            {(["al", "ol", "grade"] as const).map((value) => (
              <AppButton key={value} secondary={level !== value} label={LEVEL_SHORT[value][lang]} onPress={() => setLevel(value)} />
            ))}
          </View>
          {level === "grade" ? (
            <View style={mobileStyles.row}>
              {[6, 7, 8, 9, 10].map((value) => (
                <AppButton key={value} secondary={grade !== value} label={GRADE_LABEL(value)[lang]} onPress={() => setGrade(value)} />
              ))}
            </View>
          ) : null}
          <AppButton label={mc("save", lang)} disabled={busy} onPress={() => void saveProfile()} />
        </Card>
      ) : null}

      <Heading>{mc("devices", lang)}</Heading>
      {sessions.map((session) => (
        <Card key={session.id}>
          <Text style={mobileStyles.muted}>{session.userAgent || "Device"}</Text>
          <Text style={mobileStyles.muted}>{new Date(session.createdAt).toLocaleDateString()}</Text>
          {session.current ? <Text style={mobileStyles.title}>{mc("currentDevice", lang)}</Text> : null}
          <AppButton label={mc("remove", lang)} disabled={busy || session.current} secondary onPress={() => void revokeSession(session)} />
        </Card>
      ))}
      <AppButton label={mc("signOut", lang)} disabled={busy} onPress={() => void signOut()} />
      <AppButton label={mc("deleteAccount", lang)} disabled={busy} secondary onPress={confirmDelete} />
    </Screen>
  );
}
