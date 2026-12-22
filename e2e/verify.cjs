const { chromium } = require("@playwright/test");
async function run(){
  const b = await chromium.launch();
  const p = await b.newPage({ viewport:{width:1440,height:900} });
  const errs=[]; p.on("pageerror",e=>errs.push(e.message)); p.on("console",m=>{if(m.type()==="error")errs.push(m.text());});
  const resp = await p.goto("http://localhost:3000/", { waitUntil:"networkidle" });
  console.log("HTTP " + resp.status() + " title=" + (await p.title()));
  await p.waitForSelector(".band", { timeout: 10000 });
  console.log("bands=" + (await p.locator(".band").count()) + " trending=" + (await p.locator(".trending-item").count()) + " lead=" + (await p.locator(".lead-title").count()));
  console.log("errors=" + errs.length + (errs.length?(" :: "+errs.slice(0,3).join(" | ")):""));
  await p.screenshot({ path:"../docs/screens/web-1440-feed.png" });
  await b.close();
}
run().catch(e=>{console.error(e);process.exit(2);});
