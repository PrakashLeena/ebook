import { expoClient } from "@better-auth/expo/client";
import * as SecureStore from "expo-secure-store";
import { createAuthClient } from "better-auth/react";

import { AUTH_URL } from "./config";

export const authClient = createAuthClient({
  baseURL: AUTH_URL,
  plugins: [
    expoClient({
      scheme: "ebookapp",
      storagePrefix: "ebookapp",
      cookiePrefix: "better-auth",
      storage: SecureStore,
    }),
  ],
});
