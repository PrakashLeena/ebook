import Link from "next/link";

/** Logged in, but not an ADMIN (or banned). */
export default function AdminForbidden() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-5xl font-extrabold text-ink-2">403</p>
      <h1 className="text-lg font-bold">This account is not an admin.</h1>
      <Link href="/" className="rounded-[10px] bg-ink px-5 py-3 font-bold text-white">
        e-book
      </Link>
    </main>
  );
}
