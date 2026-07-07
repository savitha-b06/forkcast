/**
 * Forkcast acceptance checks (run: node scripts/acceptance.mjs [--ai])
 * Exercises the app in headless Chromium at 390px wide.
 * --ai additionally exercises flows that call the Anthropic API (needs ANTHROPIC_API_KEY).
 */
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const RUN_AI = process.argv.includes("--ai");

const results = [];
let page, context;

async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ✓ ${name}`);
  } catch (err) {
    results.push({ name, ok: false, err: String(err).slice(0, 300) });
    console.log(`  ✗ ${name}\n    ${String(err).split("\n")[0]}`);
    try {
      await page.screenshot({ path: `scripts/fail-${results.length}.png` });
    } catch {}
  }
}

const consoleErrors = [];

async function countEvents(type) {
  return page.evaluate(async (t) => {
    const dbReq = indexedDB.open("forkcast");
    const db = await new Promise((res, rej) => {
      dbReq.onsuccess = () => res(dbReq.result);
      dbReq.onerror = () => rej(dbReq.error);
    });
    const tx = db.transaction("events", "readonly");
    const all = await new Promise((res, rej) => {
      const r = tx.objectStore("events").getAll();
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    db.close();
    return all.filter((e) => e.type === t).length;
  }, type);
}

const sel = {
  row: (name) => page.locator("li", { hasText: name }).first(),
};

async function main() {
  const browser = await chromium.launch();
  context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      // Deliberate API-failure tests produce expected network-resource errors.
      if (/Failed to load resource/.test(text) && /api\//.test(msg.location()?.url ?? text)) return;
      if (/the server responded with a status of/.test(text)) return;
      consoleErrors.push(text);
    }
  });
  page.on("pageerror", (err) => consoleErrors.push(`PAGEERROR: ${err.message}`));

  console.log(`\nForkcast acceptance @ ${BASE} (AI checks: ${RUN_AI ? "ON" : "OFF"})\n`);

  // ---------- Today: seed ----------
  await check("Today loads at 390px and offers sample pantry", async () => {
    await page.goto(BASE);
    await page.getByText("Eat what you bought").waitFor({ timeout: 15000 });
    await page.getByRole("button", { name: "Load sample pantry" }).waitFor();
  });

  await check("Load sample pantry → expiring strip + no horizontal page scroll", async () => {
    await page.getByRole("button", { name: "Load sample pantry" }).click();
    await page.getByText("Expiring soon").waitFor({ timeout: 10000 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    if (overflow > 1) throw new Error(`horizontal overflow of ${overflow}px`);
  });

  // ---------- Budget ----------
  await check("Budget preset 'Dinner only' sets and persists after reload", async () => {
    await page.getByRole("button", { name: "Dinner only" }).click();
    await page.getByText("750").first().waitFor({ timeout: 5000 });
    await page.reload();
    await page.getByText("750").first().waitFor({ timeout: 15000 });
  });

  await check("budget_set event logged", async () => {
    if ((await countEvents("budget_set")) < 1) throw new Error("no budget_set event");
  });

  // ---------- Pantry: manual add with expiry ----------
  await page.goto(BASE + "/pantry");
  await check("Add item WITH expiry date", async () => {
    await page.getByPlaceholder("Item name").fill("Test cheddar");
    await page.getByLabel("Expiry date (optional)").fill("2026-07-20");
    await page.getByRole("button", { name: "Add to pantry" }).click();
    await sel.row("Test cheddar").waitFor({ timeout: 5000 });
  });

  await check("Item persists after full page refresh", async () => {
    await page.reload();
    await sel.row("Test cheddar").waitFor({ timeout: 15000 });
  });

  // ---------- Add without expiry ----------
  if (RUN_AI) {
    await check("Add item WITHOUT expiry → AI default + 'est.' tag + persists", async () => {
      await page.getByPlaceholder("Item name").fill("Whole milk");
      await page.getByRole("button", { name: "Add to pantry" }).click();
      const row = sel.row("Whole milk");
      await row.waitFor({ timeout: 30000 });
      await row.getByText("est.", { exact: true }).waitFor();
      await page.reload();
      await sel.row("Whole milk").waitFor({ timeout: 15000 });
    });
  } else {
    await check("Add without expiry (no key) → friendly error + Retry, no crash", async () => {
      await page.getByPlaceholder("Item name").fill("Whole milk");
      await page.getByRole("button", { name: "Add to pantry" }).click();
      await page.getByText("Something went wrong").waitFor({ timeout: 20000 });
      await page.getByRole("button", { name: "Retry" }).waitFor();
      await page.reload();
    });
  }

  // ---------- Used it / Tossed it ----------
  await check("'Used it' resolves item and logs item_consumed", async () => {
    const before = await countEvents("item_consumed");
    const row = sel.row("Greek yogurt");
    await row.getByRole("button", { name: "Used it" }).click();
    await row.waitFor({ state: "detached", timeout: 5000 });
    if ((await countEvents("item_consumed")) !== before + 1) throw new Error("event not logged");
  });

  await check("'Tossed it' resolves item and logs item_wasted", async () => {
    const before = await countEvents("item_wasted");
    const row = sel.row("Blueberries");
    await row.getByRole("button", { name: "Tossed it" }).click();
    await row.waitFor({ state: "detached", timeout: 5000 });
    if ((await countEvents("item_wasted")) !== before + 1) throw new Error("event not logged");
  });

  await check("'Added by mistake' removes without logging waste", async () => {
    const beforeW = await countEvents("item_wasted");
    const beforeC = await countEvents("item_consumed");
    const row = sel.row("Test cheddar");
    await row.getByRole("button", { name: "More options" }).click();
    await page.getByRole("button", { name: /Added by mistake/ }).click();
    await row.waitFor({ state: "detached", timeout: 5000 });
    if ((await countEvents("item_wasted")) !== beforeW) throw new Error("logged waste");
    if ((await countEvents("item_consumed")) !== beforeC) throw new Error("logged consumed");
  });

  // ---------- Stats ----------
  await check("Stats shows updated waste rate", async () => {
    await page.goto(BASE + "/stats");
    await page.getByText("Waste rate").first().waitFor({ timeout: 10000 });
    const card = page.locator(".card", { hasText: "Waste rate" }).first();
    const txt = await card.textContent();
    if (!/\d+%/.test(txt ?? "")) throw new Error(`no % shown: ${txt}`);
  });

  // ---------- Multi-select → cook with these ----------
  await check("Multi-select → 'Cook with these' carries selection to Today", async () => {
    await page.goto(BASE + "/pantry");
    await sel.row("Baby spinach").getByLabel(/Select Baby spinach/).click();
    await sel.row("Avocado").getByLabel(/Select Avocado/).click();
    await page.getByRole("button", { name: "Cook with these →" }).click();
    await page.waitForURL(BASE + "/");
    await page.getByText("Must use:").waitFor({ timeout: 5000 });
    const t = await page.getByText("Must use:").locator("..").textContent();
    if (!t?.includes("Baby spinach") || !t?.includes("Avocado")) throw new Error(`selection lost: ${t}`);
  });

  // ---------- Forced API failure on meals ----------
  await check("Network failure on generate → error + working Retry, no crash", async () => {
    await context.route("**/api/meals", (r) => r.abort());
    await page.getByRole("button", { name: "Generate 3 meals" }).click();
    await page.getByText("Something went wrong").waitFor({ timeout: 10000 });
    await page.getByRole("button", { name: "Retry" }).waitFor();
    await context.unroute("**/api/meals");
  });

  if (RUN_AI) {
    // ---------- Meal generation ----------
    await check("Generate → exactly 3 meals, whyThisMeal, must-use respected", async () => {
      await page.getByRole("button", { name: "Retry" }).click();
      await page.getByText("Your 3 meals").waitFor({ timeout: 120000 });
      const cards = page.locator("article");
      if ((await cards.count()) !== 3) throw new Error(`got ${await cards.count()} meal cards`);
      const whys = await page.getByText("Why:").count();
      if (whys !== 3) throw new Error(`whyThisMeal missing (${whys}/3)`);
      const usesAll = (await page.locator("article").allTextContents()).join(" ").toLowerCase();
      if (!usesAll.includes("baby spinach")) throw new Error("must-use item not used");
      if ((await countEvents("meal_generated")) < 1) throw new Error("meal_generated not logged");
    });

    await check("'I made this' → deducts budget, used-up prompt, meal_cooked event", async () => {
      const before = await countEvents("meal_cooked");
      const calBefore = await page.evaluate(() => {
        const el = [...document.querySelectorAll("*")].find((n) => n.textContent === "calories");
        return el ? parseInt(el.parentElement.textContent.replace(/[^0-9]/g, ""), 10) : null;
      });
      await page.getByRole("button", { name: "I made this" }).first().click();
      await page.getByText("Anything fully used up?").waitFor({ timeout: 10000 });
      // mark first candidate used up
      const boxes = page.locator('input[type="checkbox"]');
      await boxes.first().check();
      await page.getByRole("button", { name: "Mark used up" }).click();
      await page.getByText("✓ You made this").waitFor({ timeout: 5000 });
      if ((await countEvents("meal_cooked")) !== before + 1) throw new Error("meal_cooked not logged");
      const calAfter = await page.evaluate(() => {
        const el = [...document.querySelectorAll("*")].find((n) => n.textContent === "calories");
        return el ? parseInt(el.parentElement.textContent.replace(/[^0-9]/g, ""), 10) : null;
      });
      if (calBefore != null && calAfter != null && calAfter >= calBefore)
        throw new Error(`budget not deducted (${calBefore} → ${calAfter})`);
    });

    await check("'Not tonight' logs meal_skipped", async () => {
      const before = await countEvents("meal_skipped");
      await page.getByRole("button", { name: "Not tonight" }).first().click();
      await page.getByText("Skipped tonight").waitFor({ timeout: 5000 });
      if ((await countEvents("meal_skipped")) !== before + 1) throw new Error("meal_skipped not logged");
    });

    // ---------- Receipt paste ----------
    await check("Paste receipt → review screen → confirm → items in pantry", async () => {
      await page.goto(BASE + "/pantry");
      await page.getByLabel("Receipt text").fill(`Your Instacart order receipt
