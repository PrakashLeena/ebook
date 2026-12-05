import { Image } from "expo-image";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import {
  disableAppSwitcherProtectionAsync,
  enableAppSwitcherProtectionAsync,
  usePreventScreenCapture,
  useScreenshotListener,
} from "expo-screen-capture";
import { Alert, AppState, Platform, Text, TextInput, View } from "react-native";
import { useEffect, useMemo, useState } from "react";

import { AppButton, Heading, Screen, mobileStyles } from "@/components/Ui";
import { apiJson, apiUrl, authHeaders, ApiError } from "@/lib/api";
import { mc } from "@/lib/copy";
import { libraryDetailResponseSchema, type LibraryDetail } from "@shared/library";
import { isLang } from "@shared/i18n/locales";
import { SITE_NAME } from "@shared/brand";

export default function ProtectedReaderScreen() {
  usePreventScreenCapture("ebook-paid-reader");
  const router = useRouter();
  const params = useLocalSearchParams<{ resourceId?: string; lang?: string }>();
  const resourceId = params.resourceId ?? "";
  const lang = isLang(params.lang) ? params.lang : "en";
  const [detail, setDetail] = useState<LibraryDetail | null>(null);
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [headers, setHeaders] = useState<Record<string, string> | null>(null);
  const [dark, setDark] = useState(false);
  const [paused, setPaused] = useState(AppState.currentState !== "active");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!/^[a-f\d]{24}$/i.test(resourceId)) {
      setError(mc("error", lang));
      setBusy(false);
      return;
    }
    apiJson<unknown>(`/api/library/${resourceId}`, { authenticated: true })
      .then((response) => {
        const parsed = libraryDetailResponseSchema.parse(response).item;
        if (active) {
          setDetail(parsed);
          setPage(Math.min(parsed.lastReadPage, parsed.pageCount));
          setPageInput(String(Math.min(parsed.lastReadPage, parsed.pageCount)));
        }
      })
      .catch((cause: unknown) => {
        if (cause instanceof ApiError && cause.status === 401) {
          router.replace({ pathname: "/login", params: { lang } });
          return;
        }
        if (active) setError(cause instanceof Error ? cause.message : mc("error", lang));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [lang, resourceId, router]);

  useScreenshotListener(() => {
    console.warn("Screenshot detected in protected library reader");
    Alert.alert(mc("screenshotNotice", lang));
  });

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setPaused(state !== "active"));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    let active = true;
    enableAppSwitcherProtectionAsync(1).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : mc("error", lang));
    });
    return () => {
      active = false;
      disableAppSwitcherProtectionAsync().catch((cause: unknown) => {
        console.error("Could not disable iOS app-switcher protection", cause);
      });
    };
  }, [lang]);

  useEffect(() => {
    let active = true;
    if (!detail) return;
    authHeaders()
      .then((value) => {
        if (active) setHeaders(value);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : mc("error", lang));
      });
    return () => {
      active = false;
    };
  }, [detail, lang]);

  const pageUrl = useMemo(() => (detail ? apiUrl(`/api/library/${detail.resourceId}/pages/${page}?w=1400`) : null), [detail, page]);
  const title = detail ? detail.customTitle?.[lang] || detail.title[lang] : mc("library", lang);
  const watermarkText = detail
    ? `${detail.watermark.name} · ${detail.watermark.email} · ${detail.orderId} · ${new Date().toLocaleDateString()} · ${SITE_NAME}`
    : "";

  function changePage(nextPage: number) {
    if (!detail || nextPage < 1 || nextPage > detail.pageCount) return;
    setPage(nextPage);
    setPageInput(String(nextPage));
    apiJson(`/api/library/${detail.resourceId}/progress`, { method: "POST", authenticated: true, body: { page: nextPage } }).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : mc("error", lang));
    });
  }

  function submitPage() {
    const nextPage = Number.parseInt(pageInput, 10);
    if (!Number.isInteger(nextPage)) {
      setPageInput(String(page));
      return;
    }
    changePage(nextPage);
  }

  if (busy) return <Screen><Text>{mc("loading", lang)}</Text></Screen>;
  if (!detail) return <Screen><Text accessibilityRole="alert" style={mobileStyles.error}>{error ?? mc("error", lang)}</Text></Screen>;

  return (
    <View style={[styles.root, dark && styles.dark]}>
      <View style={styles.toolbar}>
        <Link href="/library" style={mobileStyles.muted}>{mc("back", lang)}</Link>
        <Text style={[mobileStyles.title, dark && styles.darkText]} numberOfLines={2}>{title}</Text>
        <Text style={[mobileStyles.muted, dark && styles.darkText]}>{mc("licensedTo", lang, { name: detail.watermark.name })}</Text>
        <View style={styles.controls}>
          <AppButton label={mc("previous", lang)} secondary disabled={page <= 1} onPress={() => changePage(page - 1)} />
          <TextInput
            accessibilityLabel={mc("page", lang)}
            keyboardType="number-pad"
            onChangeText={setPageInput}
            onSubmitEditing={submitPage}
            returnKeyType="go"
            style={styles.pageInput}
            value={pageInput}
          />
          <Text style={[mobileStyles.muted, dark && styles.darkText]}>{mc("pageOf", lang)} {detail.pageCount}</Text>
          <AppButton label={mc("next", lang)} disabled={page >= detail.pageCount} onPress={() => changePage(page + 1)} />
        </View>
        <AppButton label={dark ? mc("lightMode", lang) : mc("darkMode", lang)} secondary onPress={() => setDark((value) => !value)} />
        {error ? <Text accessibilityRole="alert" style={mobileStyles.error}>{error}</Text> : null}
      </View>
      <View style={styles.pageFrame}>
        {pageUrl && headers ? (
          <Image
            source={{ uri: pageUrl, headers }}
            cachePolicy="none"
            contentFit="contain"
            onError={(event) => setError(event.error || mc("error", lang))}
            style={styles.pageImage}
          />
        ) : null}
        <View pointerEvents="none" style={styles.watermark}>
          {[0, 1, 2, 3].map((line) => (
            <Text key={line} style={styles.watermarkTile}>{watermarkText}</Text>
          ))}
          <Text style={styles.stamp}>{detail.orderId}</Text>
        </View>
        {paused ? (
          <View style={styles.pauseOverlay}>
            <Text style={styles.pauseText}>{mc("readingPaused", lang)}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = {
  root: { flex: 1, backgroundColor: "#FAF7F0" },
  dark: { backgroundColor: "#111827" },
  darkText: { color: "#FFFFFF" },
  toolbar: { gap: 8, padding: 12 },
  controls: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pageInput: { borderColor: "#C9D0DA", borderRadius: 8, borderWidth: 1, color: "#1B2A4A", minWidth: 52, padding: 8, textAlign: "center" },
  pageFrame: { flex: 1, justifyContent: "center", overflow: "hidden", position: "relative" as const },
  pageImage: { flex: 1, width: "100%" },
  watermark: { ...({ alignItems: "center", bottom: 0, justifyContent: "space-evenly", left: 0, position: "absolute", right: 0, top: 0 } as const) },
  watermarkTile: { color: "#8B1E26", fontSize: 13, fontWeight: "700", opacity: 0.16, transform: [{ rotate: "-28deg" }] },
  stamp: { backgroundColor: "rgba(255,255,255,0.82)", bottom: 12, color: "#8B1E26", fontSize: 12, fontWeight: "800", padding: 6, position: "absolute", right: 12 },
  pauseOverlay: { alignItems: "center", backgroundColor: "#111827", bottom: 0, justifyContent: "center", left: 0, position: "absolute", right: 0, top: 0 },
  pauseText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
} as const;
