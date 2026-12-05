import "server-only";

import { APIError, betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins/email-otp";
import { bearer } from "better-auth/plugins/bearer";
import type { Db, MongoClient } from "mongodb";

import { siteConfig } from "@/config/site";
import { getAuthMongo, invalidateAuthMongo } from "@/lib/db/auth-client";
import { isClosedClientError } from "@/lib/db/client-cache";
import { sendEmail } from "@/lib/email/send";
import { publicEnv, serverEnv } from "@/lib/env";
import { isProduction } from "@/lib/runtime";
import { audit } from "@/lib/security/audit";
import { clientIp, hashIp } from "@/lib/security/ip";
import { configuredOrigins } from "@/lib/security/origins";
import { rateLimit } from "@/lib/security/ratelimit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { TURNSTILE_HEADER } from "@/lib/security/turnstile-keys";

import { decideOtpSend, emailKey, GENERIC_OTP_RESPONSE, isAdminEmail } from "./admin-gate";
import { attachGuestOrders } from "./student-accounts";
import { SITE_NAME } from "@/shared/brand";

const DAY = 60 * 60 * 24;
export const OTP_LENGTH = 6;
export const OTP_EXPIRES_SECONDS = 10 * 60; // 10 min (docs/06-security.md §1)
export const OTP_MAX_ATTEMPTS = 5;

function otpEmailText(otp: string): string {
  const minutes = OTP_EXPIRES_SECONDS / 60;
  return [
    `Your ${SITE_NAME} sign-in code: ${otp}`,
    "",
    `This code expires in ${minutes} minutes. If you did not ask for it, ignore this email.`,
    "",
    `Questions? ${siteConfig.contactEmail}`,
  ].join("\n");
}

/**
 * Built only around a client whose connect() has succeeded (getAuth), so the adapter's index setup
 * runs on a live connection; a rebuilt client gets a new instance and so a fresh index setup.
 */
function createAuth(client: MongoClient, db: Db) {
  const env = serverEnv();

  const siteOrigin = new URL(publicEnv.NEXT_PUBLIC_SITE_URL).origin;
  const google =
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, prompt: "select_account" as const } }
      : {};

  return betterAuth({
    appName: SITE_NAME,
    baseURL: env.AUTH_URL ?? siteOrigin,
    secret: env.AUTH_SECRET, // dev: Better Auth's default with a warning; prod: asserted at startup
    // NEXT_PUBLIC_SITE_URL + AUTH_URL (e.g. a cloudflared tunnel) + localhost in dev — all from env.
    trustedOrigins: configuredOrigins(
      { NEXT_PUBLIC_SITE_URL: publicEnv.NEXT_PUBLIC_SITE_URL, AUTH_URL: env.AUTH_URL, AUTH_MOBILE_ORIGIN: env.AUTH_MOBILE_ORIGIN },
      !isProduction(),
    ),
    database: mongodbAdapter(db, { client }),
    onAPIError: {
      // "Topology is closed" means this client is dead: drop it so the next request reconnects.
      onError: (error) => {
        if (isClosedClientError(error)) invalidateAuthMongo(client);
      },
    },

    // Students and allow-listed admins use Google + email OTP; admin access remains allow-listed.
    emailAndPassword: { enabled: false },
    socialProviders: google,

    user: {
      additionalFields: {
        // input:false → never accepted from any client payload (docs/02-data-model.md §1.8).
        role: { type: "string", required: false, defaultValue: "STUDENT", input: false },
        preferredLang: { type: "string", required: false, input: false },
        preferredMedium: { type: "string", required: false, input: false },
        level: { type: "string", required: false, input: false },
        stream: { type: "string", required: false, input: false }, // A/L stream (sign-up, docs/13 B4)
        phone: { type: "string", required: false, input: false },
        grade: { type: "number", required: false, input: false },
        banned: { type: "boolean", required: false, defaultValue: false, input: false },
      },
    },

    session: {
      expiresIn: 30 * DAY, // 30-day rolling session
      updateAge: DAY,
    },

    advanced: {
      useSecureCookies: isProduction(),
      // SameSite=Lax, not Strict: Strict logs users out on return from PayHere / WhatsApp links.
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: isProduction(), path: "/" },
      ipAddress: { ipAddressHeaders: ["x-forwarded-for"] },
    },

    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const headers = ctx.headers ?? new Headers();
        const ip = clientIp(headers);

        if (ctx.path === "/email-otp/send-verification-otp") {
          const email = ctx.body?.email;
          if (headers.get("x-auth-audience") === "admin") {
            const decision = await decideOtpSend(
              { email, ipHash: hashIp(ip), turnstileToken: headers.get(TURNSTILE_HEADER) },
              {
                verifyTurnstile: (token) => verifyTurnstile({ token, action: "login", ip }),
                rateLimit,
                adminEmails: serverEnv().ADMIN_EMAILS,
              },
            );
            if (decision.kind === "skip") return ctx.json(GENERIC_OTP_RESPONSE);
            if (decision.kind === "reject" && decision.status === 403) {
              throw new APIError("FORBIDDEN", { message: decision.code, code: decision.code });
            }
            if (decision.kind === "reject" && decision.status === 429) {
              throw new APIError(
                "TOO_MANY_REQUESTS",
                { message: decision.code, code: decision.code },
                { "Retry-After": String(decision.retryAfter) },
              );
            }
          } else if (isAdminEmail(email, serverEnv().ADMIN_EMAILS)) {
            return ctx.json(GENERIC_OTP_RESPONSE);
          } else {
            const human = await verifyTurnstile({ token: headers.get(TURNSTILE_HEADER), action: "login", ip });
            if (!human.ok) throw new APIError("FORBIDDEN", { message: "TURNSTILE_FAILED", code: "TURNSTILE_FAILED" });
            const ipHash = hashIp(ip);
            for (const [name, id] of [
              ["otpStudentSendIp", ipHash],
              ["otpStudentSend", `${emailKey(email)}:${ipHash}`],
            ] as const) {
              const limited = await rateLimit(name, id);
              if (!limited.ok) {
                throw new APIError(
                  "TOO_MANY_REQUESTS",
                  { message: "RATE_LIMITED", code: "RATE_LIMITED" },
                  { "Retry-After": String(limited.retryAfter) },
                );
              }
            }
          }
        }

        if (ctx.path === "/sign-in/email-otp") {
          const limited = await rateLimit("otpVerify", emailKey(ctx.body?.email));
          if (!limited.ok) {
            throw new APIError(
              "TOO_MANY_REQUESTS",
              { message: "RATE_LIMITED", code: "RATE_LIMITED" },
              { "Retry-After": String(limited.retryAfter) },
            );
          }
        }
      }),
    },

    databaseHooks: {
      user: {
        create: {
          // Public sign-ups are students; allow-listed addresses retain the admin role.
          before: async (user) => ({
            data: { ...user, role: isAdminEmail(user.email, serverEnv().ADMIN_EMAILS) ? "ADMIN" : "STUDENT" },
          }),
          after: async (user) => {
            if ((user as { role?: string }).role === "STUDENT") await attachGuestOrders(user.id, user.email);
          },
        },
      },
      session: {
        create: {
          // Admin access keeps its allow-list; students are capped at two active sessions.
          before: async (session, ctx) => {
            const user = (await ctx?.context.internalAdapter.findUserById(session.userId)) as
              | { email?: string; role?: string; banned?: boolean }
              | null;
            if (!user || user.banned) return false;
            if (user.role === "ADMIN") return isAdminEmail(user.email, serverEnv().ADMIN_EMAILS) ? undefined : false;
            if (user.role !== "STUDENT") return false;

            const sessions = await db
              .collection("session")
              .find({ userId: session.userId, expiresAt: { $gt: new Date() } })
              .sort({ createdAt: 1 })
              .toArray();
            while (sessions.length > 1) {
              const oldest = sessions.shift();
              if (oldest) await db.collection("session").deleteOne({ _id: oldest._id });
            }
          },
          // Audit admin logins (docs/06-security.md §10).
          after: async (session, ctx) => {
            const user = await ctx?.context.internalAdapter.findUserById(session.userId);
            if ((user as { role?: string } | null)?.role === "ADMIN") {
              await audit({
                actorId: session.userId,
                action: "admin.login",
                targetType: "user",
                targetId: session.userId,
                ipHash: session.ipAddress ? hashIp(session.ipAddress) : undefined,
                ua: session.userAgent,
              });
            }
            if ((user as { role?: string } | null)?.role === "STUDENT") {
              await attachGuestOrders(session.userId, (user as { email: string }).email);
              const sessions = await db
                .collection("session")
                .find({ userId: session.userId, expiresAt: { $gt: new Date() } })
                .sort({ createdAt: -1 })
                .toArray();
              for (const old of sessions.slice(2)) await db.collection("session").deleteOne({ _id: old._id });
            }
          },
        },
      },
    },

    plugins: [
      bearer(),
      emailOTP({
        otpLength: OTP_LENGTH,
        expiresIn: OTP_EXPIRES_SECONDS,
        allowedAttempts: OTP_MAX_ATTEMPTS,
        storeOTP: "hashed",
        disableSignUp: false, // first OTP login of an ADMIN_EMAILS address creates the account
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== "sign-in") return;
          // Dev without RESEND_API_KEY: sendEmail prints this to the server console only.
          await sendEmail({ to: email, subject: `${SITE_NAME} code: ${otp}`, text: otpEmailText(otp) });
        },
      }),
      nextCookies(), // must be last: lets Server Actions set auth cookies
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

let instance: { client: MongoClient; auth: Auth } | undefined;

/**
 * Better Auth on a connected, healthy MongoClient (connect + transient retry; rebuilt if it ever
 * closes). Created on first request, so `next build` and module imports never need the database.
 */
export async function getAuth(): Promise<Auth> {
  const { client, db } = await getAuthMongo();
  if (instance?.client !== client) instance = { client, auth: createAuth(client, db) };
  return instance.auth;
}

/** Whether "Continue with Google" should be shown. */
export const googleEnabled = () => Boolean(serverEnv().GOOGLE_CLIENT_ID && serverEnv().GOOGLE_CLIENT_SECRET);
