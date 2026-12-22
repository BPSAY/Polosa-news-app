const { chromium } = require("@playwright/test");
const BASE = "http://127.0.0.1:3000";
async function main(){
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + "/?q=" + encodeURIComponent("заражение"), { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const msg = (await page.locator(".state-msg").first().textContent().catch(()=> "")) || "";
  console.log("SEARCH-STATE: " + msg.trim());
  await browser.close();
}
main().catch(e=>{console.error(e);process.exit(2);});
