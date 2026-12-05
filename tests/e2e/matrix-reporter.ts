import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestResult } from "@playwright/test/reporter";

/**
 * Collects `layout | <lang> | <route> | <width>` and `zero-scroll | …` tests (tests/e2e/layout.spec.ts)
 * into a pass/fail matrix: printed to stdout, written to test-results/layout-matrix.md and, on
 * GitHub Actions, appended to the job summary.
 */
type Cell = "pass" | "FAIL" | "skip";

export default class MatrixReporter implements Reporter {
  private cells = new Map<string, Map<string, Cell>>();
  private columns = new Set<string>();
  private failures: string[] = [];

  /** Rows in spec order (route × language), not in completion order. */
  onBegin(_config: FullConfig, suite: Suite) {
    for (const test of suite.allTests()) {
      const parsed = this.parse(test);
      if (parsed && !this.cells.has(parsed.row)) this.cells.set(parsed.row, new Map());
    }
  }

  private parse(test: TestCase) {
    const parts = test.title.split(" | ");
    if (parts.length !== 4 || (parts[0] !== "layout" && parts[0] !== "zero-scroll")) return null;
    const [kind, lang, route, col] = parts;
    return { row: `${kind === "zero-scroll" ? "zero-scroll " : ""}${lang} ${route}`, col };
  }

  onTestEnd(test: TestCase, result: TestResult) {
    const parsed = this.parse(test);
    if (!parsed) return;
    const { row, col } = parsed;
    // A retried test counts by its final result.
    const cell: Cell = result.status === "passed" ? "pass" : result.status === "skipped" ? "skip" : "FAIL";
    if (!this.cells.has(row)) this.cells.set(row, new Map());
    this.cells.get(row)!.set(col, cell);
    this.columns.add(col);
    if (cell === "FAIL" && result.retry === test.retries) {
      const msg = (result.errors[0]?.message ?? "")
        .replace(/\u001b\[[0-9;]*m/g, "")
        .split("\n")
        .filter((l) => l.trim())
        .slice(0, 24)
        .join(" ")
        .replace(/\s+/g, " ");
      this.failures.push(`- **${row} @ ${col}** — ${msg.slice(0, 900)}`);
    }
  }

  onEnd(result: FullResult) {
    if (this.cells.size === 0) return;
    const cols = [...this.columns].sort((a, b) => parseInt(a) - parseInt(b));
    const icon = (c?: Cell) => (c === "pass" ? "✅" : c === "FAIL" ? "❌" : c === "skip" ? "⏭" : "·");
    const lines = [
      `## Layout matrix (docs/11 §3.4) — ${result.status}`,
      "",
      `| route | ${cols.join(" | ")} |`,
      `|---|${cols.map(() => ":-:").join("|")}|`,
      ...[...this.cells.entries()].filter(([, m]) => m.size > 0).map(([row, m]) => `| ${row} | ${cols.map((c) => icon(m.get(c))).join(" | ")} |`),
    ];
    const counts = [...this.cells.values()].flatMap((m) => [...m.values()]);
    lines.push(
      "",
      `**${counts.filter((c) => c === "pass").length} pass · ${counts.filter((c) => c === "FAIL").length} fail · ${counts.filter((c) => c === "skip").length} skipped**`,
    );
    if (this.failures.length) lines.push("", "### Failures", ...this.failures);
    const md = lines.join("\n") + "\n";
    const out = path.join(process.cwd(), "test-results");
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, "layout-matrix.md"), md);
    if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, md, { flag: "a" });
    console.log("\n" + md);
  }
}
