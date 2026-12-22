const { chromium } = require("@playwright/test");
const WEB = "http://127.0.0.1:3000";
const MOB = "http://127.0.0.1:3200";
let fails = 0;
function ok(n,c,x){ if(c) console.log("PASS "+n); else { fails++; console.log("FAIL "+n+(x?" :: "+x:"")); } }
async function run(){
  const b = await chromium.launch();
  const email = "shared_" + Date.now() + "@example.com";
  const pass = "password123";

  // ---- WEB: register + bookmark an article ----
  const web = await (await b.newContext({ viewport:{width:1440,height:900} })).newPage();
  await web.goto(WEB + "/", { waitUntil: "networkidle" });
  await web.locator(".btn-primary.nav-login").click();
  await web.waitForSelector(".dialog");
  await web.locator(".dialog .link-btn").click();
  await web.locator(".dialog input").nth(0).fill("Шеред Юзер");
  await web.locator(".dialog input").nth(1).fill(email);
  await web.locator(".dialog input").nth(2).fill(pass);
  await web.locator(".dialog-submit").click();
  await web.waitForTimeout(1500);
  ok("WEB registered", (await web.locator(".user-name").count()) === 1);
  await web.waitForSelector(".card .headline-link");
  await web.locator(".card .headline-link").first().click();
  await web.waitForSelector(".panel-content");
  const title = (await web.locator(".panel-title").textContent()).trim();
  await web.locator(".panel-actions .action").nth(1).click(); // bookmark
  await web.waitForTimeout(900);
  const bmActive = await web.locator(".panel-actions .action.active").count();
  ok("WEB bookmarked", bmActive >= 1);
  await web.keyboard.press("Escape");
  await web.waitForTimeout(300);

  // ---- MOBILE: login same account, open bookmarks tab ----
  const mob = await (await b.newContext({ viewport:{width:390,height:844} })).newPage();
  await mob.goto(MOB + "/", { waitUntil: "networkidle" });
  await mob.getByText("В тренде").waitFor({ timeout: 15000 });
  // go to profile tab to log in (text tab "Профиль")
  await mob.getByText("Профиль", { exact: true }).last().click();
  await mob.waitForTimeout(800);
  await mob.getByText("Войти", { exact: true }).first().click();
  await mob.waitForTimeout(1000);
  await mob.getByText("Вход", { exact: true }).first().waitFor({ timeout: 8000 });
  const inputs = mob.locator("input:visible");
  await inputs.nth(0).fill(email);
  await inputs.nth(1).fill(pass);
  await mob.getByText(/^Войти$/).last().click();
  await mob.waitForTimeout(2000);
  const profTxt = (await mob.locator("body").innerText().catch(()=>"")) || "";
  ok("MOBILE logged in", profTxt.includes("Шеред Юзер") || profTxt.includes("Выйти"), profTxt.slice(0,120));

  await mob.getByText("Закладки", { exact: true }).last().click();
  await mob.waitForTimeout(1500);
  const bmTxt = (await mob.locator("body").innerText().catch(()=>"")) || "";
  ok("MOBILE sees web bookmark", bmTxt.includes(title.slice(0,25)), "looking for: " + title.slice(0,25));

  await mob.screenshot({ path: "../docs/screens/mobile-web-bookmarks.png" });
  await b.close();
  console.log(fails ? fails + " FAILED" : "SHARED ACCOUNT OK");
  process.exit(fails ? 1 : 0);
}
run().catch(e=>{console.error(e);process.exit(2);});