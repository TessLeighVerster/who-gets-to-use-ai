/* "How it works": a five-step walk through the simple view. It drives the real page (select, close) and points at real elements, so it cannot
   drift from what is on screen. Started from #tourBtn or ?tour. Escape, Skip or the last button ends it. Country opens during the tour are not
   counted (state.touring). */
import { $ } from "./util.js";
import { deg } from "./util.js";
import { state, view } from "./state.js";
import { DATA } from "./model.js";
import { intro } from "./intro.js";
import { track } from "./analytics.js";
import { placeName } from "./cardTemplate.js";
import { isNarrow } from "./scene.js";
import { select, setExplore, dropMe } from "./panel.js";

const by = iso => DATA.countries.find(c => c.iso === iso), num = v => v < 10 ? v.toFixed(1) : String(Math.round(v));
const ranked = [...DATA.countries].sort((a, b) => b.usageIndex - a.usageIndex), top = ranked[0];
const home = by(intro.countryIso) || by("ZA"), other = home === top ? by("ZA") : home;
const cap = s => s[0].toUpperCase() + s.slice(1);
const STEPS = [
  { title: "Every tower is a country", text: "The taller the tower, the more AI each person there uses. Drag the globe to look around and tap any tower to open it.", open: null },
  { title: `${cap(placeName(top))} is the tallest`, text: `It uses the most AI per person, so it scores 100. Every other country is measured against it. ${cap(placeName(other))} scores ${num(other.usageIndex)}.`, open: top, tower: true },
  { title: "Three facts each", text: `This is ${placeName(home)}. What a $20 AI plan costs, who is online, and how much AI people use. “est.” marks our own estimates.`, open: home, target: "#v-card .three" },
  { title: "Be someone else", text: "Drop me in makes you a random person alive today. Big countries come up more often, just like in real life. Share where you land.", open: null, target: "#dropBtn" },
  { title: "What people want", text: "Anthropic asked 490,074 Claude users what it should do next. See which countries asked for better access, and which asked for safer AI.", open: null, target: "#voicesBtn" }
];
let el = null, at = 0, back = null;
function build(){
  el = document.createElement("div"); el.id = "tour";
  el.innerHTML = `<div class="spot"></div><div class="tcard" role="dialog" aria-modal="true" aria-labelledby="tourT" aria-describedby="tourP" tabindex="-1"><div class="tn"></div><h2 id="tourT"></h2><p id="tourP"></p><div class="tb"><button class="btn primary" data-go="next"></button><button class="btn" data-go="back">Back</button><button class="tskip" data-go="end">Skip</button></div></div>`;
  document.body.append(el);
  el.addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (!b) return; if (b.dataset.go === "next") next(); else if (b.dataset.go === "back") show(at - 1); else end(); });
}
function next(){ if (at < STEPS.length - 1) show(at + 1); else { end(true); dropMe(); } }
function show(i){
  at = Math.max(0, i); const s = STEPS[at], last = at === STEPS.length - 1;
  document.body.classList.toggle("tour-tower", !!s.tower);
  if (state.selected !== s.open || state.selectedDC) select(s.open);
  if (!s.open){ view.tPitch = 6*deg; view.tYaw += Math.atan2(Math.sin(-20*deg - view.tYaw), Math.cos(-20*deg - view.tYaw)); view.flying = true; view.lastInteract = performance.now(); }   // back to the opening view
  el.querySelector(".tn").textContent = `${at + 1} of ${STEPS.length}`; $("#tourT").textContent = s.title; $("#tourP").textContent = s.text;
  el.querySelector('[data-go="next"]').textContent = last ? "Drop me in" : "Next"; el.querySelector('[data-go="back"]').hidden = at === 0; el.querySelector(".tskip").textContent = last ? "Done" : "Skip";
  el.querySelector(".tcard").focus({ preventScroll: true });
}
/* follows the target every frame, because cards and the page can still be moving */
function follow(){
  if (!el) return; requestAnimationFrame(follow);
  const s = STEPS[at], t = s.target && $(s.target), r = t && t.getBoundingClientRect(), spot = el.querySelector(".spot"), c = el.querySelector(".tcard"), W = innerWidth, H = innerHeight, g = 14, m = 16, w = c.offsetWidth, h = c.offsetHeight;
  const has = !!r && r.width > 0; el.classList.toggle("has", has);
  let x, y;
  if (has){
    Object.assign(spot.style, { left: r.left - 8 + "px", top: r.top - 8 + "px", width: r.width + 16 + "px", height: r.height + 16 + "px" });
    if (r.left - w - g - 8 > m && r.top > 60 && r.width > 200){ x = r.left - w - g - 8; y = r.top; }                // beside a card
    else if (r.bottom + h + g + 8 < H - m){ x = r.left; y = r.bottom + g + 8; } else { x = r.left; y = r.top - h - g - 8; }
  } else { x = isNarrow() ? m : 36; y = H - h - (isNarrow() ? m : 48); }
  c.style.transform = `translate(${Math.round(Math.max(m, Math.min(W - w - m, x)))}px,${Math.round(Math.max(m, Math.min(H - h - m, y)))}px)`;
}
function key(e){
  if (e.key === "Escape") end(); else if (e.key === "ArrowRight") next(); else if (e.key === "ArrowLeft") show(at - 1);
  else if (e.key === "Tab"){ const f = [...el.querySelectorAll("button:not([hidden])")], i = f.indexOf(document.activeElement), n = f[(i + (e.shiftKey ? (i < 0 ? 0 : -1) : 1) + f.length) % f.length]; e.preventDefault(); n.focus(); }
  else if (e.key === "Enter" || e.key === " ") { e.stopPropagation(); return; } else if (e.metaKey || e.ctrlKey || e.altKey) return;
  e.stopPropagation(); if (e.key.startsWith("Arrow")) e.preventDefault();
}
export function startTour(){
  if (el || document.body.classList.contains("dropping")) return;
  track("tour-start"); back = document.activeElement; if (!state.calm) setExplore(false);
  state.touring = true; document.body.classList.add("touring"); build(); show(0); follow(); addEventListener("keydown", key, true);
}
function end(done){
  if (!el) return; track(done || at === STEPS.length - 1 ? "tour-done" : "tour-skip");
  el.remove(); el = null; removeEventListener("keydown", key, true); if (state.selected) select(null); state.touring = false; document.body.classList.remove("touring", "tour-tower");
  if (back && back.focus && back.isConnected) back.focus({ preventScroll: true });
}
$("#tourBtn").addEventListener("click", startTour);