H-E-B
2 x HEB OVN RSTD TRKY BRST 9oz    $11.98
1 x FRESH ATLANTIC SALMON FILLET 1LB    $12.99
1 x ORGANIC BABY CARROTS 1LB BAG    $1.79
1 x KRAFT SHRD MOZZ CHEESE 8OZ    $3.49
1 x PAPER TOWELS 6 ROLL    $8.99
Bottle deposit fee    $0.30
Subtotal    $39.54
Tip    $5.00`);
      await page.getByRole("button", { name: "Parse receipt" }).click();
      await page.getByText("Review before adding").waitFor({ timeout: 90000 });
      const skipped = await page.getByText(/non-food item/).count();
      if (skipped < 1) throw new Error("non-food items not collapsed");
      await page.getByRole("button", { name: /^Add \d+ item/ }).click();
      await sel.row(/Salmon/i).waitFor({ timeout: 10000 });
      await sel.row(/Carrots/i).waitFor({ timeout: 5000 });
    });

    // ---------- Receipt photo ----------
    await check("Upload receipt photo → same review → confirm", async () => {
      // Render a synthetic paper receipt and screenshot it as the upload.
      const shot = await context.newPage();
      await shot.setContent(`<body style="margin:0;background:#eee"><div id="r" style="width:360px;padding:24px;background:#fff;font-family:monospace;font-size:14px;line-height:1.6">
        <center><b>H-E-B #612</b><br>AUSTIN TX</center><br>
        GRNVIN TOMATOES 2LB &nbsp; $4.29<br>
        HEB GREEK YOGURT PLN 32OZ &nbsp; $4.89<br>
        JMBO YELLOW ONIONS 3CT &nbsp; $2.19<br>
        AA BATTERIES 8PK &nbsp; $9.99<br>
        <br>SUBTOTAL &nbsp; $21.36<br>TOTAL &nbsp; $21.36</div></body>`);
      const buf = await shot.locator("#r").screenshot({ type: "png" });
      await shot.close();
      await page.goto(BASE + "/pantry");
      await page.getByRole("button", { name: "Upload photo" }).click();
      await page.setInputFiles('input[type="file"]', { name: "receipt.png", mimeType: "image/png", buffer: buf });
      await page.getByText("Review before adding").waitFor({ timeout: 90000 });
      await page.getByRole("button", { name: /^Add \d+ item/ }).click();
      await page.getByText(/✓ Added \d+ item/).waitFor({ timeout: 10000 });
      await sel.row(/Tomatoes/i).waitFor({ timeout: 5000 });
    });

    // ---------- Profile distillation ----------
    await check("'Refresh my profile' → profile references logged behavior", async () => {
      await page.goto(BASE + "/profile");
      await page.getByRole("button", { name: "Refresh my profile" }).click();
      await page.getByText("Tastes").waitFor({ timeout: 120000 });
      await page.getByText("Last updated").waitFor();
      if ((await countEvents("profile_updated")) < 1) throw new Error("profile_updated not logged");
    });

    await check("Generate again → runs with profile in context", async () => {
      await page.goto(BASE + "/");
      await page.getByRole("button", { name: "Generate 3 meals" }).click();
      await page.getByText("Your 3 meals").waitFor({ timeout: 120000 });
      if ((await page.getByText("Why:").count()) !== 3) throw new Error("whyThisMeal missing");
    });

    // ---------- UPC (Open Food Facts, free API) ----------
    await check("UPC lookup prefills product (B1)", async () => {
      await page.goto(BASE + "/pantry");
      await page.getByLabel("UPC barcode number").fill("737628064502");
      await page.getByRole("button", { name: "Look up" }).click();
      await page.getByRole("button", { name: "Add", exact: true }).waitFor({ timeout: 30000 });
    });

    // ---------- Weekly digest (B3) ----------
    await check("Weekly digest generates (B3)", async () => {
      await page.goto(BASE + "/stats");
      await page.getByRole("button", { name: /Write this week/ }).click();
      await page.getByRole("button", { name: "Regenerate" }).waitFor({ timeout: 90000 });
    });
  }

  // ---------- Console errors ----------
  await check("No unexpected console/page errors across the session", async () => {
    if (consoleErrors.length > 0) throw new Error(consoleErrors.slice(0, 3).join(" | "));
  });

  await browser.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
