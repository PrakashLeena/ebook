import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { AppButton, Card, Heading, Screen, mobileStyles } from "@/components/Ui";
import { mc } from "@/lib/copy";
import { loadCatalog } from "@/lib/catalog";
import { catalogSelectors, type Catalog } from "@shared/catalog";
import { isLang, isLevel, type Grade, type Stream, GRADES, STREAMS } from "@shared/i18n/locales";
import { GRADE_LABEL, STREAM } from "@shared/i18n/dictionary";

export default function LevelSubjectsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ lang?: string; level?: string }>();
  const lang = isLang(params.lang) ? params.lang : null;
  const level = isLevel(params.level) ? params.level : null;
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [stream, setStream] = useState<Stream>("bio-maths");
  const [grade, setGrade] = useState<Grade>(6);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!lang || !level) {
      router.replace("/");
      return;
    }
    loadCatalog()
      .then((result) => {
        if (active) setCatalog(result.catalog);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : mc("error", lang));
      });
    return () => {
      active = false;
    };
  }, [lang, level, router]);

  const subjects = useMemo(() => {
    if (!catalog || !lang || !level) return [];
    if (level === "al") return catalogSelectors.streamSubjects(catalog, stream, lang);
    if (level === "ol") return catalogSelectors.olSubjects(catalog, lang);
    return catalogSelectors.gradeSubjects(catalog, grade, lang);
  }, [catalog, grade, lang, level, stream]);

  if (!lang || !level) return null;
  if (!catalog && !error) return <Screen><ActivityIndicator /></Screen>;

  const streams = STREAMS;
  const grades = GRADES;

  return (
    <Screen>
      <Link href={{ pathname: "/browse/[lang]", params: { lang } }} style={mobileStyles.muted}>{mc("back", lang)}</Link>
      <Heading>{level === "al" ? mc("streams", lang) : mc("subjects", lang)}</Heading>
      {level === "al" ? (
        <View style={mobileStyles.row}>
          {streams.map((value) => (
            <AppButton key={value} secondary={stream !== value} label={STREAM[value][lang]} onPress={() => setStream(value)} />
          ))}
        </View>
      ) : null}
      {level === "grade" ? (
        <View style={mobileStyles.row}>
          {grades.map((value) => (
            <AppButton key={value} secondary={grade !== value} label={GRADE_LABEL(value)[lang]} onPress={() => setGrade(value)} />
          ))}
        </View>
      ) : null}
      {error ? <Text accessibilityRole="alert" style={mobileStyles.error}>{error}</Text> : null}
      {subjects.map((subject) => (
        <Card key={subject.id}>
          <Text style={mobileStyles.title}>{subject.names[lang]}</Text>
          <AppButton
            label={mc("papers", lang)}
            onPress={() =>
              router.push({
                pathname: "/browse/[lang]/subject/[subjectId]",
                params: { lang, subjectId: subject.id, ...(level === "al" ? { stream } : {}), ...(level === "grade" ? { grade } : {}) },
              })
            }
          />
        </Card>
      ))}
      {subjects.length === 0 && !error ? <Text style={mobileStyles.muted}>{mc("noPapers", lang)}</Text> : null}
    </Screen>
  );
}
