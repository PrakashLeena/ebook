import { describe, expect, it } from "vitest";

import { createClientCache, isClosedClientError, isTransientDnsError } from "@/lib/db/client-cache";

/** A stand-in MongoClient: connect() follows a script, find() fails once the topology is closed. */
class FakeClient {
  closed = false;
  private listeners: Array<() => void> = [];
  constructor(
    readonly id: number,
    private readonly connectResult: Error | null,
  ) {}
  async connect() {
    if (this.connectResult) {
      this.closed = true;
      throw this.connectResult;
    }
  }
  async close() {
    this.closed = true;
    this.listeners.forEach((fn) => fn());
  }
  on(_event: "topologyClosed", fn: () => void) {
    this.listeners.push(fn);
  }
  /** An auth DB operation (e.g. createVerificationValue). */
  async insertVerification() {
    if (this.closed) throw Object.assign(new Error("Topology is closed"), { name: "MongoTopologyClosedError" });
    return { ok: 1, client: this.id };
  }
}

const srvFailure = () => new Error("querySrv ETIMEOUT _mongodb._tcp.cluster0.example.net");
const authFailure = () => Object.assign(new Error("bad auth : authentication failed"), { name: "MongoServerError" });

function harness(script: Array<Error | null>) {
  const created: FakeClient[] = [];
  const cache = createClientCache({
    create: () => {
      const client = new FakeClient(created.length + 1, script[created.length] ?? null);
      created.push(client);
      return client;
    },
    retryDelayMs: 1,
  });
  return { cache, created };
}

describe("auth MongoClient cache (retry + rebuild, no restart)", () => {
  it("first connect fails (SRV/DNS), second succeeds → the auth DB operation works", async () => {
    const { cache, created } = harness([srvFailure(), null]);
    const client = await cache.get();
    await expect(client.insertVerification()).resolves.toMatchObject({ ok: 1, client: 2 });
    expect(created).toHaveLength(2);
    expect(created[0].closed).toBe(true); // the failed client is discarded, not reused
  });

  it("a request whose connect fails for good does not poison later requests", async () => {
    const { cache } = harness([srvFailure(), srvFailure(), srvFailure(), null]);
    await expect(cache.get()).rejects.toThrow(/querySrv/);
    const client = await cache.get(); // next request: a brand-new client
    await expect(client.insertVerification()).resolves.toMatchObject({ client: 4 });
  });

  it("non-transient errors are not retried within one request, but the next request tries again", async () => {
    const { cache, created } = harness([authFailure(), null]);
    await expect(cache.get()).rejects.toThrow(/bad auth/);
    expect(created).toHaveLength(1);
    await expect((await cache.get()).insertVerification()).resolves.toMatchObject({ client: 2 });
  });

  it("a client that closes later is rebuilt on the next get()", async () => {
    const { cache } = harness([null, null]);
    const first = await cache.get();
    expect(await cache.get()).toBe(first); // cached while healthy
    await first.close(); // topologyClosed
    await expect(first.insertVerification()).rejects.toThrow(/Topology is closed/);
    const second = await cache.get();
    expect(second).not.toBe(first);
    await expect(second.insertVerification()).resolves.toMatchObject({ client: 2 });
  });

  it("invalidate() after a 'Topology is closed' error drops that client only", async () => {
    const { cache } = harness([null, null]);
    const first = await cache.get();
    cache.invalidate(new FakeClient(99, null)); // some other client: ignored
    expect(await cache.get()).toBe(first);
    cache.invalidate(first);
    expect(await cache.get()).not.toBe(first);
  });

  it("concurrent requests share one connect attempt", async () => {
    const { cache, created } = harness([null]);
    const [a, b, c] = await Promise.all([cache.get(), cache.get(), cache.get()]);
    expect(a).toBe(b);
    expect(b).toBe(c);
    expect(created).toHaveLength(1);
  });

  it("classifies errors", () => {
    expect(isTransientDnsError(srvFailure())).toBe(true);
    expect(isTransientDnsError(authFailure())).toBe(false);
    expect(isClosedClientError(Object.assign(new Error("Topology is closed"), { name: "MongoTopologyClosedError" }))).toBe(true);
    expect(isClosedClientError(authFailure())).toBe(false);
  });
});
