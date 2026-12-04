import type { Metadata } from "next";

import { LegalPage, legalMetadata } from "@/components/legal/LegalPage";
import { PRIVACY } from "@/content/legal";

import { langParam } from "../params";

export const revalidate = 86400;

export async function generateMetadata({ params }: PageProps<"/[lang]/privacy">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return legalMetadata(lang, "privacy", "privacyTitle");
}

export default async function Page({ params }: PageProps<"/[lang]/privacy">) {
  const lang = langParam((await params).lang);
  return <LegalPage lang={lang} slug="privacy" titleKey="privacyTitle" doc={PRIVACY} />;
}
