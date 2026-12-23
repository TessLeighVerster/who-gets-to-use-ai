/* The side panel (bottom sheet on phones): legend, tabs, search, the Usage / Spend / Access lists, the country,
   continent and data-centre cards, pins, and the live counters. select() and selectDC() live here because they
   render the card; the globe work they trigger (flyTo, arcs, focus) is imported from scene.js. */
import { $, clamp, lerp, fmtInt, fmtM, hexCss } from "./util.js";
import { PROVIDERS, PROVIDER_LABEL, PROVIDER_COLOR, OPERATORS, OPERATOR_LABEL, OPERATOR_COLOR } from "./colors.js";
import { DATA } from "./model.js";
import { state, view, COARSE, TAP } from "./state.js";
import { sfx } from "./sfx.js";
import { detectCountry } from "./geo.js";
import { shareCountry, shareDrop, toast } from "./shareCard.js";
import { writeUrlState } from "./urlState.js";
import { startDrop, oddsOf } from "./drop.js";
import { placeName } from "./cardTemplate.js";
import { track, trackCountry } from "./analytics.js";
import { MAX_BRICKS, DC_BRICK, CITY_BRICK, CITY_SLOTS, cityTowers, brickColors, cityObjects, showCities, setFocus, setTowerTint, clearArcs, showArcs, placeRing, placeRingAt, flyTo, fitDistFor, isNarrow, resize, markSelected, retarget, setDCFocus, setVoiceTowers, setLayer, syncCalm, landFigure, figure } from "./scene.js";
import { ASKS, askOf, askShare, VOICE_FULL, voicesHeadHTML, voicesCardHTML, voiceRowHTML } from "./voices.js";

if (COARSE){ const sub = $("#v-usage p.sub"); sub.textContent = sub.textContent.replace("Click", "Tap"); }


/* =====================================================================================
   SIDE PANEL UI
   ===================================================================================== */
/* the visitor's own country (time zone / language, see js/geo.js) and the top country by usage index, for the "Your country" strip */
const MY_ISO = detectCountry(new Set(DATA.countries.map(c => c.iso)));
const topCountry = () => DATA.countries.reduce((a, b) => (b.usageIndex > a.usageIndex ? b : a), DATA.countries[0]);
const estSpan = (c, field, html) => (c.provenance && c.provenance[field] && c.provenance[field].estimated) ? `<span class="est" title="Modelled estimate, not a sourced figure">${html}<sup>est.</sup></span>` : html;
/* legend */
const provHTML = () => PROVIDERS.map(p => `<li data-prov="${p}" title="Show the top countries for ${PROVIDER_LABEL[p]}"><i class="sw" style="background:${hexCss(PROVIDER_COLOR[p])}"></i>${PROVIDER_LABEL[p]}</li>`).join("");

