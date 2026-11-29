import { type JsonLdNode, serializeJsonLd } from "@/lib/seo/jsonld";

/** <script type="application/ld+json"> rendered by a Server Component (escaped against "</script>"). */
export function JsonLd({ data }: { data: JsonLdNode | JsonLdNode[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
