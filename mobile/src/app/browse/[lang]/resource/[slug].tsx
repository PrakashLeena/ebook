import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

import { AppButton, Card, Heading, Screen, mobileStyles } from "@/components/Ui";
import { mc } from "@/lib/copy";
import { apiUrl } from "@/lib/api";
import { loadResource } from "@/lib/catalog";
import type { MobileResourceDetail } from "@shared/resources";
import { isLang } from "@shared/i18n/locales";

export default function ResourceScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ lang?: string; slug?: string }>();
  const lang = isLang(params.lang) ? params.lang : null;
  const slug = params.slug;
  const [resource, setResource] = useState<MobileResourceDetail | null>(null);
  const [busy, setBusy] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!lang || !slug) {
      router.replace("/");
      return;
    }
    loadResource(slug, lang)
      .then((value) => {
        if (active) setResource(value);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : mc("error", lang));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [lang, router, slug]);

  async function downloadFreePaper() {
    if (!resource || resource.isPaid) return;
    const directory = FileSystem.documentDirectory;
    if (!directory) {
      setError(mc("error", lang ?? "en"));
      return;
    }
    setDownloading(true);
    setError(null);
    try {
      const extension = resource.mime === "application/pdf" ? "pdf" : "zip";
      const result = await FileSystem.downloadAsync(apiUrl(`/api/download/${resource.id}`), `${directory}resource-${resource.id}.${extension}`);
      if (result.status < 200 || result.status >= 300) throw new Error(`Download failed (${result.status})`);
      if (resource.mime === "application/pdf") {
        router.push({ pathname: "/download", params: { uri: result.uri, lang } });
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(result.uri);
      } else {
        throw new Error(mc("error", lang ?? "en"));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : mc("error", lang ?? "en"));
    } finally {
      setDownloading(false);
    }
  }

  if (!lang) return null;
  if (busy) return <Screen><ActivityIndicator /></Screen>;
  if (!resource) return <Screen><Text style={mobileStyles.error}>{error ?? mc("error", lang)}</Text></Screen>;

  const title = resource.customTitle?.[lang] || resource.title[lang];
  return (
    <Screen>
      <Link href={{ pathname: "/browse/[lang]", params: { lang } }} style={mobileStyles.muted}>{mc("back", lang)}</Link>
      <Heading>{title}</Heading>
      <Card>
        <Text style={mobileStyles.muted}>{resource.year ?? ""} · {resource.part}</Text>
        {resource.isPaid ? (
          <Text style={mobileStyles.body}>{mc("availableOnWeb", lang)}</Text>
        ) : (
          <AppButton
            label={downloading ? mc("loading", lang) : mc(resource.mime === "application/pdf" ? "download" : "downloadFreeFile", lang)}
            disabled={downloading}
            onPress={() => void downloadFreePaper()}
          />
        )}
      </Card>
      {error ? <Text accessibilityRole="alert" style={mobileStyles.error}>{error}</Text> : null}
    </Screen>
  );
}