/* phones: the sheet slides up under the finger when a tower is tapped, so a second quick tap would land on a tab or a row and send the user elsewhere; the sheet ignores taps for its first half second */
let sheetOpenedAt = -1e9;
function openSheet(){ const p = $("#panel"); if (isNarrow() && p.classList.contains("strip")) sheetOpenedAt = performance.now(); p.classList.remove("strip"); }
$("#panel").addEventListener("click", e => { if (isNarrow() && performance.now() - sheetOpenedAt < 600){ e.stopPropagation(); e.preventDefault(); } }, true);
/* tabs */
function syncSheet(){ const open = isNarrow() && (!state.calm || document.body.classList.contains("hascard")) && !$("#panel").classList.contains("strip"); document.body.classList.toggle("sheet-open", open); resize(); }
function showList(){
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === "v-usage"));
  $("#content").scrollTop = 0;
  if (isNarrow()) $("#panel").classList.remove("strip");
  syncSheet();
}
/* phones: drag the sheet by its header (grabber or tabs). It follows the finger; a flick, or letting go past halfway, opens or tucks it away. */
{ let sy = null, sx = 0, t0 = 0, startStrip = false, moved = false, pid = null; const head = $("#panel .head"), panel = $("#panel");
  const closedY = () => panel.offsetHeight - 60;
  head.addEventListener("pointerdown", e => { if (!isNarrow() || panel.classList.contains("kb")) return; sy = e.clientY; sx = e.clientX; t0 = performance.now(); startStrip = panel.classList.contains("strip"); moved = false; pid = e.pointerId; });
  head.addEventListener("pointermove", e => {
    if (sy === null || e.pointerId !== pid) return;
    const dy = e.clientY - sy;
    if (!moved){ if (Math.abs(dy) < 6 || Math.abs(dy) < Math.abs(e.clientX - sx)) return; moved = true; try { head.setPointerCapture(pid); } catch(_){} }
    const y = clamp((startStrip ? closedY() : 0) + dy, 0, closedY());
    panel.style.transition = "none"; panel.style.transform = `translateY(${y}px)`;
  });
  const end = e => {
    if (sy === null || e.pointerId !== pid) return;
    const dy = e.clientY - sy, dt = Math.max(1, performance.now() - t0); sy = null; pid = null;
    panel.style.transition = ""; panel.style.transform = "";
    if (!moved) return;
    const flick = Math.abs(dy)/dt > 0.45, far = Math.abs(dy) > 0.25*closedY();   // a flick, or a quarter of the travel, is enough to change state
    const strip = flick ? dy > 0 : far ? dy > 0 : startStrip;
    panel.classList.toggle("strip", strip); syncSheet();
    setTimeout(() => moved = false, 0);   // swallow only the click that belongs to this drag
  };
  head.addEventListener("pointerup", end); head.addEventListener("pointercancel", end);
  head.addEventListener("click", e => { if (moved){ e.stopPropagation(); e.preventDefault(); } }, true);   // a drag that ends over a tab is not a tab press
}
/* search */
const searchEl = $("#search"), searchDC = $("#searchDC"), searchEmpty = $("#searchEmpty");
function runSearch(){
  const q = searchEl.value.trim().toLowerCase();
  document.body.classList.toggle("searching", !!q);
  if (q && (state.selected || state.selectedDC)){ select(null, true); showList(); }
  let n = 0;
  $("#usageList").querySelectorAll(".row").forEach(li => {
    const c = DATA.countries.find(x => x.iso === li.dataset.iso);
    const hit = !q || c.name.toLowerCase().includes(q) || c.iso.toLowerCase() === q || c.continent.toLowerCase().includes(q);
    li.style.display = hit ? "" : "none"; if (hit) n++;
  });
  const dcs = q ? DATA.datacentres.filter(d => d.city.toLowerCase().includes(q) || d.name.toLowerCase().includes(q) || OPERATOR_LABEL[d.operator].toLowerCase().includes(q)).slice(0, 8) : [];
  searchDC.innerHTML = dcs.map(d => `<li class="row dcrow" data-dc="${d.name}"><span class="rk"><i class="sw dc" style="background:${hexCss(OPERATOR_COLOR[d.operator])};color:${hexCss(OPERATOR_COLOR[d.operator])}"></i></span><span class="nm">${d.city}<span class="sub2">${d.name} · ${OPERATOR_LABEL[d.operator]} data centre</span></span><span class="v"></span></li>`).join("");
  $("#searchDCHead").style.display = dcs.length ? "" : "none";
  searchEmpty.style.display = q && !n && !dcs.length ? "" : "none";
}
searchEl.addEventListener("input", runSearch);
searchEl.addEventListener("focus", () => { if (isNarrow()){ $("#panel").classList.remove("strip"); syncSheet(); } });
/* phones: while the keyboard is up, the sheet fills the visible part of the screen so search results are not hidden behind it */
if (window.visualViewport){
  const vv = window.visualViewport, panel = $("#panel");
  const fit = () => {
    const kb = window.innerHeight - vv.height - vv.offsetTop;
    const on = isNarrow() && kb > 120 && document.activeElement === searchEl;
    if (on){ panel.style.setProperty("--kbtop", (vv.offsetTop + 8) + "px"); panel.style.setProperty("--kbh", (vv.height - 16) + "px"); panel.classList.add("kb"); panel.classList.remove("strip"); }
    else panel.classList.remove("kb");
    syncSheet();
  };
  vv.addEventListener("resize", () => { resize(); fit(); }); vv.addEventListener("scroll", fit);
  searchEl.addEventListener("blur", () => setTimeout(fit, 60));
}
searchEl.addEventListener("keydown", e => {
  if (e.key === "Enter"){
    const first = $("#usageList").querySelector(".row:not([style*='none'])") || searchDC.querySelector(".row");
    if (!first) return;
    if (first.dataset.dc) selectDC(DATA.datacentres.find(d => d.name === first.dataset.dc));
    else { select(DATA.countries.find(c => c.iso === first.dataset.iso)); }
    searchEl.blur();
  } else if (e.key === "Escape"){ searchEl.value = ""; runSearch(); searchEl.blur(); }
  e.stopPropagation();
});
searchDC.addEventListener("click", e => { const li = e.target.closest(".row"); if (li) selectDC(DATA.datacentres.find(d => d.name === li.dataset.dc)); });
$("#collapse").addEventListener("click", () => {
  if (isNarrow()) $("#panel").classList.toggle("strip");
  else document.body.classList.toggle("pcol");
  $("#collapse").textContent = document.body.classList.contains("pcol") ? "‹" : "›";
  syncSheet(); resize();
});

