const { chromium } = require("@playwright/test");
const BASE = process.env.SITE || "http://127.0.0.1:3000";
let failures = 0;
function ok(name, cond, extra) { if (cond) console.log("PASS " + name); else { failures++; console.log("FAIL " + name + (extra ? " :: " + extra : "")); } }

async function run() {
  const browser = await chromium.launch();

  // ---- A: 1440 browse: feed, topic, search, article, Esc ----
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await page.waitForSelector(".band", { timeout: 8000 });
    ok("A feed bands render", (await page.locator(".band").count()) >= 3);
    ok("A lead present", (await page.locator(".lead-title").count()) >= 1);
    ok("A trending present", (await page.locator(".trending-item").count()) >= 1);

    await page.locator(".topic-seg", { hasText: "Спорт" }).click();
    await page.waitForTimeout(700);
    ok("A topic url", page.url().includes("topic=sport"), page.url());
    ok("A single-topic hides topic tags", (await page.locator(".band .topic-tag").count()) === 0);

    await page.locator(".logo").click();
    await page.waitForTimeout(400);
    await page.locator(".search-input").fill("заражение");
    await page.locator(".search-btn").click();
    await page.waitForTimeout(900);
    ok("A search url", page.url().includes("q="), page.url());
    const sCards = await page.locator(".card, .lead").count();
    ok("A search has results", sCards >= 1, "cards=" + sCards);

    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await page.waitForSelector(".card .headline-link", { timeout: 8000 });
    const btn = page.locator(".card .headline-link").first();
    const title = (await btn.textContent()) || "";
    await btn.click();
    await page.waitForSelector(".panel-content", { timeout: 8000 });
    ok("A article url", /article=\d+/.test(page.url()), page.url());
    ok("A panel title", (await page.locator(".panel-title").textContent()).trim().length > 5);
    const href = await page.locator(".read-source").getAttribute("href");
    ok("A read-source external link", !!href && href.startsWith("http"), href);
    ok("A panel has image or summary", (await page.locator(".panel-image, .panel-summary").count()) >= 1);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    ok("A Esc closes panel", !page.url().includes("article="), page.url());
    await ctx.close();
  }

  // ---- B: 390 register + like + bookmark + comment + shared bookmarks ----
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const email = "e2e_" + Date.now() + "@example.com";
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await page.waitForSelector(".card .headline-link", { timeout: 8000 });
    await page.locator(".card .headline-link").first().click();
    await page.waitForSelector(".panel-content", { timeout: 8000 });

    // comment while logged out -> opens auth, then applies after registration
    await page.locator(".comment-input").fill("Комментарий из теста");
    await page.locator(".comment-form button[type=submit]").click();
    await page.waitForSelector(".dialog", { timeout: 6000 });
    ok("B auth dialog opens on comment", (await page.locator(".dialog").count()) === 1);
    await page.locator(".dialog-switch .link-btn").click();
    await page.locator(".field input").nth(0).fill("Тест Юзер");
    await page.locator(".field input").nth(1).fill(email);
    await page.locator(".field input").nth(2).fill("password123");
    await page.locator(".dialog-submit").click();
    await page.waitForTimeout(1500);
    ok("B logged in (user name shown)", (await page.locator(".user-name").count()) === 1);
    await page.waitForTimeout(800);
    ok("B comment applied after login", (await page.locator(".comment-text").count()) >= 1);

    // like
    const likeBtn = page.locator(".panel-actions .action").nth(0);
    await likeBtn.click();
    await page.waitForTimeout(600);
    ok("B like active", (await page.locator(".panel-actions .action.active").count()) >= 1);
    // bookmark
    await page.locator(".panel-actions .action").nth(1).click();
    await page.waitForTimeout(600);

    // go to bookmarks view
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    await page.locator(".nav-link", { hasText: "Закладки" }).click();
    await page.waitForTimeout(900);
    ok("B bookmarks url", page.url().includes("view=bookmarks"), page.url());
    const bmCount = await page.locator(".card, .lead").count();
    ok("B bookmarked article listed", bmCount >= 1, "count=" + bmCount);
    await ctx.close();
  }

  // ---- C: pending like action when signed out ----
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const email = "e2e_b_" + Date.now() + "@example.com";
    await page.goto(BASE + "/?article=1", { waitUntil: "networkidle" });
    await page.waitForSelector(".panel-content", { timeout: 8000 });
    await page.locator(".panel-actions .action").nth(0).click();
    await page.waitForSelector(".dialog", { timeout: 6000 });
    await page.locator(".dialog-switch .link-btn").click();
    await page.locator(".field input").nth(0).fill("Лайк Юзер");
    await page.locator(".field input").nth(1).fill(email);
    await page.locator(".field input").nth(2).fill("password123");
    await page.locator(".dialog-submit").click();
    await page.waitForTimeout(1800);
    ok("C like applied after login", (await page.locator(".panel-actions .action.active").count()) >= 1);
    await ctx.close();
  }

  await browser.close();
  console.log(failures === 0 ? "ALL PASSED" : failures + " FAILED");
  process.exit(failures === 0 ? 0 : 1);
}
run().catch((e) => { console.error(e); process.exit(2); });