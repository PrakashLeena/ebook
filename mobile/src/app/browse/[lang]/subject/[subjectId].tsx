import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { AppButton, Card, Heading, Screen, mobileStyles } from "@/components/Ui";
import { mc } from "@/lib/copy";
import { loadCatalog, loadResources } from "@/lib/catalog";
import { catalogSelectors, type Catalog } from "@shared/catalog";
import type { ResourceItem } from "@shared/resources";
import { isGrade, isLang, isStream } from "@shared/i18n/locales";

export default function SubjectPapersScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ lang?: string; subjectId?: string; stream?: string; grade?: string }>();
  const lang = isLang(params.lang) ? params.lang : null;
  const subjectId = params.subjectId;
  const stream = isStream(params.stream) ? params.stream : undefined;
  const parsedGrade = Number(params.grade);
  const grade = isGrade(parsedGrade) ? parsedGrade : undefined;
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [items, setItems] = useState<ResourceItem[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!lang || !subjectId) {
      router.replace("/");
      return;
    }
    Promise.all([loadCatalog(), loadResources(subjectId, lang)])
      .then(([catalogResult, resources]) => {
        if (active) {
          setCatalog(catalogResult.catalog);
          setItems(resources);
          const subject = catalogResult.catalog.subjects.find((entry) => entry.id === subjectId);
          if (subject) {
            const categories = catalogSelectors.categoriesFor(catalogResult.catalog, subject, stream);
            setCategoryId(catalogSelectors.defaultCategoryFor(categories, subject.level)?.id ?? "");
          }
        }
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
  }, [lang, router, stream, subjectId]);

  if (!lang) return null;
  if (busy) return <Screen><ActivityIndicator /></Screen>;
  const subject = catalog?.subjects.find((entry) => entry.id === subjectId);
  const categories = subject && catalog ? catalogSelectors.categoriesFor(catalog, subject, stream) : [];
  const gradeItems = grade == null ? items : items.filter((item) => item.grade === grade);
  const visibleItems = categoryId ? gradeItems.filter((item) => item.categoryId === categoryId) : gradeItems;

  return (
    <Screen>
      <Link href={{ pathname: "/browse/[lang]", params: { lang } }} style={mobileStyles.muted}>{mc("back", lang)}</Link>
      <Heading>{subject?.names[lang] ?? mc("papers", lang)}</Heading>
      {error ? <Text accessibilityRole="alert" style={mobileStyles.error}>{error}</Text> : null}
      <View style={mobileStyles.row}>
        {categories.map((category) => (
          <AppButton
            key={category.id}
            label={category.names[lang]}
            secondary={category.id !== categoryId}
            onPress={() => setCategoryId(category.id)}
          />
        ))}
      </View>
      {visibleItems.map((item) => {
        const title = item.customTitle?.[lang] || item.title[lang];
        return (
          <Card key={item.id}>
            <Text style={mobileStyles.title}>{title}</Text>
            <Text style={mobileStyles.muted}>{item.year ?? ""} · {item.part}</Text>
            <AppButton
              label={item.isPaid ? mc("paid", lang) : mc("openPdf", lang)}
              secondary={item.isPaid}
              onPress={() => router.push({ pathname: "/browse/[lang]/resource/[slug]", params: { lang, slug: item.slug } })}
            />
          </Card>
        );
      })}
      {!visibleItems.length && !error ? <Text style={mobileStyles.muted}>{mc("noPapers", lang)}</Text> : null}
    </Screen>
  );
}
