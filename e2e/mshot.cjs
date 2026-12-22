const { chromium } = require("@playwright/test");
const M = "http://127.0.0.1:3200";
async function run(){
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
  const p = await ctx.newPage();
  await p.goto(M + "/", { waitUntil:"networkidle" }); await p.getByText("В тренде").waitFor({timeout:15000}); await p.waitForTimeout(800);
  await p.screenshot({ path:"../docs/screens/mobile-feed.png" });
  await p.getByText("Поиск", { exact:true }).last().click(); await p.waitForTimeout(600);
  await p.locator("input").first().fill("заражение"); await p.getByText("Найти").last().click(); await p.waitForTimeout(1200);
  await p.screenshot({ path:"../docs/screens/mobile-search.png" });
  await p.getByText("Профиль", { exact:true }).last().click(); await p.waitForTimeout(600);
  await p.screenshot({ path:"../docs/screens/mobile-profile.png" });
  await b.close(); console.log("mobile shots done");
}
run().catch(e=>{console.error(e);process.exit(2);});