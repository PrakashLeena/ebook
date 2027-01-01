/**
 * Tiny HTML tokenizer + tree + allowlist sanitizer for MCQ content (docs/18 S5). Pure, no deps.
 *
 * Safety does not depend on parsing "like a browser": the sanitizer re-serialises ONLY allowlisted
 * tags and attributes from the token stream, escapes every `<`/`>` in text and every quote in
 * attribute values, and drops the contents of raw-text elements (script, style, …). Whatever the
 * input, the output can only contain the markup built here.
 */

export type HtmlNode = HtmlElement | HtmlText;
export type HtmlText = { type: "text"; text: string };
export type HtmlElement = { type: "el"; tag: string; attrs: Record<string, string>; children: HtmlNode[]; parent?: HtmlElement };

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
/** Elements whose content is never markup — skipped wholesale. */
const RAW = new Set(["script", "style", "textarea", "title", "noscript", "template", "iframe", "xmp", "noembed", "noframes", "plaintext"]);
/** Closing one of these implicitly closes an open <p> / <li> / … (enough for our templates). */
const AUTO_CLOSE: Record<string, Set<string>> = {
  p: new Set(["p", "div", "ol", "ul", "table", "section", "article", "header", "footer", "figure", "h1", "h2", "h3", "h4", "li"]),
  li: new Set(["li"]),
  td: new Set(["td", "th", "tr"]),
  th: new Set(["td", "th", "tr"]),
  tr: new Set(["tr"]),
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", minus: "−", times: "×", deg: "°" };

/** Decode the entities we meet in practice (named subset + numeric). Unknown ones stay as text. */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export const escapeText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttr = (s: string) => escapeText(s).replace(/"/g, "&quot;");

const TAG_RE = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/y;
const ATTR_RE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function parseAttrs(src: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of src.matchAll(ATTR_RE)) {
    const name = m[1].toLowerCase();
    if (name in out) continue;
    out[name] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return out;
}

/** Parse to a forgiving tree (unclosed tags close at their parent's end; stray end tags are ignored). */
export function parseHtml(html: string): HtmlElement {
  const root: HtmlElement = { type: "el", tag: "#root", attrs: {}, children: [] };
  let cur = root;
  let i = 0;
  const text = (t: string) => {
    if (t) cur.children.push({ type: "text", text: decodeEntities(t) });
  };
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt < 0) {
      text(html.slice(i));
      break;
    }
    text(html.slice(i, lt));
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    if (html.startsWith("<!", lt) || html.startsWith("<?", lt)) {
      const end = html.indexOf(">", lt);
      i = end < 0 ? html.length : end + 1;
      continue;
    }
    TAG_RE.lastIndex = lt;
    const m = TAG_RE.exec(html);
    if (!m) {
      text("<");
      i = lt + 1;
      continue;
    }
    i = TAG_RE.lastIndex;
    const closing = m[1] === "/";
    const tag = m[2].toLowerCase();
    if (closing) {
      for (let n: HtmlElement | undefined = cur; n && n !== root; n = n.parent) {
        if (n.tag === tag) {
          cur = n.parent ?? root;
          break;
        }
      }
      continue;
    }
    if (RAW.has(tag)) {
      const end = html.toLowerCase().indexOf(`</${tag}`, i);
      const close = end < 0 ? -1 : html.indexOf(">", end);
      i = close < 0 ? html.length : close + 1;
      continue;
    }
    // <p> inside <p>, <li> after <li> … close the open one first.
    for (let n: HtmlElement | undefined = cur; n && n !== root; n = n.parent) {
      if (AUTO_CLOSE[n.tag]?.has(tag)) {
        cur = n.parent ?? root;
        break;
      }
      if (n.tag === "ol" || n.tag === "ul" || n.tag === "table" || n.tag === "svg") break;
    }
    const el: HtmlElement = { type: "el", tag, attrs: parseAttrs(m[3]), children: [], parent: cur };
    cur.children.push(el);
    if (!VOID.has(tag) && m[4] !== "/") cur = el;
  }
  return root;
}

// ── Queries ──────────────────────────────────────────────────────────────────────────────────

export const hasClass = (el: HtmlElement, cls: string) => (el.attrs.class ?? "").split(/\s+/).includes(cls);

