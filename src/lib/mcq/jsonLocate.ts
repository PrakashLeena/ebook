/**
 * Line numbers for JSON paths (docs/18 S5 "line-precise errors"). A small position-tracking JSON
 * scanner: it does not build values, it only records the line where each path's value starts.
 * Pure — used by the admin upload to turn Zod issue paths into "line 214: questions.16.answer …".
 */

export type PathKey = string | number;

/** 1-based line of a character offset. */
export function lineOf(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

/** "Unexpected token } in JSON at position 123" / "(line 4 column 2)" → line number. */
export function jsonSyntaxLine(text: string, err: unknown): number | undefined {
  const msg = err instanceof Error ? err.message : String(err);
  const lc = /line (\d+) column \d+/.exec(msg);
  if (lc) return Number(lc[1]);
  const pos = /position (\d+)/.exec(msg);
  return pos ? lineOf(text, Number(pos[1])) : undefined;
}

/** Map of "a.0.b" → line where that value starts (valid JSON only). */
export function jsonPathLines(text: string): Map<string, number> {
  const out = new Map<string, number>();
  let i = 0;
  let line = 1;
  const ws = () => {
    while (i < text.length) {
      const c = text[i];
      if (c === "\n") line++;
      else if (c !== " " && c !== "\t" && c !== "\r") break;
      i++;
    }
  };
  const str = () => {
    i++; // opening quote
    let s = "";
    while (i < text.length && text[i] !== '"') {
      if (text[i] === "\\") {
        s += text[i + 1] === '"' ? '"' : text[i + 1] === "\\" ? "\\" : text[i + 1];
        i += 2;
        continue;
      }
      if (text[i] === "\n") line++;
      s += text[i++];
    }
    i++;
    return s;
  };
  const value = (path: PathKey[]): void => {
    ws();
    out.set(path.join("."), line);
    const c = text[i];
    if (c === "{") {
      i++;
      ws();
      if (text[i] === "}") {
        i++;
        return;
      }
      while (i < text.length) {
        ws();
        const key = str();
        ws();
        i++; // :
        value([...path, key]);
        ws();
        if (text[i] === ",") {
          i++;
          continue;
        }
        i++; // }
        return;
      }
    } else if (c === "[") {
      i++;
      ws();
      if (text[i] === "]") {
        i++;
        return;
      }
      for (let n = 0; i < text.length; n++) {
        value([...path, n]);
        ws();
        if (text[i] === ",") {
          i++;
          continue;
        }
        i++; // ]
        return;
      }
    } else if (c === '"') {
      str();
    } else {
      while (i < text.length && !/[\s,\]}]/.test(text[i])) i++;
    }
  };
  value([]);
  return out;
}

/** Nearest recorded line for a path (falls back to its parents). */
export function lineForPath(lines: Map<string, number>, path: readonly PathKey[]): number | undefined {
  for (let n = path.length; n >= 0; n--) {
    const hit = lines.get(path.slice(0, n).join("."));
    if (hit != null) return hit;
  }
  return undefined;
}