/* usage tab */
const rowHTML = (c, i, val, max, cls) => `<li class="row ${cls||""}" data-iso="${c.iso}"><span class="rk">${i+1}</span><span class="nm">${c.name}<span class="bar"><i style="transform:scaleX(${(val/max).toFixed(3)})"></i></span></span><span class="v">${Math.round(val)}</span></li>`;
const TOP_N = 10;
function renderVoicesList(){
  const a = askOf(state.voices), has = DATA.countries.filter(c => c.voices).sort((x, y) => askShare(y, a.key) - askShare(x, a.key)), none = DATA.countries.filter(c => !c.voices);
  $("#usageHead").textContent = a.q; $("#usageSub").textContent = `Share of the Claude users interviewed in each country. ${TAP} a row to hear more.`; $("#filterBar").hidden = true;
  $("#voicesHead").innerHTML = voicesHeadHTML(a.key);
  $("#usageList").innerHTML = has.map((c, i) => rowHTML(c, i, askShare(c, a.key), VOICE_FULL).replace(/(<span class="v">\d+)/, "$1%")).join("") +
    none.map(c => `<li class="row low" data-iso="${c.iso}"><span class="rk">–</span><span class="nm">${c.name}</span><span class="v">no data</span></li>`).join("");
  runSearch();
}
/* Usage ↔ Voices. key: one of ASKS, or null for usage. The open country card, if any, is re-rendered in the new mode. */
const TITLE_PS = ["#title .full", "#title .calm-line"].map(q => $(q)), USAGE_TITLES = TITLE_PS.map(p => p.textContent);
function setVoices(key, quiet){
  key = askOf(key) ? key : null;
  if (key === state.voices) return;
  if (key) track("voices-" + key);
  if (state.providerFilter) setProviderFilter(null);
  if (key && state.selectedDC) select(null, true);
  if (key && state.look !== "none") setLook("none", true);
  state.voices = key; writeUrlState({ voices: key });
  document.body.classList.toggle("voices", !!key);
  document.querySelectorAll("#modeSeg button").forEach(b => { const on = (b.dataset.view === "voices") === !!key; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  TITLE_PS.forEach((p, i) => { p.textContent = key ? `Anthropic interviewed 490,074 Claude users. Taller towers mean more of them ${askOf(key).did}.` : USAGE_TITLES[i]; });
  drawAsks();
  if (!key && !state.calm && state.look === "none") setLook("models", true);
  setVoiceTowers(key);
  if (key) renderVoicesList(); else { $("#voicesHead").innerHTML = ""; renderUsageList(); }
  const sel = state.selected;
  if (sel) select(sel); else { retarget(900, true); }
  if (!quiet) sfx.toggle();
}
const drawAsks = () => { $("#asks").innerHTML = `<div class="ah"><h4>What people want from AI</h4><button id="asksClose" aria-label="Back to AI use">×</button></div><p>${(askOf(state.voices) || ASKS[0]).line}</p><div class="ag">${ASKS.map(a => `<button data-ask="${a.key}" aria-pressed="false"><i class="sw" style="background:${hexCss(a.color)}"></i>${a.label}</button>`).join("")}</div>`; document.querySelectorAll("#asks [data-ask]").forEach(b => { const on = b.dataset.ask === state.voices; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }); };
drawAsks();
$("#asks").addEventListener("click", e => { const b = e.target.closest("[data-ask]"); if (b){ setVoices(b.dataset.ask); const n = $(`#asks [data-ask="${b.dataset.ask}"]`); if (n) n.focus({ preventScroll: true }); } else if (e.target.closest("#asksClose")) setVoices(null); });
$("#voicesBtn").addEventListener("click", () => { track("voices-open"); setVoices("access"); });
$("#modeSeg").addEventListener("click", e => { const b = e.target.closest("[data-view]"); if (b) setVoices(b.dataset.view === "voices" ? (state.voices || "access") : null); });
function renderUsageList(){
  if (state.voices) return renderVoicesList();
  const p = state.providerFilter;
  if (!p){
    const f = state.sort === "usage" ? "usageIndex" : "access", dir = state.sort === "least" ? -1 : 1, sorted = [...DATA.countries].sort((a,b) => dir*(b[f]-a[f]));
    $("#usageList").innerHTML = sorted.map((c,i) => rowHTML(c,i,c[f],100, c[f]<10?"low":"")).join("");
    $("#usageHead").textContent = f === "access" ? "Access to AI" : "AI use per person";
    $("#usageSub").textContent = f === "access" ? "A score out of 100: 40% AI use, 20% data centres in the country, 20% people online, 20% how affordable a $20 plan is." : `Out of 100, where the top country is 100. ${TAP} a country to go there.`; $("#filterBar").hidden = true;
  } else {
    const sorted = [...DATA.countries].sort((a,b)=>(b.providerShare[p]||0)-(a.providerShare[p]||0));
    const max = Math.max(...sorted.map(c => (c.providerShare[p]||0)*100));
    $("#usageList").innerHTML = sorted.map((c,i) => rowHTML(c,i,(c.providerShare[p]||0)*100,max, i >= TOP_N ? "low" : "")).join("");
    $("#usageHead").textContent = `${PROVIDER_LABEL[p]} · share of usage`; $("#usageSub").textContent = `Countries ranked by the share of their AI usage that goes to ${PROVIDER_LABEL[p]} models (modelled estimate). The top ${TOP_N} stay up on the globe.`;
    $("#filterBar").hidden = false; $("#filterLabel").textContent = `Showing the top ${TOP_N} countries for ${PROVIDER_LABEL[p]}`;
  }
  runSearch();
}
function setProviderFilter(p){
  if (p && state.voices) setVoices(null, true);
  state.providerFilter = p || null;
  state.providerTop = p ? new Set([...DATA.countries].sort((a,b)=>(b.providerShare[p]||0)-(a.providerShare[p]||0)).slice(0, TOP_N)) : null;
  document.querySelectorAll("li[data-prov]").forEach(li => li.classList.toggle("on", li.dataset.prov === p));
  document.body.classList.toggle("filtering", !!p);
  if (p && (state.selected || state.selectedDC)) select(null, true);
  if (p) showList();
  renderUsageList(); retarget(700, true); sfx.toggle();
}
document.addEventListener("click", e => { const li = e.target.closest("li[data-prov]"); if (!li) return; setProviderFilter(state.providerFilter === li.dataset.prov ? null : li.dataset.prov); });
$("#filterClear").addEventListener("click", () => setProviderFilter(null));
/* page share: the native share sheet with the site link where there is one; otherwise copy the link */
$("#siteShare").addEventListener("click", async () => {
  track("share-site");
  const V = state.voices, iso = state.selected && !state.selected.isContinent ? state.selected.iso : null;
  const url = "https://whogetstobuildwithai.com/" + (V ? `?${iso ? `country=${iso}&` : ""}voices=${V}` : state.selected && !state.selected.isContinent ? "c/" + state.selected.iso + "/" : ""), title = "Who gets to build with AI?";
  const text = V ? "What Claude users around the world asked Anthropic for, as a brick globe." : state.selected && !state.selected.isContinent ? `Here's where ${state.selected.name} stands on AI access. See yours:` : "A brick globe of who gets to build with AI. Every tower is a country.";
  if (navigator.share){ try { await navigator.share({ title, text, url }); return; } catch (e){ if (e && e.name === "AbortError") return; } }
  try { await Promise.race([navigator.clipboard.writeText(url), new Promise((_, rej) => setTimeout(() => rej(new Error("clipboard timeout")), 1500))]); toast(`Link copied: ${url}`); }
  catch (_){ toast(url); }
});
$("#sortBy").addEventListener("change", e => { state.sort = e.target.value; track("sort-" + state.sort); renderUsageList(); });
document.querySelectorAll(".rows").forEach(ul => ul.addEventListener("click", e => {
  const li = e.target.closest(".row"); if (!li) return;
  const c = DATA.countries.find(x => x.iso === li.dataset.iso);
  select(c);
}));
/* country / continent card */
const cardEl = $("#v-card");
const barHTML = r => { const shares = PROVIDERS.filter(p => (r.providerShare[p]||0) >= 0.005), pc = p => Math.round(r.providerShare[p]*100);
  return `<div class="mix"><div class="mixh">Whose AI people use <span>modelled estimate</span></div><div class="bricks">${shares.map(p => `<div class="brick" style="flex:${(r.providerShare[p]*100).toFixed(1)};background:${hexCss(PROVIDER_COLOR[p])}" title="${PROVIDER_LABEL[p]} ${pc(p)}%"></div>`).join("")}</div><div class="blegend">${shares.map(p => `<span><i style="background:${hexCss(PROVIDER_COLOR[p])}"></i>${PROVIDER_LABEL[p]} ${pc(p)}%</span>`).join("")}</div></div>`; };
/* "More about…": the three facts again, then what $20 buys, the cities and what holds the country back. The arcs on the globe show its routes. */
function cardHTML(r){
  const hours = 173*r.subscriptionShareOfIncome/100, us = DATA.countries.find(x => x.iso === "US"), usHours = 173*us.subscriptionShareOfIncome/100, gb = 20/r.dataCostPerGB;
  const work = hours < 1 ? Math.round(hours*60)+" minutes" : hours < 16 ? hours.toFixed(1)+" hours" : Math.round(hours)+" hours";
  const cities = cityObjects(r), max = cities.length ? Math.max(r.usageIndex*4, cities[0].usageIndex) : 1;
  const buys = `<h3 class="sech">What $20 costs here</h3><div class="buys"><div class="big">${work}<small> of work, if pay matched GDP per person</small></div><div class="cmp"><span>${r.iso === "US" ? "" : `In the US it is ${Math.round(usHours*60)} minutes. `}$20 also buys ${Math.round(gb)} GB of mobile data here.</span></div></div>`;
  const cityHtml = cities.length > 1 ? `<h3 class="sech">AI use by city</h3><ul class="rows cities">${cities.map((ct,i) => `<li class="row" data-city="${i}"><span class="rk">${i+1}</span><span class="nm">${ct.name}<span class="bar"><i style="transform:scaleX(${Math.min(1, ct.usageIndex/max).toFixed(3)})"></i></span></span><span class="v">${Math.round(ct.usageIndex)}</span></li>`).join("")}</ul><p class="tiny">Modelled estimates. ${TAP} a city to fly there.</p>` : "";
  const back = `<h3 class="sech">What holds it back</h3><ul class="facts bars"><li>${Math.round(r.electricityAccess*100)}% of people have electricity at home</li>${r.barriers.map(f => `<li>${f}</li>`).join("")}</ul>`;
  const pinned = state.pinned.includes(r);
  return `${headHTML(r)}${barHTML(r)}${threeHTML(r)}${buys}${cityHtml}${back}<p class="tiny">Lines on the globe show where its prompts likely travel. Illustrative.</p>
    <div class="actions"><button class="btn primary" id="shareBtn">Share</button>${state.calm ? "" : `<button class="btn" id="pinBtn">${pinned?"Stop comparing":"Compare"}</button>`}<button class="btn" id="backBtn">Close</button></div>`;
}
/* the short card: whose AI people use, then three facts, each beside a country the visitor knows. Every country opens with it, and so does a drop. */
const homeOf = () => DATA.countries.find(c => c.iso === MY_ISO), besideOf = r => { const h = homeOf(), top = topCountry(); return h && h !== r ? h : top !== r ? top : DATA.countries.find(c => c.iso === "ZA"); };
function headHTML(r){
  const dropped = state.drop === r, home = homeOf();
  return `<div class="top"><div>${dropped ? `<div class="kicker">You’ve been dropped into</div>` : ""}<h2>${r.name}</h2><div class="cont">${dropped ? `About 1 in ${fmtInt(oddsOf(r))} people on this globe live here.${home === r ? " And so do you." : home ? ` Your real country is ${placeName(home)}.` : ""}` : home === r ? "Your country" : r.continent}</div></div><button class="x" id="closeCard" aria-label="Close">×</button></div>`;
}
function threeHTML(r, reveal){
  const o = besideOf(r), fact = (field, v, label) => `<li><b>${estSpan(r, field, v(r))}</b><span>${label}<small>${o.name}: ${estSpan(o, field, v(o))}</small></span></li>`;
  return `<ul class="three${reveal ? " reveal" : ""}">${fact("subscriptionShareOfIncome", c => c.subscriptionShareOfIncome + "%", "of monthly GDP per person for a $20 AI plan")}${fact("internetPenetration", c => Math.round(c.internetPenetration*100) + "%", "of people are online")}${fact("usageIndex", c => c.usageIndex < 10 ? c.usageIndex.toFixed(1) : String(Math.round(c.usageIndex)), "out of 100 for AI use per person")}${voiceRowHTML(r)}</ul>`;
}
function briefHTML(r, reveal){
  const dropped = state.drop === r;
  return `${headHTML(r)}${barHTML(r)}${threeHTML(r, reveal)}
    <div class="actions">${dropped ? `<button class="btn primary" id="shareDropBtn">Share my drop</button><button class="btn" id="againBtn">Drop again</button>` : `<button class="btn primary" id="shareBtn">Share</button><button class="btn" id="againBtn">Drop me in</button>`}<button class="btn" id="moreBtn" aria-label="More about ${placeName(r)}">More</button></div>`;
}
/* the "Colour by" menu: one choice at a time, each with its own key in #powerKey. state.layer stays the land skin (js/scene.js setLayer). */
const LOOKS = ["none", "models", "centres", "power", "data"];
function setLook(name, quiet){
  const share = name === "dataShare"; if (share) name = "data"; if (!LOOKS.includes(name)) name = "models";   // "none" is only for the simple view and Voices; the menu always has a choice
  if (name !== "models" && state.providerFilter) setProviderFilter(null);
  if (!quiet && name !== state.look && (name === "models" || name === "centres")) track("layer-" + name);
  if (state.selectedDC && name !== "centres") select(null, true);
  state.look = name; setLayer(share ? "dataShare" : name, quiet); $("#look").value = name;
  if (name === "models" || name === "centres"){
    const key = $("#powerKey"); writeUrlState({ layer: name }); key.classList.remove("collapsed"); key.classList.add("show");
    key.innerHTML = name === "models" ? `<b>Whose AI people use</b><ul class="lk">${provHTML()}</ul><em>Modelled estimate. ${TAP} a company to see its top countries.</em>` : `<b>Who runs the data centres</b><ul class="lk">${OPERATORS.map(o => `<li><i style="background:${hexCss(OPERATOR_COLOR[o])}"></i>${OPERATOR_LABEL[o]}</li>`).join("")}</ul><em>${TAP} a small brick to see who it serves.</em>`;
  }
  syncCalm(); if (state.selected && state.more) select(state.selected);
}
$("#look").addEventListener("change", e => setLook(e.target.value));
/* simple view ⇄ full data view */
function setExplore(on){
  if (on === !state.calm) return;
  if (on) track("explore-open");
  if (!on){ if (state.voices) setVoices(null, true); if (state.providerFilter) setProviderFilter(null); if (state.look !== "none") setLook("none", true); if (searchEl.value){ searchEl.value = ""; runSearch(); } document.body.classList.remove("pcol"); $("#collapse").textContent = "›"; }
  const keep = state.selected; if (state.selectedDC) select(null, true);
  state.calm = !on; state.more = false; document.body.classList.toggle("explore", on); writeUrlState({ explore: on ? "1" : null });
  $("#exploreBtn").textContent = on ? "Simple view" : "Explore the data";
  if (on && isNarrow()) $("#panel").classList.toggle("strip", !keep);
  if (on && !state.voices) setLook("models", true);
  syncCalm(); if (keep) select(keep); syncSheet();
}
$("#exploreBtn").addEventListener("click", () => setExplore(state.calm));
$("#findBtn").addEventListener("click", () => { setExplore(true); if (isNarrow()) openSheet(); syncSheet(); searchEl.focus(); });
const STILL = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const dropMe = (forced, first) => { if (!state.calm) setExplore(false); if (state.voices) setVoices(null, true); startDrop(select, STILL, forced, first); };
$("#dropBtn").addEventListener("click", () => dropMe());
const syncCard = () => { document.body.classList.toggle("hascard", !!(state.selected || state.selectedDC)); };
function select(ref, keepTab, switching){
  const prev = state.selected;
  if (state.more && (ref !== prev || state.selectedDC)){ state.more = false; syncCalm(); }
  if (state.drop && ref !== state.drop){ state.drop = null; figure.clear(); }
  const brief = !!ref && !ref.isContinent && !state.more && !state.voices, justDropped = !!ref && ref === state.drop && ref !== prev;
  if (prev && prev._tower && prev._tower !== state.hovered) setTowerTint(prev._tower, false);
  state.selected = ref || null; state.selectedDC = null; state.selectedCity = null;
  writeUrlState({ country: ref && !ref.isContinent ? ref.iso : null });
  if (ref && !ref.isContinent && ref !== prev && !state.touring) trackCountry(ref.iso, ref.name);
  if (!ref || ref.isContinent){ showCities(null); setFocus(null); }
  document.querySelectorAll(".row.sel").forEach(el => el.classList.remove("sel"));
  clearArcs();
  syncCard();
  if (!ref){
    placeRing(null); setDCFocus(null); retarget(700, false);
    if (prev || state.selectedDC) sfx.close();
    if (view.autoPan && !switching){ view.tPanX = view.tPanY = 0; view.autoPan = false; if (view.restoreDist){ view.tDist = view.restoreDist; view.restoreDist = 0; } }
    if (!keepTab){ document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === "v-usage")); }
    if (!switching) syncSheet();                                                  // phones, simple view: the card was the sheet, so bring the globe and buttons back
    return;
  }
  const t = ref._tower; placeRing(t); markSelected();
  if (!view.autoPan) view.restoreDist = view.tDist;   // remember the zoom we came from, restored when the card closes
  sfx.select();
  if (!ref.isContinent){ showCities(state.voices || brief ? null : ref); setFocus([t, ...cityTowers, ...state.pinned.map(p => p._tower)]); }
  if (!ref.isContinent && !state.voices && !brief) showArcs(ref.servedBy.map(d => ({from:t.pos, to:d._pos, color:OPERATOR_COLOR[d.operator], dc:d, label:`${d.city}<span class="op${ref.servedBy.some(o => o !== d && o.city === d.city) ? " keep" : ""}"> · ${OPERATOR_LABEL[d.operator]}</span>${d.iso === ref.iso ? " · in-country" : d.name === "us-east-1" ? " · frontier" : ""}`})), `Where ${ref.name}'s prompts likely travel`);
  setDCFocus(ref.isContinent ? null : state.voices || brief ? [] : ref.servedBy); retarget(700, false);
  const L = t.n * ref.growthCurve[state.year] * t.dims.h;                                  // this tower's height once settled
  const Lmax = Math.max(L, ...cityTowers.map(ct => ct.n * ct.dims.h * (ct.cityOf === ref ? ref.growthCurve[state.year] : 0)));
  flyTo(ref, Math.max(brief ? 1.42 : 0, fitDistFor(ref.isContinent ? L : Lmax)), justDropped && isNarrow() ? Math.min(L, 0.04) : L);   // a drop on a phone: aim at the foot, where the figure lands                                  // whole tower in frame, its midpoint dead centre
  if (justDropped) landFigure(ref);
  cardEl.innerHTML = brief ? briefHTML(ref, justDropped) : state.voices ? voicesCardHTML(ref, state.voices, state.calm) : cardHTML(ref);
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === "v-card"));
  document.querySelectorAll(`.row[data-iso="${ref.iso}"]`).forEach(el => el.classList.add("sel"));
  $("#content").scrollTop = 0;
  openSheet();
  syncSheet();
  $("#closeCard").onclick = () => select(null);
  const on = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  on("#backBtn", () => select(null)); on("#usageBtn", () => setVoices(null)); on("#againBtn", () => dropMe());
  on("#moreBtn", () => { track("card-more"); state.more = true; figure.clear(); syncCalm(); select(ref); });
  on("#shareDropBtn", async e => { const b = e.currentTarget, home = DATA.countries.find(c => c.iso === MY_ISO); track("share-drop"); b.disabled = true; try { await shareDrop(ref, home && home !== ref ? home : topCountry() !== ref ? topCountry() : DATA.countries.find(c => c.iso === "ZA")); } finally { b.disabled = false; } });
  const wireDC = () => { cardEl.querySelectorAll("[data-wish]").forEach(b => b.onclick = () => { track("voices-card"); setVoices(b.dataset.wish); }); cardEl.querySelectorAll("[data-dc]").forEach(b => b.onclick = () => selectDC(DATA.datacentres.find(d => d.name === b.dataset.dc)));
    cardEl.querySelectorAll("[data-city]").forEach(li => li.onclick = () => focusCity(ref, +li.dataset.city)); };
  wireDC();
  const wireShare = () => { const sb = $("#shareBtn"); if (sb) sb.onclick = async () => { track("share-country"); sb.disabled = true; try { await shareCountry(ref, state.voices); } finally { sb.disabled = false; } }; };
  wireShare();
  const pb = $("#pinBtn"); if (pb) pb.onclick = () => { togglePin(ref); cardEl.innerHTML = cardHTML(ref); $("#closeCard").onclick = () => select(null); $("#backBtn").onclick = () => select(null); $("#pinBtn").onclick = pb.onclick; wireDC(); wireShare(); };
}