export function findAll(node: HtmlElement, pred: (el: HtmlElement) => boolean, out: HtmlElement[] = []): HtmlElement[] {
  for (const c of node.children) {
    if (c.type !== "el") continue;
    if (pred(c)) out.push(c);
    findAll(c, pred, out);
  }
  return out;
}
export const findFirst = (node: HtmlElement, pred: (el: HtmlElement) => boolean): HtmlElement | undefined => findAll(node, pred)[0];
export const byClass = (cls: string) => (el: HtmlElement) => hasClass(el, cls);
export const byTag = (tag: string) => (el: HtmlElement) => el.tag === tag;

export function textOf(node: HtmlNode): string {
  if (node.type === "text") return node.text;
  return node.children.map(textOf).join("");
}

/** Raw (unsanitised) inner HTML — only ever fed back into sanitizeHtml(). */
export function innerHtml(node: HtmlElement): string {
  return node.children.map(outer).join("");
}
function outer(n: HtmlNode): string {
  if (n.type === "text") return escapeText(n.text);
  const attrs = Object.entries(n.attrs)
    .map(([k, v]) => ` ${k}="${escapeAttr(v)}"`)
    .join("");
  if (VOID.has(n.tag)) return `<${n.tag}${attrs}>`;
  return `<${n.tag}${attrs}>${n.children.map(outer).join("")}</${n.tag}>`;
}

// ── Sanitizer ────────────────────────────────────────────────────────────────────────────────

const HTML_TAGS = new Set([
  "p", "br", "b", "strong", "i", "em", "u", "sub", "sup", "span", "div", "small",
  "table", "thead", "tbody", "tr", "td", "th", "caption", "img", "figure", "figcaption", "ul", "ol", "li", "hr",
]);
const SVG_TAGS = new Set(["svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan", "defs", "marker", "title"]);
/** Unknown-but-harmless wrappers: keep their children, drop the tag. */
const UNWRAP = new Set(["a", "font", "section", "article", "header", "footer", "main", "center", "label", "abbr", "mark", "code", "pre", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "big", "s", "strike", "del", "ins", "nobr"]);

const COMMON_ATTRS = new Set(["title", "lang", "dir"]);
const TAG_ATTRS: Record<string, Set<string>> = {
  td: new Set(["colspan", "rowspan", "align"]),
  th: new Set(["colspan", "rowspan", "align"]),
  img: new Set(["src", "alt", "width", "height"]),
  ol: new Set(["start", "type"]),
};
const SVG_ATTRS = new Set([
  "viewbox", "width", "height", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "d", "points", "dx", "dy",
  "fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "stroke-opacity", "fill-opacity", "opacity",
  "transform", "font-size", "font-weight", "font-style", "font-family", "text-anchor", "dominant-baseline", "baseline-shift",
  "marker-end", "marker-start", "marker-mid", "id", "refx", "refy", "markerwidth", "markerheight", "markerunits", "orient",
  "preserveaspectratio", "fill-rule", "clip-rule", "letter-spacing", "xmlns",
]);

const NUMERIC = /^\d{1,4}(?:\.\d+)?(?:px|%)?$/;
const DATA_IMAGE = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/;

export type SanitizeOptions = {
  /** Prefix for SVG ids (and their url(#…) references) so 50 inline SVGs don't collide. */
  idPrefix: string;
  /** Allowed <img src>: data: images (stripped later into R2) and/or URLs under these origins. */
  imageOrigins: string[];
  allowDataImages: boolean;
};

export type SanitizeResult = { html: string; dataImages: number; droppedImages: number };

