/**
 * docs/19 T5 — smaller free PDFs + page-image previews. Needs Ghostscript + qpdf (scripts/lib/ghostscript.ts).
 *
 *   npm run pdf:compress -- --dry-run                 # every free past paper: before → after, dpi, pages, QA images
 *   npm run pdf:compress -- --dry-run --id <id>       # one resource
 *   npm run pdf:compress -- --apply                   # replace public files (ask the owner first!)
 *   npm run pdf:compress -- --pending --apply         # only needsCompression / missing previews (GitHub Actions)
 *   npm run pdf:compress -- --apply --previews-only   # (re)render previews, keep the files
 *   options: --dpi 150|200 (force) · --limit N · --keep-tmp
 *
 * Per resource:
 *   source = the served (S2-branded) file; the untouched upload stays in private originals/
 *   → grayscale when no page has colour (Ghostscript inkcov)
 *   → Ghostscript: images downsampled (200 dpi when that still meets ≤ 0.25 MB/page, else 150), JPEG q≈70,
 *     1-bit scans stay lossless, vector text + fonts untouched
 *   → qpdf --linearize (fast web view); the website line, its link and the title must survive
 *   → used only if ≥ 25 % smaller than the file served now; otherwise the current file stays.
 * Apply: new public key (new sha8 → CDN-safe) with Content-Disposition: attachment, DB update guarded on
 * the old r2Key, old object deleted (+ CDN purge if CLOUDFLARE_ZONE_ID/CLOUDFLARE_API_TOKEN), then page
 * previews (WebP 1000px + 480px) under previews/{id}/{sha8}/.
 * QA: content-qa/compress/<slug>.png (page 1 + middle page, before | after, plus 1:1 text crops) and
 * content-qa/compress/index.html + report.md.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const has = (flag: string) => process.argv.includes(flag);
const arg = (flag: string) => {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const APPLY = has("--apply");
const PENDING = has("--pending");
const PREVIEWS_ONLY = has("--previews-only");
const KEEP_TMP = has("--keep-tmp");
const ONLY = arg("--id");
const LIMIT = Number(arg("--limit") ?? 0) || undefined;
const FORCE_DPI = arg("--dpi") ? Number(arg("--dpi")) : undefined;

const TARGET_PER_PAGE = 0.25 * 1024 * 1024;
const MIN_SAVING = 0.25;
const QA_DIR = path.join(process.cwd(), "content-qa", "compress");
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(2)} MB`;

type Row = {
  id: string;
  slug: string;
  title: string;
  pages: number;
  before: number;
  after: number;
  dpi: number | null;
  gray: boolean;
  status: "compressed" | "skipped-small-gain" | "failed";
  perPage: number;
  qa?: string;
  note?: string;
  seconds: number;
};

async function main() {
  if (has("--merge-reports")) {
    // Re-runs of single files (--id) write their own report.json; fold them into the main one.
    const { readdirSync } = await import("node:fs");
    const main = JSON.parse(readFileSync(path.join(QA_DIR, "report.json"), "utf8")) as Row[];
    for (const f of readdirSync(QA_DIR).filter((n) => /^report-[a-f\d]{24}\.json$/.test(n))) {
      for (const r of JSON.parse(readFileSync(path.join(QA_DIR, f), "utf8")) as Row[]) {
        const i = main.findIndex((m) => m.id === r.id);
        if (i >= 0) main[i] = r;
        else main.push(r);
      }
      rmSync(path.join(QA_DIR, f));
    }
    writeReport(main);
    console.info(`Merged report: ${main.length} file(s).`);
    return;
  }
  if (!APPLY && !has("--dry-run")) {
    console.error("Pass --dry-run (report only) or --apply.");
    process.exit(1);
  }
  const { Types } = await import("mongoose");
  const { createHash } = await import("node:crypto");
  const { connectDb } = await import("@/lib/db/connect");
  const { Resource } = await import("@/lib/db/models");
  const { trusted } = await import("@/lib/db/trusted");
  const { copyObject, deleteObject, getObjectBytes, putObject } = await import("@/lib/r2/objects");
  const { attachmentDisposition, publicObjectUrl } = await import("@/lib/r2/keys");
  const { IMMUTABLE_CACHE } = await import("@/lib/r2/objects");
  const gs = await import("./lib/ghostscript");
  const { qaSheet, renderPreviews } = await import("./lib/pdfPreview");

  gs.ghostscript();
  gs.qpdf();
  const conn = await connectDb();
  console.info(`Database "${conn.connection.name}" — ${APPLY ? "APPLY" : "dry run"}${PENDING ? " (pending only)" : ""}${PREVIEWS_ONLY ? " (previews only)" : ""}`);

  const filter: Record<string, unknown> = {
    bucket: "public",
    isPaid: false,
    format: "pdf",
    mime: "application/pdf",
    ...(ONLY ? { _id: new Types.ObjectId(ONLY) } : {}),
    ...(PENDING ? { $or: trusted([{ needsCompression: true }, { previewPrefix: { $exists: false } }]) } : {}),
  };
  const q = Resource.find(filter, {
    title: 1, slug: 1, year: 1, part: 1, r2Key: 1, sizeBytes: 1, sha256: 1,
    status: 1, compressStatus: 1, previewPrefix: 1,
  }).sort({ year: -1, _id: 1 });
  if (LIMIT) q.limit(LIMIT);
  const docs = await q.lean();
  console.info(`${docs.length} free public PDF(s), ${mb(docs.reduce((s, d) => s + d.sizeBytes, 0))} served now`);

  const tmpRoot = path.join(os.tmpdir(), `slb-compress-${process.pid}`);
  mkdirSync(tmpRoot, { recursive: true });
  mkdirSync(QA_DIR, { recursive: true });
  const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
  const rows: Row[] = [];
  const oldUrls: string[] = [];
  const base = process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;

  for (const [i, d] of docs.entries()) {
    const id = String(d._id);
    const t0 = Date.now();
    const dir = path.join(tmpRoot, id);
    mkdirSync(dir, { recursive: true });
    const tag = `[${i + 1}/${docs.length}] ${d.slug}`;
    try {
      const served = await getObjectBytes("public", d.r2Key);
      const servedFile = path.join(dir, "served.pdf");
      writeFileSync(servedFile, served);

      if (PREVIEWS_ONLY) {
        if (APPLY) await publishPreviews(id, d.sha256, servedFile);
        console.info(`${tag}: previews ${APPLY ? "rendered" : "(dry run)"}`);
        continue;
      }

      // The served file is the S2-branded original: compressing it keeps the website line, its link and
      // the title metadata exactly where S2 put them (re-branding after Ghostscript can move the line).
      const srcFile = servedFile;
      const pages = gs.pageCount(srcFile);
      const gray = gs.isGrayscale(srcFile);

      // Highest dpi that still meets the per-page target (forced with --dpi).
      let chosen: { dpi: number; file: string } | null = null;
      for (const dpi of FORCE_DPI ? [FORCE_DPI] : [200, 150]) {
        const out = path.join(dir, `gs-${dpi}.pdf`);
        gs.compressPdf(srcFile, out, { dpi, gray });
        chosen = { dpi, file: out };
        if (readFileSync(out).byteLength <= TARGET_PER_PAGE * pages) break;
      }
      // Ghostscript drops the document info (title/subject/keywords set by S2) — copy it back, then linearize.
      const withMeta = path.join(dir, "meta.pdf");
      const metaBytes = await copyInfo(served, readFileSync(chosen!.file));
      writeFileSync(withMeta, metaBytes);
      const finalFile = path.join(dir, "final.pdf");
      gs.linearize(withMeta, finalFile);
      const final = readFileSync(finalFile);
      const kept = await brandingKept(served, metaBytes);
      const note = kept.ok ? undefined : `branding lost: ${kept.why}`;

      const saving = 1 - final.byteLength / served.byteLength;
      const status: Row["status"] = !kept.ok ? "failed" : saving >= MIN_SAVING ? "compressed" : "skipped-small-gain";
      const qa = path.join(QA_DIR, `${d.slug}.png`);
      await qaSheet({ before: servedFile, after: finalFile, pages, out: qa, dir, label: `${d.slug} — ${mb(served.byteLength)} → ${mb(final.byteLength)} · ${chosen!.dpi} dpi${gray ? " · gray" : ""}` });
      const row: Row = {
        id, slug: d.slug, title: d.title.en ?? d.slug, pages, before: served.byteLength, after: final.byteLength, dpi: chosen!.dpi, gray,
        status, perPage: final.byteLength / pages, qa: path.relative(QA_DIR, qa), note, seconds: (Date.now() - t0) / 1000,
      };
      rows.push(row);
      console.info(`${tag}: ${mb(row.before)} → ${mb(row.after)} (${(saving * 100).toFixed(0)}% smaller) · ${pages} p · ${row.dpi} dpi${gray ? " gray" : ""} · ${status}${note ? ` · ${note}` : ""} · ${row.seconds.toFixed(0)} s`);

      if (!APPLY) continue;
      let liveSha = d.sha256;
      let liveFile = servedFile;
      if (status === "compressed") {
        const sha = sha256(final);
        const dirKey = d.r2Key.slice(0, d.r2Key.lastIndexOf("/"));
        const key = `${dirKey}/${sha.slice(0, 8)}-${d.part}.pdf`;
        await putObject("public", key, final, { contentType: "application/pdf", cacheControl: IMMUTABLE_CACHE, contentDisposition: attachmentDisposition(d.slug) });
        const res = await Resource.updateOne(
          { _id: d._id, r2Key: d.r2Key },
          { $set: { r2Key: key, sizeBytes: final.byteLength, sha256: sha, pages, compressStatus: status, compressDpi: chosen!.dpi, compressedAt: new Date(), needsCompression: false } },
        );
        if (res.matchedCount === 0) {
          console.warn(`  ${d.slug}: changed meanwhile — skipped`);
          await deleteObject("public", key).catch(() => undefined);
          continue;
        }
        if (key !== d.r2Key) {
          await deleteObject("public", d.r2Key);
          if (base) oldUrls.push(publicObjectUrl(base, d.r2Key));
        }
        liveSha = sha;
        liveFile = finalFile;
      } else {
        // Keep the file, but as an attachment so the direct CDN link downloads. New key (…-dl.pdf): the
        // old URL may be cached at the edge for a year without the header.
        const key = d.r2Key.endsWith("-dl.pdf") ? d.r2Key : d.r2Key.replace(/\.pdf$/, "-dl.pdf");
        if (key !== d.r2Key) {
          await copyObject({ bucket: "public", key: d.r2Key }, { bucket: "public", key }, { contentType: "application/pdf", cacheControl: IMMUTABLE_CACHE, contentDisposition: attachmentDisposition(d.slug) });
        }
        const res = await Resource.updateOne(
          { _id: d._id, r2Key: d.r2Key },
          { $set: { r2Key: key, compressStatus: status, compressedAt: new Date(), needsCompression: false, pages } },
        );
        if (res.matchedCount === 0) {
          console.warn(`  ${d.slug}: changed meanwhile — skipped`);
          if (key !== d.r2Key) await deleteObject("public", key).catch(() => undefined);
          continue;
        }
        if (key !== d.r2Key) {
          await deleteObject("public", d.r2Key);
          if (base) oldUrls.push(publicObjectUrl(base, d.r2Key));
        }
      }
      await publishPreviews(id, liveSha, liveFile);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      rows.push({ id, slug: d.slug, title: d.title.en ?? d.slug, pages: 0, before: d.sizeBytes, after: d.sizeBytes, dpi: null, gray: false, status: "failed", perPage: 0, note: msg.slice(0, 200), seconds: (Date.now() - t0) / 1000 });
      console.error(`${tag}: FAILED — ${msg}`);
      if (APPLY) await Resource.updateOne({ _id: d._id }, { $set: { compressStatus: "failed" } }).catch(() => undefined);
    } finally {
      if (!KEEP_TMP) rmSync(dir, { recursive: true, force: true });
    }
  }

  async function publishPreviews(id: string, sha: string, file: string) {
    const out = await renderPreviews({ id, sha256: sha, file, dir: path.join(tmpRoot, id, "pv") });
    const { listKeys, deleteKeys } = await import("@/lib/r2/objects");
    const old = (await listKeys("public", `previews/${id}/`)).filter((k) => !k.startsWith(out.prefix));
    await Resource.updateOne({ _id: new Types.ObjectId(id) }, { $set: { previewPrefix: out.prefix, previewPages: out.pages, previewHeights: out.heights } });
    if (old.length) await deleteKeys("public", old).catch(() => undefined);
    console.info(`  previews: ${out.pages} page(s), ${mb(out.bytes)} (${out.prefix})`);
  }

  if (!PREVIEWS_ONLY) writeReport(rows);
  if (APPLY && oldUrls.length) await purgeCdn(oldUrls);
  if (!KEEP_TMP) rmSync(tmpRoot, { recursive: true, force: true });
  console.info(APPLY ? "Done. Pages pick up new sizes within their ISR window; downloads use the new file at once." : `Dry run — nothing written. Report: ${path.relative(process.cwd(), path.join(QA_DIR, "report.md"))}`);
}

/** Copy the document info dictionary (S2 title, subject, keywords, author, creator) onto `to`. */
async function copyInfo(from: Uint8Array, to: Uint8Array): Promise<Uint8Array> {
  const { PDFDocument } = await import("pdf-lib");
  const src = await PDFDocument.load(from, { ignoreEncryption: true, updateMetadata: false });
  const dst = await PDFDocument.load(to, { updateMetadata: false });
  const title = src.getTitle();
  if (title) dst.setTitle(title);
  const subject = src.getSubject();
  if (subject) dst.setSubject(subject);
  const keywords = src.getKeywords();
  if (keywords) dst.setKeywords([keywords]);
  const author = src.getAuthor();
  if (author) dst.setAuthor(author);
  const creator = src.getCreator();
  if (creator) dst.setCreator(creator);
  dst.setProducer("SL Book (Ghostscript + qpdf)");
  return dst.save({ useObjectStreams: true });
}

