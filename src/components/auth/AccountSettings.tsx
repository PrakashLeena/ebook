"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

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

  async function loadDevices() {
    const response = await fetch("/api/account", { cache: "no-store" });
    const data = (await response.json().catch(() => null)) as { sessions?: Device[] } | null;
    if (response.ok) setDevices(data?.sessions ?? []);
  }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    const response = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, preferredLang: medium, grade: grade ? Number(grade) : null, ...(phone ? { phone } : {}) }),
    });
    setMessage(response.ok ? labels.saved : labels.saveFailed);
  }

  async function signOutDevice(id: string) {
    const response = await fetch(`/api/account/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (response.ok) await loadDevices();
  }

  async function deleteAccount() {
    if (!window.confirm(labels.deleteConfirm)) return;
    const response = await fetch("/api/account", { method: "DELETE" });
    if (response.ok) router.push(`/${lang}`);
    else setMessage(labels.deleteFailed);
  }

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
        <button type="submit" className="min-h-11 rounded-lg bg-free px-4 font-bold text-white">{labels.save}</button>
      </form>

      <section className="grid gap-2 rounded-xl border border-line bg-card p-4">
        <h2 className="font-bold">{labels.devices}</h2>
        {devices.map((device) => (
          <div key={device.id} className="flex items-center justify-between gap-3 border-t border-line py-2 text-sm">
            <span className="min-w-0 break-words">{device.userAgent}{device.current ? ` · ${labels.current}` : ""}</span>
            <button type="button" onClick={() => void signOutDevice(device.id)} className="shrink-0 underline">{labels.signOut}</button>
          </div>
        ))}
      </section>
      <button type="button" onClick={() => void deleteAccount()} className="min-h-11 rounded-lg border border-margin px-4 font-semibold text-margin">
        {labels.delete}
      </button>
    </div>
  );
}
