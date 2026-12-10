// docs/18 S7.5 load test — run ONLY against a preview deployment backed by a test database.
//   k6 run -e BASE=https://<preview>.vercel.app -e BYPASS=<protection bypass secret> \
//          -e PAPER=/ta/paper/<slug> -e SUBJECT=/ta/al/bio-maths/physics -e DL_ID=<resource id> \
//          -e PEAK=1000 tests/load/k6-spike.js
// Downloads are NOT followed (the redirect target is the CDN file; we measure our hop only).
// All virtual users share this machine's IP, so per-IP limits (free download 30/min) answer 429:
// those are counted as "limited", not as errors.
import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Trend } from "k6/metrics";

const BASE = __ENV.BASE;
if (!BASE || /slbook\.website/.test(BASE)) throw new Error("Set BASE to a preview deployment URL (never production)");
const PEAK = Number(__ENV.PEAK || 1000);
const START = Math.min(200, PEAK);
const headers = __ENV.BYPASS ? { "x-vercel-protection-bypass": __ENV.BYPASS, "x-vercel-set-bypass-cookie": "true" } : {};

export const options = {
  scenarios: {
    spike: {
      executor: "ramping-vus",
      startVUs: START,
      stages: [
        { duration: "1m", target: START },
        { duration: "3m", target: PEAK },
        { duration: "1m", target: PEAK },
      ],
      gracefulRampDown: "10s",
    },
  },
  thresholds: { http_req_failed: ["rate<0.01"], "http_req_duration{kind:page}": ["p(95)<1500"] },
  summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "p(99)", "max"],
};

// 429 from our own per-IP limits is expected (one load-generator IP), not a failure.
http.setResponseCallback(http.expectedStatuses({ min: 200, max: 399 }, 429));

const limited = new Counter("limited_429");
const ttfb = new Trend("ttfb_by_kind", true);

const TARGETS = [
  { kind: "page", path: "/ta", weight: 3 },
  { kind: "page", path: __ENV.SUBJECT || "/ta/al/bio-maths/physics", weight: 3 },
  { kind: "page", path: __ENV.PAPER || "/ta/al/past-papers", weight: 3 },
  { kind: "api", path: "/api/search-index?lang=ta", weight: 1 },
  ...(__ENV.DL_ID ? [{ kind: "download", path: `/api/download/${__ENV.DL_ID}?lang=ta`, weight: 1 }] : []),
];
const bag = TARGETS.flatMap((t) => Array(t.weight).fill(t));

export default function reader() {
  const t = bag[Math.floor(Math.random() * bag.length)];
  const res = http.get(`${BASE}${t.path}`, { headers, redirects: 0, tags: { kind: t.kind, name: t.path } });
  if (res.status === 429) limited.add(1, { kind: t.kind });
  ttfb.add(res.timings.waiting, { kind: t.kind });
  check(res, { "ok (2xx/3xx/429)": (r) => (r.status >= 200 && r.status < 400) || r.status === 429 });
  sleep(1 + Math.random() * 2); // a reader, not a hammer: 1–3 s between requests
}
