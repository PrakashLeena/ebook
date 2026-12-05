import { getAuth } from "@/lib/auth/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Better Auth (Google OAuth, email OTP, session, sign-out). Origin checks are done by Better Auth. */
const handler = async (request: Request) => (await getAuth()).handler(request);

export { handler as GET, handler as POST };
