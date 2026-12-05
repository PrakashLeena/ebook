"use client";

import { type ComponentPropsWithoutRef, useEffect, useRef } from "react";

/**
 * Horizontally scrollable tab/chip row with an edge fade (.scroll-row). On mount and whenever
 * `activeKey` changes, the active item ([aria-current] / [aria-pressed="true"]) is scrolled into view.
 */
export function ScrollRow({
  as: Tag = "div",
  activeKey,
  className = "",
  ...rest
}: ComponentPropsWithoutRef<"div"> & { as?: "div" | "nav"; activeKey?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = ref.current;
    const active = row?.querySelector<HTMLElement>('[aria-current="page"], [aria-current="true"], [aria-pressed="true"]');
    if (!row || !active) return;
    const left = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
    row.scrollTo({ left: Math.max(0, left), behavior: "auto" });
  }, [activeKey]);
  return <Tag ref={ref} className={`scroll-row ${className}`} {...rest} />;
}
