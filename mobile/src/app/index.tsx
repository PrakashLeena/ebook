import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { AppButton, Heading, Screen, mobileStyles } from "@/components/Ui";
import { mc } from "@/lib/copy";
import { LANGS, type Lang } from "@shared/i18n/locales";
import { MEDIUM_LABEL } from "@shared/i18n/dictionary";

const LANGUAGE_KEY = "ebook.language";

export default function WelcomeScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(LANGUAGE_KEY)
      .then((value) => {
        if (!active) return;
        if (LANGS.includes(value as Lang)) router.replace({ pathname: "/browse/[lang]", params: { lang: value } });
        else setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : mc("error", "en"));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function chooseLanguage(lang: Lang) {
    try {
      await AsyncStorage.setItem(LANGUAGE_KEY, lang);
      router.replace({ pathname: "/browse/[lang]", params: { lang } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : mc("error", lang));
    }
  }

  if (loading) {
    return (
      <Screen>
        <View style={mobileStyles.centered}>
          <ActivityIndicator />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <Heading>{mc("appName", "en")}</Heading>
      <Text style={mobileStyles.title}>{mc("chooseMedium", "en")}</Text>
      {error ? <Text accessibilityRole="alert" style={mobileStyles.error}>{error}</Text> : null}
      {LANGS.map((lang) => (
        <AppButton key={lang} label={MEDIUM_LABEL[lang][lang]} onPress={() => void chooseLanguage(lang)} />
      ))}
    </Screen>
  );
}
