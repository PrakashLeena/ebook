/**
 * One healthy database client per process, with retry and rebuild — the pattern behind the auth
 * MongoClient (./auth-client). No driver import here, so unit tests can drive it with fakes.
 *
 *  - get() resolves only with a client whose connect() succeeded; concurrent callers share one attempt.
 *  - Transient DNS errors (Atlas SRV lookups) are retried, the same rule as connectDb().
 *  - A failed connect is never cached: the next get() builds a brand-new client.
 *  - A client that closes later ("topologyClosed", or invalidate() after a "Topology is closed"
 *    error) is dropped, and the next get() builds a new one — no restart needed.
 */

export type ClosableClient = {
  connect(): Promise<unknown>;
  close(): Promise<void>;
  on(event: "topologyClosed", listener: () => void): unknown;
};

/** DNS hiccups (mongodb+srv SRV lookups) are transient — retry those, nothing else. */
export const isTransientDnsError = (err: unknown) =>
  err instanceof Error && /querySrv|ENOTFOUND|ETIMEOUT|EAI_AGAIN|ECONNREFUSED/.test(err.message);

/** Errors that mean the client itself is dead (not the query): drop it and build a new one. */
export const isClosedClientError = (err: unknown) =>
  err instanceof Error &&
  (err.name === "MongoTopologyClosedError" || err.name === "MongoNotConnectedError" || /Topology is closed|Client must be connected/i.test(err.message));

type Options<C> = {
  create: () => C;
  attempts?: number;
  retryDelayMs?: number;
  isTransient?: (err: unknown) => boolean;
};

export type ClientCache<C> = {
  get(): Promise<C>;
  /** Forget `client` (or whatever is current) so the next get() connects a fresh one. */
  invalidate(client?: C): void;
  /** Close and forget the current client (scripts/tests). */
  close(): Promise<void>;
};

export function createClientCache<C extends ClosableClient>({
  create,
  attempts = 3,
  retryDelayMs = 500,
  isTransient = isTransientDnsError,
}: Options<C>): ClientCache<C> {
  let current: C | null = null;
  let pending: Promise<C> | null = null;

  async function connectWithRetry(): Promise<C> {
    for (let attempt = 1; ; attempt++) {
      const client = create();
      try {
        await client.connect();
        client.on("topologyClosed", () => {
          if (current === client) current = null;
        });
        return client;
      } catch (err) {
        await client.close().catch(() => undefined);
        if (attempt >= attempts || !isTransient(err)) throw err;
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs * attempt));
      }
    }
  }

  return {
    async get() {
      if (current) return current;
      pending ??= connectWithRetry()
        .then((client) => (current = client))
        .finally(() => {
          pending = null;
        });
      return pending;
    },
    invalidate(client) {
      if (!client || current === client) {
        const dead = current;
        current = null;
        void dead?.close().catch(() => undefined);
      }
    },
    async close() {
      const dead = current;
      current = null;
      await dead?.close();
    },
  };
}
