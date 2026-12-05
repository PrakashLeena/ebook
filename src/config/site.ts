import { publicEnv } from "@/lib/env.public";
import { SITE_NAME } from "@/shared/brand";

export { SITE_NAME };

export const siteConfig = {
  name: SITE_NAME,
  url: publicEnv.NEXT_PUBLIC_SITE_URL,
  contactEmail: publicEnv.NEXT_PUBLIC_CONTACT_EMAIL,
  defaultLang: "ta",
  timeZone: "Asia/Colombo",
  social: {} as Record<string, string>,
} as const;