/**
 * Pages keep their orientation and size, and the website line's links and the document title survive Ghostscript. Checked with pdf-lib on
 * the pre-linearization file (pdf-lib can't read /Info of linearized files; qpdf only re-orders objects).
 */
async function brandingKept(before: Uint8Array, after: Uint8Array): Promise<{ ok: boolean; why?: string }> {
  const { PDFArray, PDFDocument, PDFName } = await import("pdf-lib");
  const facts = async (bytes: Uint8Array) => {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    let links = 0;
    for (const p of doc.getPages()) {
      const annots = p.node.lookupMaybe(PDFName.of("Annots"), PDFArray);
      for (let i = 0; i < (annots?.size() ?? 0); i++) if (String(annots!.lookup(i)).includes("/URI")) links++;
    }
    // What a viewer shows: width × height after /Rotate, rounded to whole points.
    const shapes = doc.getPages().map((p) => {
      const { width, height } = p.getSize();
      const turned = p.getRotation().angle % 180 !== 0;
      return `${Math.round(turned ? height : width)}x${Math.round(turned ? width : height)}`;
    });
    return { title: doc.getTitle() ?? "", links, shapes };
  };
  const [b, a] = [await facts(before), await facts(after)];
  if (a.shapes.length !== b.shapes.length) return { ok: false, why: `pages ${b.shapes.length} → ${a.shapes.length}` };
  const turned = b.shapes.findIndex((s, i) => s !== a.shapes[i]);
  if (turned >= 0) return { ok: false, why: `page ${turned + 1} changed shape/orientation (${b.shapes[turned]} → ${a.shapes[turned]})` };
  if (a.links < b.links) return { ok: false, why: `links ${b.links} → ${a.links}` };
  if (b.title && a.title !== b.title) return { ok: false, why: "title metadata changed" };
  return { ok: true };
}

