import type { Metadata } from "next";

import { LegalPage } from "@/components/legal/LegalPage";
import { PRIVACY } from "@/content/legal";
import { t } from "@/shared/i18n/ui";

import { langParam } from "../params";

export const revalidate = 86400;

export async function generateMetadata({ params }: PageProps<"/[lang]/privacy">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "privacyTitle") };
}

export default async function Page({ params }: PageProps<"/[lang]/privacy">) {
  const lang = langParam((await params).lang);
  return <LegalPage lang={lang} slug="privacy" titleKey="privacyTitle" doc={PRIVACY} />;
}
