const { chromium } = require("@playwright/test");
async function run(){
  const b = await chromium.launch();
  // Emulate the phone app in a browser; intercept to see what URL the app actually calls.
  const ctx = await b.newContext({ viewport:{width:390,height:844} });
  const p = await ctx.newPage();
  const apiCalls = [];
  p.on("request", r => { const u=r.url(); if (u.includes("/api/v1/status")||u.includes("/api/v1/articles")) apiCalls.push(u); });
  await p.goto("http://127.0.0.1:3200/", { waitUntil:"networkidle" });
  await p.getByText("В тренде").waitFor({ timeout: 15000 });
  // go to profile
  await p.getByText("Профиль", { exact:true }).last().click();
  await p.waitForTimeout(700);
  // clear URL field and type BARE IP
  const urlInput = p.locator("input").first();
  await urlInput.fill("");
  await urlInput.fill("192.168.1.110");
  await p.getByText("Проверить").click();
  await p.waitForTimeout(2500);
  const body = await p.locator("body").innerText();
  console.log("STATUS LINE: " + ((body.match(/Сервер[^\n]*/)||[""])[0]));
  console.log("BARE-IP status calls: " + JSON.stringify(apiCalls.filter(u=>u.includes(":8080")||u.includes("192.168.1.110"))));
  console.log("any call to port-80 (bad): " + apiCalls.some(u=>/^http:\/\/192\.168\.1\.110\//.test(u)));
  await b.close();
}
run().catch(e=>{console.error(e);process.exit(2);});
