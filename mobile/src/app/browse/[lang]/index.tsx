import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text } from "react-native";

import { AppButton, Heading, Screen, mobileStyles } from "@/components/Ui";
import { mc } from "@/lib/copy";
import { loadCatalog } from "@/lib/catalog";
import type { Catalog } from "@shared/catalog";
import { isLang, type Lang } from "@shared/i18n/locales";
import { LEVEL_SHORT } from "@shared/i18n/dictionary";

export default function BrowseLevelsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ lang?: string }>();
  const lang = isLang(params.lang) ? params.lang : null;
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!lang) {
      router.replace("/");
      return;
    }
    loadCatalog()
      .then((result) => {
        if (active) {
          setCatalog(result.catalog);
          setOffline(result.offline);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : mc("error", lang));
      });
    return () => {
      active = false;
    };
  }, [lang, router]);

  if (!lang) return null;
  if (!catalog && !error) return <Screen><ActivityIndicator /></Screen>;

  return (
    <Screen>
      <Link href="/" style={mobileStyles.muted}>{mc("back", lang)}</Link>
      <Heading>{mc("levels", lang)}</Heading>
      {offline ? <Text style={mobileStyles.muted}>{mc("offline", lang)}</Text> : null}
      {error ? <Text accessibilityRole="alert" style={mobileStyles.error}>{error}</Text> : null}
      {(["al", "ol", "grade"] as const).map((level) => (
        <AppButton
          key={level}
          label={LEVEL_SHORT[level][lang]}
          onPress={() => router.push({ pathname: "/browse/[lang]/[level]", params: { lang, level } })}
        />
      ))}
      <AppButton label={mc("library", lang)} secondary onPress={() => router.push("/library")} />
      <AppButton label={mc("account", lang)} secondary onPress={() => router.push("/account")} />
    </Screen>
  );
}
