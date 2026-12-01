import { useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Pdf from "react-native-pdf";

import { mc } from "@/lib/copy";
import { Screen } from "@/components/Ui";
import { isLang } from "@shared/i18n/locales";

export default function FreePaperViewer() {
  const params = useLocalSearchParams<{ uri?: string; lang?: string }>();
  const uri = params.uri;
  const lang = isLang(params.lang) ? params.lang : "en";
  const source = useMemo(() => (uri ? { uri, cache: false } : null), [uri]);

  if (!source) return <Screen><Text>{mc("error", lang)}</Text></Screen>;
  return (
    <View style={styles.container}>
      <Pdf source={source} style={styles.pdf} trustAllCerts={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FAF7F0" },
  pdf: { flex: 1 },
});
