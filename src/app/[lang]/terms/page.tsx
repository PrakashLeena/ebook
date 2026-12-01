import type { Metadata } from "next";

import { LegalPage } from "@/components/legal/LegalPage";
import { TERMS } from "@/content/legal";
import { t } from "@/shared/i18n/ui";

import { langParam } from "../params";

export const revalidate = 86400;

export async function generateMetadata({ params }: PageProps<"/[lang]/terms">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "termsTitle") };
}

export default async function Page({ params }: PageProps<"/[lang]/terms">) {
  const lang = langParam((await params).lang);
  return <LegalPage lang={lang} slug="terms" titleKey="termsTitle" doc={TERMS} />;
}
