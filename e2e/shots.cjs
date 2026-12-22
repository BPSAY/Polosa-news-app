const { chromium } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const OUT = path.join(__dirname, "..", "docs", "screens");
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.SITE || "http://127.0.0.1:3000";

async function run() {
  const browser = await chromium.launch();
  const errors = [];

  async function shoot(name, width, height, url, actions) {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on("console", (m) => { if (m.type() === "error") errors.push(name + ": " + m.text()); });
    page.on("pageerror", (e) => errors.push(name + " pageerror: " + e.message));
    await page.goto(BASE + (url || "/"), { waitUntil: "networkidle" });
    await page.waitForTimeout(1200);
    if (actions) await actions(page);
    await page.screenshot({ path: path.join(OUT, name + ".png"), fullPage: false });
    await ctx.close();
    console.log("shot " + name);
  }

  await shoot("web-1440-feed", 1440, 900, "/");
  await shoot("web-1440-full", 1440, 2600, "/");
  await shoot("web-390-feed", 390, 844, "/");
  await shoot("web-390-full", 390, 2400, "/");
  await shoot("web-1440-article", 1440, 900, "/?article=1", async (p) => { await p.waitForSelector(".panel-content", { timeout: 8000 }).catch(()=>{}); await p.waitForTimeout(600); });
  await shoot("web-390-article", 390, 844, "/?article=1", async (p) => { await p.waitForSelector(".panel-content", { timeout: 8000 }).catch(()=>{}); await p.waitForTimeout(600); });
  await shoot("web-1440-topic", 1440, 900, "/?topic=sport");
  await shoot("web-390-search", 390, 844, "/?q=" + encodeURIComponent("заражение"));
  await shoot("web-1440-status", 1440, 900, "/", async (p) => { await p.click(".footer-link"); await p.waitForTimeout(1500); });

  await browser.close();
  fs.writeFileSync(path.join(OUT, "console-errors.txt"), errors.join("\n"));
  console.log("ERRORS: " + errors.length);
  if (errors.length) console.log(errors.join("\n"));
}
run().catch((e) => { console.error(e); process.exit(1); });
