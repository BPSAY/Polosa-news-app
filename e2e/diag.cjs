const { chromium } = require("@playwright/test");
async function run(){
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.on("console", m => console.log("CONSOLE["+m.type()+"]: " + m.text()));
  p.on("pageerror", e => console.log("PAGEERROR: " + e.message));
  p.on("requestfailed", r => console.log("REQFAIL: " + r.url() + " " + (r.failure()?.errorText||"")));
  await p.goto("http://127.0.0.1:3200/", { waitUntil: "networkidle" });
  await p.waitForTimeout(3000);
  const body = (await p.locator("body").innerText().catch(()=>"")) || "";
  console.log("BODY: " + body.slice(0,400));
  await p.screenshot({ path: "../docs/screens/mobile-web-diagnose.png" });
  await b.close();
}
run().catch(e=>{console.error(e);process.exit(2);});
