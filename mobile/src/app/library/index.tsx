import AsyncStorage from "@react-native-async-storage/async-storage";
import { Link, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Text } from "react-native";

import { AppButton, Card, Heading, Screen, mobileStyles } from "@/components/Ui";
import { apiJson, ApiError } from "@/lib/api";
import { mc } from "@/lib/copy";
import { libraryListResponseSchema, type LibraryItem } from "@shared/library";
import { type Lang, isLang } from "@shared/i18n/locales";

export default function LibraryScreen() {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>("en");
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const result = libraryListResponseSchema.parse(await apiJson<unknown>("/api/library", { authenticated: true }));
      setItems(result.items);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        router.replace({ pathname: "/login", params: { lang } });
      } else {
        setError(cause instanceof Error ? cause.message : mc("error", lang));
      }
    } finally {
      setBusy(false);
    }
  }, [lang, router]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem("ebook.language")
      .then((value) => {
        if (active && isLang(value)) setLang(value);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : mc("error", lang));
      });
    return () => {
      active = false;
    };
  }, [lang]);

  if (busy) return <Screen><ActivityIndicator /></Screen>;

  return (
    <Screen>
      <Link href="/" style={mobileStyles.muted}>{mc("back", lang)}</Link>
      <Heading>{mc("library", lang)}</Heading>
      {error ? <Text accessibilityRole="alert" style={mobileStyles.error}>{error}</Text> : null}
      {items.map((item) => {
        const title = item.customTitle?.[lang] || item.title[lang];
        const progress = Math.min(100, Math.round((item.lastReadPage / item.pageCount) * 100));
        return (
          <Card key={item.resourceId}>
            <Text style={mobileStyles.title}>{title}</Text>
            <Text style={mobileStyles.muted}>{progress}% · {mc("page", lang)} {item.lastReadPage} {mc("pageOf", lang)} {item.pageCount}</Text>
            <AppButton
              label={mc("continueReading", lang)}
              onPress={() => router.push({ pathname: "/library/[resourceId]", params: { resourceId: item.resourceId, lang } })}
            />
          </Card>
        );
      })}
      {!items.length && !error ? <Text style={mobileStyles.muted}>{mc("noItems", lang)}</Text> : null}
      <AppButton label={mc("account", lang)} secondary onPress={() => router.push("/account")} />
    </Screen>
  );
}
