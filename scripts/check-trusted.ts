/**
 * Guard for CLAUDE.md rule 15 / the sanitizeFilter bug class.
 *
 * Mongoose runs `sanitizeFilter` on every model query (src/lib/db/connect.ts): an object with
 * `$` keys on a field path — `{ userId: { $exists: false } }` — is silently rewritten to
 * `{ userId: { $eq: { $exists: false } } }` and matches nothing. Our own operators must be
 * wrapped one by one: `{ userId: trusted({ $exists: false }) }`. (A trusted() around a whole
 * `{ $or: [...] }` does NOT protect the operators inside it.)
 *
 *   npm run check:trusted
 *
 * Flags every object literal with a query operator key unless it is:
 *   - inside a `trusted(...)` call,
 *   - under an aggregation / update stage key (`$match`, `$pull`, …) — not sanitized,
 *   - an argument of a raw driver call whose callee goes through `.collection` — not sanitized,
 *   - on a line (or right after a line) with `trusted-check-ignore: <reason>`.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import ts from "typescript";

/** Field-level query operators that sanitizeFilter rewrites. ($eq alone is allowed.) */
const QUERY_OPERATORS = new Set([
  "$ne", "$exists", "$in", "$nin", "$gt", "$gte", "$lt", "$lte", "$not", "$regex",
  "$elemMatch", "$size", "$all", "$type", "$mod",
]);
/** Logical operators sanitizeFilter recurses into (their contents are still checked). */
const LOGICAL = new Set(["$or", "$and", "$nor"]);
const IGNORE = /trusted-check-ignore:\s*\S/;

export type Finding = { file: string; line: number; text: string };

const keyName = (name: ts.PropertyName): string | undefined =>
  ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name) ? name.text : undefined;

function isExempt(node: ts.Node, lines: string[], sf: ts.SourceFile): boolean {
  const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line;
  if (IGNORE.test(lines[line] ?? "") || IGNORE.test(lines[line - 1] ?? "")) return true;
  // sanitizeFilter recurses into $or/$and/$nor, so a trusted() *above* one of those protects nothing.
  let crossedLogical = false;
  for (let p: ts.Node | undefined = node.parent; p; p = p.parent) {
    if (ts.isCallExpression(p)) {
      const callee = p.expression.getText(sf);
      if ((callee === "trusted" || callee.endsWith(".trusted")) && !crossedLogical) return true;
      if (/\.collection\b/.test(callee)) return true; // raw driver: no sanitizeFilter
    }
    if (ts.isPropertyAssignment(p)) {
      const k = keyName(p.name);
      if (k && LOGICAL.has(k)) crossedLogical = true;
      else if (k?.startsWith("$")) return true; // $match, $pull, $set…: not sanitized
    }
  }
  return false;
}

export function checkSource(file: string, source: string): Finding[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lines = source.split(/\r?\n/);
  const out: Finding[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isObjectLiteralExpression(node) &&
      node.properties.some((p) => ts.isPropertyAssignment(p) && QUERY_OPERATORS.has(keyName(p.name) ?? "")) &&
      !isExempt(node, lines, sf)
    ) {
      const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line;
      out.push({ file, line: line + 1, text: (lines[line] ?? "").trim() });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".d.ts")) acc.push(full);
  }
  return acc;
}

export function checkRepo(root = process.cwd()): Finding[] {
  return ["src", "scripts"].flatMap((d) =>
    walk(path.join(root, d)).flatMap((f) => checkSource(path.relative(root, f).split(path.sep).join("/"), readFileSync(f, "utf8"))),
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const findings = checkRepo();
  for (const f of findings) console.error(`${f.file}:${f.line}  ${f.text}`);
  if (findings.length) {
    console.error(`\n${findings.length} query operator(s) not wrapped in trusted() — sanitizeFilter turns them into $eq matches.`);
    console.error("Wrap each operator object: { field: trusted({ $in: list }) }, or mark a raw-driver filter with `// trusted-check-ignore: <reason>`.");
    process.exit(1);
  }
  console.log("check:trusted — every query operator is wrapped in trusted().");
}
