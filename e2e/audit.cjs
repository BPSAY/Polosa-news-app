const { chromium } = require("@playwright/test");
const BASE = process.env.SITE || "http://127.0.0.1:3000";

function overlap(a, b) {
  const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return ix > 2 && iy > 2;
}

async function audit(page, label) {
  return await page.evaluate(() => {
    function overlap(a, b) {
      const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
      const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      return ix > 2 && iy > 2;
    }
    const out = { label: document.title, issues: [] };
    const vw = window.innerWidth;
    // horizontal overflow
    const de = document.documentElement;
    if (de.scrollWidth > de.clientWidth + 1) out.issues.push("H-SCROLL " + de.scrollWidth + ">" + de.clientWidth);
    // broken images
    const imgs = [...document.images];
    const broken = imgs.filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute("src"));
    if (broken.length) out.issues.push("BROKEN-IMG " + broken.length);
    // clipped headlines (headlines must not be vertically clipped)
    const heads = [...document.querySelectorAll(".lead-title, .card-title")];
    heads.forEach((h, i) => {
      if (h.scrollHeight > h.clientHeight + 3) out.issues.push("CLIP-HEADLINE#" + i + " " + h.textContent.slice(0, 30) + " sh=" + h.scrollHeight + " ch=" + h.clientHeight);
    });
    // overlap: lead vs each card in same band
    [...document.querySelectorAll(".band")].forEach((band, bi) => {
      const lead = band.querySelector(".lead");
      const cards = [...band.querySelectorAll(".card")];
      const rects = cards.map((c) => c.getBoundingClientRect());
      if (lead) {
        const lb = lead.getBoundingClientRect();
        cards.forEach((c, ci) => { if (overlap(lb, c.getBoundingClientRect())) out.issues.push("OVERLAP lead/card band" + bi + " card" + ci); });
      }
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) if (overlap(rects[i], rects[j])) out.issues.push("OVERLAP card/card band" + bi + " " + i + "/" + j);
    });
    // topic strip selected segment height
    const sel = document.querySelector(".topic-seg.selected");
    if (sel) { const h = sel.getBoundingClientRect().height; if (h < 50 || h > 62) out.issues.push("SEG-HEIGHT " + Math.round(h)); }
    // header + topic strip sticky?
    const hdr = document.querySelector(".site-header");
    if (hdr && getComputedStyle(hdr).position !== "sticky") out.issues.push("HEADER-NOT-STICKY");
    // elements wider than viewport
    [...document.querySelectorAll("main *")].forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > vw + 2 && r.right > vw + 2 && getComputedStyle(el).position !== "fixed") out.issues.push("WIDE " + el.className + " w=" + Math.round(r.width));
    });
    return out;
  });
}

async function run() {
  const browser = await chromium.launch();
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    for (const url of ["/", "/?topic=sport", "/?q=" + encodeURIComponent("заражение"), "/?article=1"]) {
      await page.goto(BASE + url, { waitUntil: "networkidle" });
      await page.waitForTimeout(1000);
      if (url.includes("article")) { await page.waitForSelector(".panel-content", { timeout: 6000 }).catch(() => {}); await page.waitForTimeout(400); }
      const r = await audit(page, url);
      console.log("[" + w + "] " + url + " -> " + (r.issues.length ? "ISSUES: " + r.issues.join(" | ") : "OK"));
    }
    await ctx.close();
  }
  await browser.close();
}
run().catch((e) => { console.error(e); process.exit(1); });