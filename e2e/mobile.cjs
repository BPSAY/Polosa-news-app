const { chromium } = require("@playwright/test");
const BASE = "http://127.0.0.1:3200";
let fails = 0;
function ok(n, c, x) { if (c) console.log("PASS " + n); else { fails++; console.log("FAIL " + n + (x ? " :: " + x : "")); } }
async function run(){
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/", { waitUntil: "networkidle" });
  await p.getByText("В тренде").waitFor({ timeout: 15000 });
  ok("M feed renders with trending", true);
  ok("M topic strip", (await p.getByText("Технологии").count()) >= 1);

  // open the first article headline (lead title is a big text node)
  const leadText = await p.locator("[role~=button], div").filter({ hasText: /\S/ }).first().innerText().catch(()=>"");
  // find any trending item and open it
  await p.getByText("Роспотребнадзор", { exact: false }).first().click();
  await p.waitForTimeout(1500);
  const bodyTxt = (await p.locator("body").innerText().catch(()=>"")) || "";
  ok("M article screen", bodyTxt.includes("Читать на"), bodyTxt.slice(0, 120));

  // like while logged out -> auth modal
  const heart = p.getByText(/^♥/).first();
  await heart.click();
  await p.waitForTimeout(1200);
  const modalTxt = (await p.locator("body").innerText().catch(()=>"")) || "";
  ok("M auth modal after like", modalTxt.includes("Регистрация") || modalTxt.includes("Вход"), modalTxt.slice(0,200));

  // switch to register and fill
  await p.getByText("Зарегистрируйтесь").first().click();
  await p.waitForTimeout(600);
  const inputs = p.locator("input");
  await inputs.nth(0).fill("Моб Юзер");
  await inputs.nth(1).fill("mob" + Date.now() + "@example.com");
  await inputs.nth(2).fill("password123");
  await p.getByText(/^Зарегистрироваться$/).last().click();
  await p.waitForTimeout(2500);
  const after = (await p.locator("body").innerText().catch(()=>"")) || "";
  ok("M registered, back on article", after.includes("Читать на"), after.slice(0,150));
  ok("M like applied (heart count)", /^♥\s*[1-9]/m.test(after) || /♥\s*[1-9]/.test(after), (after.match(/♥[^\n]*/) || [""])[0]);

  // bookmark
  await p.getByText("В закладки").first().click();
  await p.waitForTimeout(1200);
  const afterBm = (await p.locator("body").innerText().catch(()=>"")) || "";
  ok("M bookmark applied", afterBm.includes("В закладках"), "");

  await p.screenshot({ path: "../docs/screens/mobile-web-article.png" });
  await ctx.close();

  // second context: check shared bookmark appears for same user via login
  await b.close();
  console.log(fails ? fails + " FAILED" : "ALL MOBILE PASSED");
  process.exit(fails ? 1 : 0);
}
run().catch(e => { console.error(e); process.exit(2); });
