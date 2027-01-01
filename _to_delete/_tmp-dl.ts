(async () => {
  const site = "https://www.slbook.website";
  const html = await (await fetch(site + "/ta/paper/2026-al-physics-past-paper-tamil-medium")).text();
  const id = /\/api\/download\/([a-f\d]{24})/.exec(html)?.[1];
  const direct = /href="(https:\/\/files\.[^"]+\.pdf)"[^>]*data-download/.exec(html)?.[1];
  const time = async (url: string, init: RequestInit) => { const t = performance.now(); const r = await fetch(url, init); await r.arrayBuffer().catch(() => 0); return { status: r.status, ms: Math.round(performance.now() - t), location: r.headers.get("location"), size: r.headers.get("content-range") }; };
  const out: Record<string, unknown> = { id, direct };
  if (id) {
    const hop = []; for (let i = 0; i < 3; i++) hop.push(await time(`${site}/api/download/${id}`, { redirect: "manual" }));
    out.apiHop = hop;
    const loc = hop[0]?.location; if (loc) { const f = []; for (let i = 0; i < 3; i++) f.push(await time(loc, { headers: { Range: "bytes=0-0" } })); out.cdnFirstByte = f; }
  }
  if (direct) { const f = []; for (let i = 0; i < 3; i++) f.push(await time(direct, { headers: { Range: "bytes=0-0" } })); out.directFirstByte = f; }
  console.log(JSON.stringify(out));
})();
