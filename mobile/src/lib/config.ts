const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();

export const API_URL = (configuredApiUrl || "https://ebook-bay-two.vercel.app").replace(/\/+$/, "");
export const AUTH_URL = `${API_URL}/api/auth`;

if (!/^https?:\/\//.test(API_URL)) {
  throw new Error("EXPO_PUBLIC_API_URL must be an absolute http(s) URL");
}
