import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { YearHub } from "@/components/resources/YearHub";
import { hubYearParam, loadYearHub, yearHubMetadata } from "@/lib/seo/yearHub";

import { langParam } from "../../../params";

type Props = PageProps<"/[lang]/ol/past-papers/[year]">;

export const revalidate = 3600;
export async function generateStaticParams() {
  return []; // rendered on first visit, then cached (ISR)
}

async function load(props: Props) {
  const p = await props.params;
  const year = hubYearParam(p.year);
  if (year == null) notFound();
  const d = await loadYearHub(langParam(p.lang), { level: "ol" }, year);
  if (!d) notFound();
  return d;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return yearHubMetadata(await load(props));
}

/** "/[lang]/ol/past-papers/[year]" — docs/18 S6 year hub. */
export default async function YearHubPage(props: Props) {
  return <YearHub d={await load(props)} />;
}
