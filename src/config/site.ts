import { publicEnv } from "@/lib/env.public";

export const siteConfig = {
  name: "e-book",
  url: publicEnv.NEXT_PUBLIC_SITE_URL,
  contactEmail: publicEnv.NEXT_PUBLIC_CONTACT_EMAIL,
  defaultLang: "ta",
  timeZone: "Asia/Colombo",
  social: {} as Record<string, string>,
} as const;
