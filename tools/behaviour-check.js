// Behaviour snapshot for the exhibit, used to prove a refactor changed nothing the user can see.
//   node tools/behaviour-check.js <out.json> [baseline.json]
// Serves the repo root over HTTP, drives the page in headless Chrome and records what the DOM shows after:
// the intro, dismissing it, selecting South Africa (card values), switching tabs, toggling the Power and
// Data-cost layers, and resetView. With a baseline it diffs the two snapshots and exits 1 on any difference.
// Run with NODE_PATH pointing at a node_modules that contains puppeteer.
const puppeteer = require("puppeteer"), fs = require("fs"), path = require("path");
const { serve } = require("./serve");
const OUT = process.argv[2] || "behaviour.json", BASE = process.argv[3];

(async () => {
  const srv = await serve(process.env.ROOT || path.join(__dirname, ".."));   // ROOT=<dir> checks another copy of the site (e.g. the committed version)
  const browser = await puppeteer.launch({ headless: true, protocolTimeout: 300000, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
  page.on("requestfailed", r => errors.push("request failed: " + r.url()));
  const frames = (n = 3) => page.evaluate(n => new Promise(r => { const f = k => k ? requestAnimationFrame(() => f(k - 1)) : r(); f(n); }), n);
  const txt = sel => page.$$eval(sel, els => els.map(e => e.textContent.replace(/\s+/g, " ").trim()));
  const one = sel => page.$eval(sel, e => e.textContent.replace(/\s+/g, " ").trim()).catch(() => null);
  const cls = sel => page.$eval(sel, e => [...e.classList].sort().join(" ")).catch(() => null);
  const activeView = () => page.$eval(".view.active", e => e.id).catch(() => null);
  const activeTab = () => page.$eval(".tab.active", e => e.dataset.tab).catch(() => null);
  const snap = {};

  // 1) intro
  await page.goto(srv.url + "/index.html?intro=1", { waitUntil: "load", timeout: 90000 });
  // read the intro soon after load (it fades in after 0.2 s and dismisses itself after 9.4 s; the first software-rendered frames are slow)
  await new Promise(r => setTimeout(r, 500));
  snap.intro = {
    present: !!(await page.$("#intro")), bodyHasIntroClass: await page.$eval("body", b => b.classList.contains("intro")),
    visible: await page.$eval("#intro", e => getComputedStyle(e).display !== "none" && getComputedStyle(e).animationName === "introIn"),   // fade-in is time based, so check that it is scheduled rather than how far it has got
    h2: await one("#intro h2"), lead: await one("#intro .lead"), how: await one("#intro .how"), go: await one("#introGo"),
    buttons: await txt("#intro .try button"), canvasSize: await page.$eval("#scene", c => [c.width, c.height]),
  };
  await page.$eval("#introExplore", e => e.click()).catch(() => null);   // on a slow software-GL load the 9.4 s timer may already have dismissed it
  await new Promise(r => setTimeout(r, 700)); await frames(3);
  snap.afterIntro = { introRemoved: !(await page.$("#intro")), bodyHasIntroClass: await page.$eval("body", b => b.classList.contains("intro")) };

  await page.$eval("#exploreBtn", e => e.click()); await frames(2);   // the simple view is the default; everything below lives in the full view

  // 2) static panel contents
  snap.lists = {
    usageRows: (await txt("#usageList .row")).length, usageTop5: (await txt("#usageList .row")).slice(0, 5), usageSub: await one("#v-usage p.sub"),
    lookOptions: await page.$$eval("#look option", els => els.map(e => e.value)), credit: await one("#credit"),
  };
  await page.type("#search", "Lagos"); await frames(1);
  snap.search = { dcRows: await txt("#searchDC .row"), visibleCountries: await page.$$eval("#usageList .row", els => els.filter(e => e.style.display !== "none").map(e => e.dataset.iso)), bodySearching: await page.$eval("body", b => b.classList.contains("searching")) };
  await page.$eval("#search", e => { e.value = ""; e.dispatchEvent(new Event("input", { bubbles: true })); }); await frames(1);

  // 3) select ZA from the list
  await page.click('#usageList .row[data-iso="ZA"]'); await frames(3);
  const card = async () => ({
    activeView: await activeView(), h2: await one("#v-card h2"), cont: await one("#v-card .cont"),
    stats: await page.$$eval("#v-card .stat", els => els.map(e => [e.querySelector(".n").textContent.trim(), e.querySelector(".l").textContent.trim()])),
    bricks: await page.$$eval("#v-card .bricks .brick", els => els.map(e => e.getAttribute("style") + "|" + e.title)), blegend: await txt("#v-card .blegend span"),
    cities: await txt("#v-card .cities .row"), buys: await one("#v-card .buys"), routes: await txt("#v-card .routes li"),
    caps: await txt("#v-card .caps li"), bars: await txt("#v-card .bars li"), notes: await txt("#v-card .facts:not(.caps):not(.bars):not(.routes) li"),
    actions: await txt("#v-card .actions button"), selectedRows: await page.$$eval(".row.sel", els => els.map(e => e.dataset.iso)),
    panelClasses: await cls("#panel"), bodyClasses: await cls("body"),
  });
  snap.brief = { three: await txt("#v-card .three li"), actions: await txt("#v-card .actions button") };
  await page.click("#moreBtn"); await frames(3);
  snap.za = await card(); snap.za.three = await txt("#v-card .three li"); snap.za.arcs = (await page.$$("#arcLabels > *")).length;
  // pin, then unpin
  await page.click("#pinBtn"); await frames(1);
  snap.pin = { pinsShown: await page.$eval("#pins", e => e.classList.contains("show")), svgTexts: await txt("#pinsvg text"), pinBtn: await one("#pinBtn") };
  await page.click("#pinBtn"); await frames(1);
  snap.unpin = { pinsShown: await page.$eval("#pins", e => e.classList.contains("show")), pinBtn: await one("#pinBtn") };

  // 4) sorting the list
  await page.$eval("#closeCard", e => e.click()); await frames(1); snap.sorts = {};
  for (const s of ["access", "least", "usage"]){ await page.select("#sortBy", s); await frames(1); snap.sorts[s] = { head: await one("#usageHead"), top3: (await txt("#usageList .row")).slice(0, 3) }; }

  // 5) the "Colour by" menu
  const look = async () => ({ value: await page.$eval("#look", e => e.value), keyClasses: await cls("#powerKey"), key: await one("#powerKey"), url: await page.evaluate(() => location.search), centres: await page.evaluate(() => import("/js/scene.js").then(S => S.dcMesh.visible)) });
  snap.looks = {};
  for (const l of ["models", "centres", "power", "data"]){ await page.select("#look", l); await frames(1); snap.looks[l] = await look(); }
  await page.click('#powerKey [data-mode="dataShare"]'); await frames(1); snap.looks.dataShare = await look();
  await page.click("#keyToggle"); await frames(1); snap.looks.collapsed = await cls("#powerKey"); await page.click("#keyToggle"); await frames(1);
  await page.select("#look", "models"); await frames(1); await page.click('#powerKey li[data-prov="google"]'); await frames(1); snap.looks.filter = { head: await one("#usageHead"), bar: await one("#filterLabel") };
  await page.select("#look", "models"); await frames(1); snap.looks.none = await look(); snap.looks.none.head = await one("#usageHead");
  await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press("p"); await frames(1); snap.looks.keyP = (await look()).value; await page.keyboard.press("p"); await frames(1);

  // 6) voices and back
  await page.click('#modeSeg [data-view="voices"]'); await frames(2); snap.voices = { head: await one("#usageHead"), asks: await txt("#asks button"), body: await cls("body") };
  await page.click('#modeSeg [data-view="usage"]'); await frames(2); snap.voicesOff = { head: await one("#usageHead"), body: await cls("body") };

  // 7) resetView after a selection: card closes, list view returns, globe flies to its home heading (compass settles at -58°)
  await page.click('#usageList .row[data-iso="ZA"]'); await frames(3);
  const beforeReset = { view: await activeView(), compass: await page.$eval("#compass", e => e.style.transform) };
  await page.click("#navFit");
  let compass = "", i = 0;
  for (; i < 400; i++){ await frames(1); compass = await page.$eval("#compass", e => e.style.transform); if (compass === "rotate(-58deg)") break; }
  snap.reset = { beforeView: beforeReset.view, afterView: await activeView(), selectedRows: (await page.$$(".row.sel")).length, compass, pinBtnGone: !(await page.$("#pinBtn")) };

  // 8) sound toggle
  await page.click("#soundToggle"); snap.sound = { pressedAfterClick: await page.$eval("#soundToggle", e => e.getAttribute("aria-pressed")) }; await page.click("#soundToggle");

  // 9) ?nointro
  await page.goto(srv.url + "/index.html?nointro&explore=1", { waitUntil: "load", timeout: 90000 }); await frames(3); await new Promise(r => setTimeout(r, 600));
  snap.nointro = { introRemoved: !(await page.$("#intro")), bodyHasIntroClass: await page.$eval("body", b => b.classList.contains("intro")) };

  snap.errors = errors;
  await browser.close(); srv.close();
  fs.writeFileSync(OUT, JSON.stringify(snap, null, 1));
  const lines = [];
  lines.push(`intro renders: ${snap.intro.present && snap.intro.visible ? "ok" : "FAIL"} (“${snap.intro.h2}”, ${snap.intro.buttons.length} example buttons)`);
  lines.push(`ZA card: ${snap.za.h2 === "South Africa" && snap.za.activeView === "v-card" ? "ok" : "FAIL"} · ${snap.za.three.join(" / ")}`);
  lines.push(`sorts: ${Object.values(snap.sorts).map(s => s.head + " → " + s.top3[0]).join(", ")}`);
  lines.push(`looks: ${Object.entries(snap.looks).map(([k, v]) => k + ":" + (v.value || v.head || v)).join(", ")} · centres only when asked: ${snap.looks.centres.centres && !snap.looks.none.centres ? "ok" : "FAIL"}`);
  lines.push(`resetView: ${snap.reset.afterView === "v-usage" && snap.reset.compass === "rotate(-58deg)" ? "ok" : "FAIL"} (card closed, compass ${snap.reset.compass} after ${i} frames)`);
  lines.push(`?nointro: ${snap.nointro.introRemoved && !snap.nointro.bodyHasIntroClass ? "ok" : "FAIL"}`);
  lines.push(`page errors: ${errors.length}`);
  errors.forEach(e => lines.push("  " + e));
  console.log(lines.join("\n"));
  if (BASE){
    const base = JSON.parse(fs.readFileSync(BASE, "utf8"));
    const diffs = [];
    const walk = (a, b, p) => {
      if (typeof a !== "object" || a === null || typeof b !== "object" || b === null){ if (JSON.stringify(a) !== JSON.stringify(b)) diffs.push(`${p}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`); return; }
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[k], b[k], p + "." + k);
    };
    walk(base, snap, "");
    console.log(diffs.length ? `\n${diffs.length} difference(s) from ${BASE}:\n` + diffs.map(d => "  " + d).join("\n") : `\nidentical to ${BASE} (${JSON.stringify(snap).length} bytes of observed state compared)`);
    if (diffs.length) process.exit(1);
  }
  if (errors.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
