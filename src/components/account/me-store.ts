"use client";

import { useSyncExternalStore } from "react";

/**
 * docs/16 F4 — one GET /api/me?include=owned,saved per page, shared by the header menu,
 * Buy / Open buttons and Save hearts. Cached 60 s in memory and in sessionStorage (so the next
 * full-page navigation within a minute renders the menu with no request). Small changes (save /
 * unsave) patch the store instead of refetching or router.refresh().
 */
export type MeProfile = { name: string; email: string; counts: { owned: number; saved: number } };
export type Me = { signedIn: false } | { signedIn: true; profile: MeProfile; owned: string[]; saved: string[] };

const TTL_MS = 60_000;
const KEY = "slb_me";
const ANON: Me = { signedIn: false };

let current: { at: number; me: Me } | null = null;
let inflight: Promise<Me> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function persist() {
  try {
    if (current) sessionStorage.setItem(KEY, JSON.stringify(current));
    else sessionStorage.removeItem(KEY);
  } catch {
    // private mode / blocked storage: memory only
  }
}

function fromStorage(): { at: number; me: Me } | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { at?: unknown; me?: Me };
    return typeof v.at === "number" && v.me && typeof v.me.signedIn === "boolean" ? { at: v.at, me: v.me } : null;
  } catch {
    return null;
  }
}

const fresh = (c: { at: number } | null) => c != null && Date.now() - c.at < TTL_MS;

function parse(body: unknown): Me {
  const b = body as { signedIn?: unknown; profile?: MeProfile; owned?: unknown; saved?: unknown } | null;
  if (!b || b.signedIn !== true || !b.profile) return ANON;
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  return { signedIn: true, profile: b.profile, owned: ids(b.owned), saved: ids(b.saved) };
}

/** The visitor's state: cached if under 60 s old, else one shared request. */
export function loadMe(): Promise<Me> {
  if (!current) current = fromStorage();
  if (fresh(current)) return Promise.resolve(current!.me);
  inflight ??= fetch("/api/me?include=owned,saved", { cache: "no-store", credentials: "same-origin" })
    .then(async (res) => (res.ok ? parse(await res.json()) : ANON))
    .catch(() => ANON)
    .then((me) => {
      current = { at: Date.now(), me };
      persist();
      inflight = null;
      emit();
      return me;
    });
  return inflight;
}

/** Optimistic local change (keeps the cache age). */
export function patchMe(fn: (me: Me) => Me) {
  if (!current) return;
  current = { at: current.at, me: fn(current.me) };
  persist();
  emit();
}

/** Forget everything (sign-out). */
export function clearMe() {
  current = null;
  persist();
  emit();
}

/** Mark an item saved / unsaved in the store (Save hearts, profile counts). */
export function setSavedInStore(id: string, saved: boolean) {
  patchMe((me) => {
    if (!me.signedIn) return me;
    const has = me.saved.includes(id);
    if (has === saved) return me;
    const list = saved ? [...me.saved, id] : me.saved.filter((x) => x !== id);
    return { ...me, saved: list, profile: { ...me.profile, counts: { ...me.profile.counts, saved: list.length } } };
  });
}

function subscribe(l: () => void) {
  listeners.add(l);
  void loadMe();
  return () => listeners.delete(l);
}

/** null until known (server render and the first client frame), then the visitor's state. */
export function useMe(): Me | null {
  return useSyncExternalStore(
    subscribe,
    () => current?.me ?? null,
    () => null,
  );
}