function writeReport(rows: Row[]) {
  const ok = rows.filter((r) => r.status !== "failed");
  const before = ok.reduce((s, r) => s + r.before, 0);
  const after = ok.reduce((s, r) => s + (r.status === "compressed" ? r.after : r.before), 0);
  const lines = [
    `# PDF compression ${APPLY ? "APPLY" : "dry run"} — ${new Date().toISOString().slice(0, 16)}Z`,
    "",
    `${rows.length} file(s) · served now **${mb(before)}** → **${mb(after)}** (${before ? ((1 - after / before) * 100).toFixed(0) : 0}% smaller) · target ≤ 0.25 MB/page · used only if ≥ 25% smaller`,
    "",
    "| # | Paper | Pages | Before | After | Saving | MB/page | DPI | Gray | Result | QA |",
    "|---|---|---:|---:|---:|---:|---:|---:|:-:|---|---|",
    ...rows.map((r, i) =>
      `| ${i + 1} | ${r.slug} | ${r.pages || "?"} | ${mb(r.before)} | ${mb(r.after)} | ${r.status === "failed" ? "—" : `${((1 - r.after / r.before) * 100).toFixed(0)}%`} | ${r.pages ? (r.perPage / 1048576).toFixed(2) : "—"} | ${r.dpi ?? "—"} | ${r.gray ? "yes" : ""} | ${r.status}${r.note ? ` (${r.note})` : ""} | ${r.qa ? `[png](${r.qa})` : ""} |`,
    ),
  ];
  writeFileSync(path.join(QA_DIR, "report.md"), lines.join("\n") + "\n");
  writeFileSync(path.join(QA_DIR, "report.json"), JSON.stringify(rows, null, 1));
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const html = `<!doctype html><meta charset="utf-8"><title>PDF compression ${APPLY ? "apply" : "dry run"}</title>
<style>body{font:14px system-ui;margin:24px;color:#1e293b}table{border-collapse:collapse}td,th{border:1px solid #cbd5e1;padding:4px 8px;text-align:right}td:nth-child(2){text-align:left}
.bad{color:#b91c1c}.qa{margin:28px 0}.qa img{max-width:100%;border:1px solid #cbd5e1}</style>
<h1>PDF compression — ${APPLY ? "applied" : "dry run (nothing written)"}</h1>
<p>${rows.length} files · served now <b>${mb(before)}</b> → <b>${mb(after)}</b> (${before ? ((1 - after / before) * 100).toFixed(0) : 0}% smaller). Target ≤ 0.25 MB/page; a file is replaced only if ≥ 25% smaller.</p>
<table><tr><th>#</th><th>Paper</th><th>Pages</th><th>Before</th><th>After</th><th>Saving</th><th>MB/page</th><th>DPI</th><th>Gray</th><th>Result</th></tr>
${rows.map((r, i) => `<tr><td>${i + 1}</td><td><a href="#${esc(r.slug)}">${esc(r.slug)}</a></td><td>${r.pages || "?"}</td><td>${mb(r.before)}</td><td>${mb(r.after)}</td><td>${r.status === "failed" ? "—" : `${((1 - r.after / r.before) * 100).toFixed(0)}%`}</td><td class="${r.perPage > TARGET_PER_PAGE ? "bad" : ""}">${r.pages ? (r.perPage / 1048576).toFixed(2) : "—"}</td><td>${r.dpi ?? "—"}</td><td>${r.gray ? "yes" : ""}</td><td class="${r.status === "compressed" ? "" : "bad"}">${r.status}${r.note ? ` — ${esc(r.note)}` : ""}</td></tr>`).join("\n")}
</table>
${rows.filter((r) => r.qa).map((r) => `<div class="qa" id="${esc(r.slug)}"><h3>${esc(r.slug)}</h3><img loading="lazy" src="${esc(r.qa!)}" alt="before | after"></div>`).join("\n")}`;
  writeFileSync(path.join(QA_DIR, "index.html"), html);
}

async function purgeCdn(urls: string[]) {
  const zone = process.env.CLOUDFLARE_ZONE_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!zone || !token) return console.info("CDN purge skipped (no CLOUDFLARE_ZONE_ID / CLOUDFLARE_API_TOKEN); old objects are deleted and unlinked.");
  for (let i = 0; i < urls.length; i += 30) {
    const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${zone}/purge_cache`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ files: urls.slice(i, i + 30) }),
    });
    if (!res.ok) console.warn(`CDN purge responded ${res.status}`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
