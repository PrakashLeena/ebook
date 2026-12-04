import type { Metadata } from "next";

import { LegalPage, legalMetadata } from "@/components/legal/LegalPage";
import { REFUND } from "@/content/legal";

import { langParam } from "../params";

export const revalidate = 86400;

export async function generateMetadata({ params }: PageProps<"/[lang]/refund-policy">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return legalMetadata(lang, "refund-policy", "refundTitle");
}

export default async function Page({ params }: PageProps<"/[lang]/refund-policy">) {
  const lang = langParam((await params).lang);
  return <LegalPage lang={lang} slug="refund-policy" titleKey="refundTitle" doc={REFUND} />;
}
