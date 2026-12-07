"use client";

import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { clearMe, patchMe } from "@/components/account/me-store";

type Device = { id: string; createdAt: string | null; userAgent: string; current: boolean };
type Labels = Record<
  "save" | "saved" | "phone" | "medium" | "grade" | "devices" | "signOut" | "delete" | "deleteConfirm" | "library" |
  "name" | "email" | "saveFailed" | "deleteFailed" | "current" | "unknown",
  string
>;

export function AccountSettings({
  lang,
  initial,
  labels,
}: {
  lang: string;
  initial: { name: string; email: string; preferredLang: string; grade: number | null; phone: string; sessions: Device[] };
  labels: Labels;
}) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [medium, setMedium] = useState(initial.preferredLang);
  const [grade, setGrade] = useState(initial.grade?.toString() ?? "");
  const [phone, setPhone] = useState(initial.phone);
  const [devices, setDevices] = useState<Device[]>(initial.sessions);
  const [message, setMessage] = useState("");
  // docs/16 F4: every button shows its pending state at once; small changes update local state /
  // the me-store instead of refetching or refreshing the page.
  const [saving, startSave] = useTransition();
  const [deleting, startDelete] = useTransition();
  const [removing, setRemoving] = useState<string | null>(null);

  function save(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    startSave(async () => {
      const response = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, preferredLang: medium, grade: grade ? Number(grade) : null, ...(phone ? { phone } : {}) }),
      }).catch(() => null);
      setMessage(response?.ok ? labels.saved : labels.saveFailed);
      if (response?.ok) patchMe((me) => (me.signedIn ? { ...me, profile: { ...me.profile, name } } : me));
    });
  }

  async function signOutDevice(id: string) {
    const before = devices;
    setRemoving(id);
    setDevices((list) => list.filter((d) => d.id !== id)); // optimistic
    const response = await fetch(`/api/account/sessions/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null);
    setRemoving(null);
    if (!response?.ok) setDevices(before);
    else if (before.find((d) => d.id === id)?.current) {
      clearMe();
      window.location.replace(`/${lang}`);
    }
  }

  function deleteAccount() {
    if (!window.confirm(labels.deleteConfirm)) return;
    startDelete(async () => {
      const response = await fetch("/api/account", { method: "DELETE" }).catch(() => null);
      if (response?.ok) {
        clearMe();
        router.push(`/${lang}`);
      } else setMessage(labels.deleteFailed);
    });
  }
  const spin = <LoaderCircle aria-hidden size={16} className="animate-spin motion-reduce:animate-none" />;

  return (
    <div className="grid gap-5">
      <Link href={`/${lang}/library`} className="w-fit rounded-lg bg-ink px-4 py-3 font-semibold text-white">
        {labels.library}
      </Link>
      <form onSubmit={save} className="grid gap-3 rounded-xl border border-line bg-card p-4">
        <label className="grid gap-1 text-sm font-semibold">
          {labels.name}
          <input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className="min-h-11 rounded-lg border border-line bg-card px-3" />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          {labels.email}
          <input disabled value={initial.email} className="min-h-11 rounded-lg border border-line bg-card px-3 opacity-70" />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          {labels.phone}
          <input type="tel" inputMode="tel" autoComplete="tel" maxLength={20} value={phone} onChange={(event) => setPhone(event.target.value)} className="min-h-11 rounded-lg border border-line bg-card px-3" />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          {labels.medium}
          <select value={medium} onChange={(event) => setMedium(event.target.value)} className="min-h-11 rounded-lg border border-line bg-card px-3">
            <option value="en">English</option>
            <option value="si">සිංහල</option>
            <option value="ta">தமிழ்</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          {labels.grade}
          <select value={grade} onChange={(event) => setGrade(event.target.value)} className="min-h-11 rounded-lg border border-line bg-card px-3">
            <option value="">—</option>
            {Array.from({ length: 8 }, (_, index) => index + 6).map((value) => <option key={value} value={value}>{value === 11 ? "A/L" : value}</option>)}
          </select>
        </label>
        {message ? <p role="status" className="text-sm">{message}</p> : null}
        <button type="submit" disabled={saving} aria-busy={saving} className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-free px-4 font-bold text-white transition-transform duration-100 active:scale-[.98] disabled:opacity-80 motion-reduce:transition-none">
          {saving ? spin : null}
          {labels.save}
        </button>
      </form>

      <section className="grid gap-2 rounded-xl border border-line bg-card p-4">
        <h2 className="font-bold">{labels.devices}</h2>
        {devices.map((device) => (
          <div key={device.id} className="flex items-center justify-between gap-3 border-t border-line py-2 text-sm">
            <span className="min-w-0 break-words">{device.userAgent}{device.current ? ` · ${labels.current}` : ""}</span>
            <button type="button" onClick={() => void signOutDevice(device.id)} disabled={removing === device.id} className="shrink-0 underline">{labels.signOut}</button>
          </div>
        ))}
      </section>
      <button type="button" onClick={deleteAccount} disabled={deleting} aria-busy={deleting} className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-margin px-4 font-semibold text-margin">
        {deleting ? spin : null}
        {labels.delete}
      </button>
    </div>
  );
}
