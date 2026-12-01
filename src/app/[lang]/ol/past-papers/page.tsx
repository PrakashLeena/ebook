import type { Metadata } from "next";

import { PastPapersHub, pastPapersHubMetadata } from "@/components/resources/PastPapersHub";

import { langParam } from "../../params";

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[lang]/ol/past-papers">): Promise<Metadata> {
  return pastPapersHubMetadata(langParam((await params).lang), "ol");
}

export default async function OlPastPapersPage({ params }: PageProps<"/[lang]/ol/past-papers">) {
  return <PastPapersHub lang={langParam((await params).lang)} level="ol" />;
}
