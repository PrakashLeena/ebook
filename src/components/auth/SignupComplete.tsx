"use client";

import { useEffect } from "react";

import { SIGNUP_STORAGE_KEY, type SignupProfile } from "./LoginForm";

/** Reads the Sign up answers (sessionStorage), saves them to the profile once, then continues. */
export function SignupComplete({ next, lang }: { next: string; lang: string }) {
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(SIGNUP_STORAGE_KEY);
      sessionStorage.removeItem(SIGNUP_STORAGE_KEY);
    } catch {
      /* storage blocked */
    }
    const go = () => window.location.replace(next);
    if (!raw) return go();
    let p: Partial<SignupProfile> = {};
    try {
      p = JSON.parse(raw) as Partial<SignupProfile>;
    } catch {
      return go();
    }
    if (!p.name) return go();
    void fetch("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        name: p.name,
        preferredLang: lang,
        grade: p.level === "grade" && p.grade ? p.grade : p.level === "ol" ? 11 : null,
        ...(p.preferredMedium ? { preferredMedium: p.preferredMedium } : {}),
        ...(p.level ? { level: p.level } : {}),
        ...(p.level === "al" ? { stream: p.stream ?? null } : {}),
      }),
    })
      .catch(() => undefined)
      .finally(go);
  }, [next, lang]);
  return null;
}