/* fly to one city inside the selected country */
function focusCity(c, idx){
  const city = cityObjects(c)[idx]; if (!city) return;
  state.selectedCity = city;
  cardEl.querySelectorAll("[data-city]").forEach(li => li.classList.toggle("sel", +li.dataset.city === idx));
  const t = city._tower;
  const L = t ? t.n*t.dims.h*c.growthCurve[state.year] : 0;
  if (t) setFocus([t, c._tower, ...state.pinned.map(p => p._tower)]);
  if (t) placeRingAt(t.pos, t.quat, CITY_BRICK.w*1.8);
  flyTo(city, fitDistFor(L), L);
  sfx.pin();
}

/* data-centre card */
const EXTRA_COUNTRY = {BH:"Bahrain", QA:"Qatar", BE:"Belgium"};
const _dq = new THREE.Quaternion(), _dn = new THREE.Vector3(), _dup = new THREE.Vector3(0,1,0);
function selectDC(d){
  if (state.voices) setVoices(null, true);   // data-centre cards and routes belong to the usage view
  const hadSel = !!(state.selected || state.selectedDC);
  select(null, true, true); state.selectedDC = d; syncCard(); markSelected();
  if (state.look !== "centres"){ state.more = true; syncCalm(); }
  if (!hadSel) view.restoreDist = view.tDist;
  sfx.select();
  const c = DATA.countries.find(x => x.iso === d.iso), cname = c ? c.name : (EXTRA_COUNTRY[d.iso] || d.iso);
  showArcs(d.serves.slice(0,14).map(cc => ({from:d._pos, to:cc._tower.pos, color:OPERATOR_COLOR[d.operator], dc:d, label:cc.name})), `Countries ${d.name} likely serves`);
  setDCFocus([d]); retarget(700, false);
  _dn.copy(d._pos).normalize(); _dq.setFromUnitVectors(_dup, _dn); placeRingAt(d._pos, _dq, DC_BRICK.w*1.6);
  flyTo(d, Math.min(view.tDist, lerp(view.minDist, view.maxDist, 0.25)), 0);
  const col = hexCss(OPERATOR_COLOR[d.operator]);
  cardEl.innerHTML = `<div class="top"><div><div class="kicker" style="color:${col}"><i class="sw dc" style="background:${col};color:${col}"></i>${OPERATOR_LABEL[d.operator]} data centre</div><h2>${d.name}</h2><div class="cont">${d.city} · ${cname}</div></div><button class="x" id="closeCard" aria-label="Close">×</button></div>
    <ul class="facts"><li>${d.note}</li></ul>
    <div class="actions"><button class="btn" id="backBtn">Back to list</button></div>`;
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === "v-card"));
  $("#content").scrollTop = 0;
  openSheet();
  syncSheet();
  $("#closeCard").onclick = () => select(null); $("#backBtn").onclick = () => select(null);
  const tc = $("#toCountry"); if (tc) tc.onclick = () => select(c);
}

