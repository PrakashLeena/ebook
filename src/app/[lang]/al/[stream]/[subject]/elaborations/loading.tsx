import { PageSkeleton } from "@/components/ui/Skeleton";

/** docs/16 F3: instant skeleton while the signed-in section loads (also what <Link> prefetches). */
export default function Loading() {
  return <PageSkeleton tabs />;
}
