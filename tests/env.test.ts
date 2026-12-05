import { describe, expect, it } from "vitest";

import { parseEnv, publicEnvSchema, serverEnvSchema } from "@/lib/env.schema";

describe("env schema", () => {
  it("applies defaults and treats empty strings as unset", () => {
    const env = parseEnv(serverEnvSchema, { GOOGLE_CLIENT_ID: "", R2_PRESIGN_GET_TTL: "" }, "server");
    expect(env.GOOGLE_CLIENT_ID).toBeUndefined();
    expect(env.R2_PRESIGN_GET_TTL).toBe(90);
    expect(env.PAYHERE_MODE).toBe("sandbox");
    expect(env.ADMIN_EMAILS).toEqual([]);
  });

  it("parses ADMIN_EMAILS into a lowercase list", () => {
    const env = parseEnv(serverEnvSchema, { ADMIN_EMAILS: " Info@annek.tech, b@x.lk ,," }, "server");
    expect(env.ADMIN_EMAILS).toEqual(["info@annek.tech", "b@x.lk"]);
  });

  it("rejects presign TTL outside 60–120 s", () => {
    expect(() => parseEnv(serverEnvSchema, { R2_PRESIGN_GET_TTL: "600" }, "server")).toThrow(/R2_PRESIGN_GET_TTL/);
  });

  it("rejects a bad Mongo URI without echoing the value", () => {
    const secret = "postgres://user:hunter2@host";
    try {
      parseEnv(serverEnvSchema, { MONGODB_URI: secret }, "server");
      expect.unreachable();
    } catch (e) {
      expect((e as Error).message).toMatch(/MONGODB_URI/);
      expect((e as Error).message).not.toContain("hunter2");
    }
  });

  it("validates public URLs", () => {
    expect(parseEnv(publicEnvSchema, {}, "public").NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
    expect(() => parseEnv(publicEnvSchema, { NEXT_PUBLIC_SITE_URL: "not a url" }, "public")).toThrow();
  });
});