/** Allowlist sanitizer: everything not listed is removed (or unwrapped, keeping its text). */
export function sanitizeHtml(input: string, opts: SanitizeOptions): SanitizeResult {
  const tree = parseHtml(input);
  const stats = { dataImages: 0, droppedImages: 0 };
  const prefix = opts.idPrefix.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeUrlRef = (v: string) => {
    const m = /^url\(\s*#([a-zA-Z0-9_-]+)\s*\)$/.exec(v.trim());
    return m ? `url(#${prefix}${m[1]})` : null;
  };

  const ser = (n: HtmlNode, inSvg: boolean): string => {
    if (n.type === "text") return escapeText(n.text);
    const tag = n.tag;
    const svg = inSvg || tag === "svg";
    const allowed = svg ? SVG_TAGS.has(tag) : HTML_TAGS.has(tag);
    const kids = () => n.children.map((c) => ser(c, svg)).join("");
    if (!allowed) return !svg && UNWRAP.has(tag) ? kids() : "";

    const attrs: string[] = [];
    for (const [name, raw] of Object.entries(n.attrs)) {
      const v = raw.trim();
      if (name.startsWith("on") || /javascript:|expression\(|@import/i.test(v)) continue;
      if (svg) {
        // Convert exported graph styles to safe presentation attributes.
        if (name === "style") {
          for (const declaration of v.split(";")) {
            const match = /^\s*(fill|stroke|stroke-width|font-size)\s*:\s*(none|#[a-f\d]{3,8}|rgb\([\d, ]+\)|[\d.]+(?:px)?)\s*$/i.exec(declaration);
            if (match && !(match[1] in n.attrs)) attrs.push(` ${match[1]}="${match[2]}"`);
          }
          continue;
        }
        if (!SVG_ATTRS.has(name)) continue;
        if (name === "xmlns") {
          if (v !== "http://www.w3.org/2000/svg") continue;
        } else if (name === "id") {
          if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,40}$/.test(v)) continue;
          attrs.push(` id="${prefix}${v}"`);
          continue;
        } else if (/url\(/i.test(v)) {
          const ref = safeUrlRef(v);
          if (!ref) continue;
          attrs.push(` ${name}="${ref}"`);
          continue;
        } else if (v.length > 4000) continue;
        attrs.push(` ${name}="${escapeAttr(v)}"`);
        continue;
      }
      if (name === "class" && /^(eq|fx)$/.test(v)) {
        attrs.push(` class="${v}"`);
        continue;
      }
      if (!(COMMON_ATTRS.has(name) || TAG_ATTRS[tag]?.has(name))) continue;
      if (tag === "img" && name === "src") continue; // handled below
      if ((name === "width" || name === "height") && !NUMERIC.test(v)) continue;
      if ((name === "colspan" || name === "rowspan" || name === "start") && !/^\d{1,3}$/.test(v)) continue;
      if (name === "align" && !/^(left|right|center)$/i.test(v)) continue;
      if (name === "type" && !/^[1aAiI]$/.test(v)) continue;
      attrs.push(` ${name}="${escapeAttr(v.slice(0, 300))}"`);
    }

    if (tag === "img") {
      const src = (n.attrs.src ?? "").trim();
      const okData = opts.allowDataImages && DATA_IMAGE.test(src);
      const okUrl = opts.imageOrigins.some((o) => src.startsWith(`${o}/`)) && !/["'<>\s]/.test(src);
      if (!okData && !okUrl) {
        stats.droppedImages++;
        return "";
      }
      if (okData) stats.dataImages++;
      // inline style width (the template's `style="width:170px"`) → width attribute
      const w = /(?:^|;)\s*width\s*:\s*(\d{1,4})px/i.exec(n.attrs.style ?? "");
      if (w && !("width" in n.attrs)) attrs.push(` width="${w[1]}"`);
      if (!("alt" in n.attrs)) attrs.push(' alt=""');
      return `<img src="${escapeAttr(src.replace(/\s+/g, ""))}"${attrs.join("")} loading="lazy" decoding="async">`;
    }
    if (tag === "br" || tag === "hr") return `<${tag}>`;
    if (svg && tag === "svg" && !("xmlns" in n.attrs)) attrs.push(' xmlns="http://www.w3.org/2000/svg"');
    return `<${tag}${attrs.join("")}>${kids()}</${tag}>`;
  };

  const html = tree.children
    .map((c) => ser(c, false))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  return { html, ...stats };
}

/** Every `data:image/...` src in sanitized HTML, in order (to move into R2 on publish). */
export function dataImageSrcs(html: string): string[] {
  return [...html.matchAll(/<img src="(data:image\/[a-z]+;base64,[A-Za-z0-9+/=]+)"/g)].map((m) => m[1]);
}
