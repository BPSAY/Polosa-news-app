const { chromium } = require("@playwright/test");
async function main(){
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto("http://127.0.0.1:3100/", { waitUntil: "networkidle" });
  await p.waitForTimeout(1500);
  const notice = (await p.locator(".demo-notice").textContent().catch(()=>"")) || "";
  console.log("DEMO-NOTICE: " + notice.trim());
  await p.screenshot({ path: "../docs/screens/web-1440-demo.png", fullPage: false });
  await b.close();
}
main().catch(e=>{console.error(e);process.exit(2);});
