import type { Metadata } from "next";

import { ResourcePage, resourceMetadata } from "@/components/resources/ResourcePage";
import { loadResourcePage } from "@/components/resources/resourcePageData";
import { BookDetail } from "@/components/store/BookDetail";

import { langParam, resourceSlugParam } from "../../params";

type Props = PageProps<"/[lang]/books/[slug]">;

/** Rendered on first request, then cached for a day; admin actions revalidate by tag (docs/09 §B7). */
export const revalidate = 86400;
export const generateStaticParams = () => [];

async function load(props: Props) {
  const p = await props.params;
  return loadResourcePage(langParam(p.lang), resourceSlugParam(p.slug), "books");
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return resourceMetadata(await load(props));
}

/** "/[lang]/books/[slug]" — a paid item: book detail with Buy (docs/11 §4.2). */
export default async function BookPage(props: Props) {
  const data = await load(props);
  return data.r.isPaid ? <BookDetail data={data} /> : <ResourcePage data={data} />;
}