/* pins: up to two countries side by side at the same scale */
function togglePin(c){
  const i = state.pinned.indexOf(c);
  if (i >= 0) state.pinned.splice(i,1); else { state.pinned.push(c); if (state.pinned.length > 2) state.pinned.shift(); }
  sfx.pin();
  if (state.selected && !state.selected.isContinent) setFocus([state.selected._tower, ...cityTowers, ...state.pinned.map(p => p._tower)]);
  drawPins();
}
$("#clearPins").addEventListener("click", () => { state.pinned = []; drawPins(); if (state.selected) { cardEl.innerHTML = cardHTML(state.selected); select(state.selected, true); } });
function drawPins(){
  const box = $("#pins"); box.classList.toggle("show", state.pinned.length > 0);
  if (!state.pinned.length) return;
  const svg = $("#pinsvg"), W = 380, H = 170, baseY = 132, maxH = 112, bw = 44;
  const g = state.pinned.map(c => c.growthCurve[state.year]);
  const counts = state.pinned.map(c => Math.max(c.usageIndex>0?1:0, Math.round(c.usageIndex/100*MAX_BRICKS*1)));
  const bh = Math.floor(maxH/MAX_BRICKS), gap = 1;
  let out = `<line x1="20" x2="${W-20}" y1="${baseY+0.5}" y2="${baseY+0.5}" stroke="rgba(255,255,255,.18)"/>`;
  state.pinned.forEach((c,i) => {
    const cx = state.pinned.length === 2 ? (i===0 ? W*0.3 : W*0.7) : W/2;
    const cols = brickColors(c, counts[i]); const shown = Math.round(counts[i]*g[i]);
    cols.slice(0, shown).forEach((hex,k) => {
      const y = baseY - (k+1)*bh + gap;
      out += `<rect x="${cx-bw/2}" y="${y}" width="${bw}" height="${bh-gap}" rx="2" fill="${hexCss(hex)}"/>`;
      out += `<rect x="${cx-bw/2+8}" y="${y-2}" width="8" height="2.5" rx="1" fill="${hexCss(hex)}" opacity=".9"/><rect x="${cx+bw/2-16}" y="${y-2}" width="8" height="2.5" rx="1" fill="${hexCss(hex)}" opacity=".9"/>`;
    });
    if (shown === 0) out += `<rect x="${cx-bw/2}" y="${baseY-2}" width="${bw}" height="2" fill="rgba(255,255,255,.25)"/>`;
    out += `<text x="${cx}" y="${baseY+20}" text-anchor="middle">${c.name}</text><text class="m" x="${cx}" y="${baseY+36}" text-anchor="middle">index ${Math.round(c.usageIndex*g[i])} · ${fmtM(c.activeUsers*g[i])} users</text>`;
  });
  if (state.pinned.length === 2){
    const a = state.pinned[0].usageIndex*g[0], b = state.pinned[1].usageIndex*g[1], lo = Math.min(a,b), hi = Math.max(a,b);
    out += `<text class="m" x="${W/2}" y="24" text-anchor="middle" style="font-size:13px;fill:var(--accent)">${lo>0 ? (hi/lo).toFixed(hi/lo>=10?0:1)+"× gap" : "no usage to compare"} · ${YEARS[state.year]}</text>`;
  }
  svg.innerHTML = out;
}

renderUsageList();
export { openSheet, syncSheet, showList, searchEl, runSearch, cardHTML, select, focusCity, selectDC, togglePin, drawPins, setProviderFilter, setVoices, setExplore, setLook, dropMe };
