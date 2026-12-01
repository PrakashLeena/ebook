import { LANGS, type Lang } from "@/shared/i18n/locales";

type TitleMap = Partial<Record<Lang, string | null>>;

export function libraryItemFields(input: {
  id: string;
  medium: Lang;
  title: TitleMap;
  customTitle?: TitleMap | null;
  pageCount?: number | null;
  lastReadPage?: number | null;
}) {
  const title = Object.fromEntries(LANGS.map((lang) => [lang, input.title[lang] || input.title.en || ""])) as Record<Lang, string>;
  const customTitle = input.customTitle
    ? (Object.fromEntries(Object.entries(input.customTitle).filter(([, value]) => typeof value === "string")) as Partial<Record<Lang, string>>)
    : undefined;
  const pageCount = Math.max(1, input.pageCount ?? 0);
  return {
    resourceId: input.id,
    medium: input.medium,
    title,
    ...(customTitle && Object.keys(customTitle).length > 0 ? { customTitle } : {}),
    pageCount,
    lastReadPage: Math.min(pageCount, Math.max(1, input.lastReadPage ?? 1)),
  };
}
