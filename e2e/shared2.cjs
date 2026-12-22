const { chromium } = require("@playwright/test");
const API = "http://127.0.0.1:8080/api/v1";
const MOB = "http://127.0.0.1:3200";
let fails = 0;
function ok(n,c,x){ if(c) console.log("PASS "+n); else { fails++; console.log("FAIL "+n+(x?" :: "+x:"")); } }
async function j(url, opts){ const r = await fetch(url, opts); const t = await r.text(); return { status: r.status, body: t?JSON.parse(t):null }; }

async function run(){
  const email = "rt_" + Date.now() + "@example.com";
  const reg = await j(API + "/auth/register", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ name:"РТ Юзер", email, password:"password123" }) });
  ok("RT register", reg.status === 201, reg.status);
  const token = reg.body.token;
  const auth = { "Authorization": "Bearer " + token };
  const feed = await j(API + "/articles");
  const art = feed.body.items[0];
  const bm1 = await j(API + "/articles/" + art.id + "/bookmark", { method:"PUT", headers: auth });
  ok("RT bookmarked via API (web action)", bm1.body.bookmarked === true);
  const list1 = await j(API + "/me/bookmarks", { headers: auth });
  ok("RT appears in bookmarks", list1.body.items.some(a => a.id === art.id), "count=" + list1.body.items.length);

  // Open mobile app with this session seeded in localStorage
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport:{width:390,height:844} });
  await ctx.addInitScript(([t]) => { window.localStorage.setItem("polosa_token", t); window.localStorage.setItem("polosa_api_url", "http://127.0.0.1:8080"); }, [token]);
  const p = await ctx.newPage();
  await p.goto(MOB + "/", { waitUntil: "networkidle" });
  await p.getByText("В тренде").waitFor({ timeout: 15000 });
  await p.getByText("Закладки", { exact: true }).last().click();
  await p.waitForTimeout(1500);
  const bmTxt = (await p.locator("body").innerText()) || "";
  ok("RT app shows the bookmarked article", bmTxt.includes(art.title.slice(0,20)), bmTxt.slice(0,100));

  // open the article directly and remove the bookmark from within the app
  await p.goto(MOB + "/article/" + art.id, { waitUntil: "networkidle" });
  await p.getByText(/Читать на/).first().waitFor({ timeout: 10000 });
  await p.waitForTimeout(500);
  await p.getByText("В закладках", { exact:true }).first().click();
  await p.waitForTimeout(1500);

  // verify backend no longer lists it
  const list2 = await j(API + "/me/bookmarks", { headers: auth });
  ok("RT removed in app => gone on web/backbone", !list2.body.items.some(a => a.id === art.id), "count=" + list2.body.items.length);

  await b.close();
  console.log(fails ? fails + " FAILED" : "SHARED REMOVAL OK");
  process.exit(fails ? 1 : 0);
}
run().catch(e=>{console.error(e);process.exit(2);});