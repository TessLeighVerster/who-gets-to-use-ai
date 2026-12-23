/* Voices: what the Claude users interviewed for Anthropic's "Your thoughts on AI" asked for (data/voices.js, generated).
   Pure data helpers plus the HTML for the list head and the country card; js/scene.js turns shares into towers and
   js/panel.js switches the mode on and off. Tower height = share of everyone interviewed there who gave the answer.
   Wording rule: these are self-selected Claude users, so say "people interviewed", never "people in X think". */
import { DATA, CONTINENTS, CONT } from "./model.js";
import { VOICES_SOURCE, VOICE_ANSWERS, VOICE_REGIONS, VOICE_COUNTRIES } from "../data/voices.js";
import { hexCss, fmtInt } from "./util.js";

export { VOICES_SOURCE };
export const VOICE_FULL = 50;      // a full-height tower stands for this share (%); the highest country share is 46%
/* the four most common requests, in button order; `i` is the position in VOICE_ANSWERS.anthropic.names */
const at = name => { const i = VOICE_ANSWERS.anthropic.names.indexOf(name); if (i < 0) throw new Error("voices: no answer called " + name); return i; };
export const ASKS = [
  { key:"access",  i:at("Improve access to it"),       color:0xd4694a, label:"Better access",  did:"asked for better access",         q:"Who asked for better access?",
    line:"Where AI is used least, people asked most often to be let in." },
  { key:"safety",  i:at("Develop AI more safely"),     color:0xead09a, label:"Safer AI",       did:"asked for safer AI",              q:"Who asked for safer AI?",
    line:"The globe flips: safety leads in the places that already have access." },
  { key:"society", i:at("Help people and society"),    color:0xe3a9bf, label:"Help society",   did:"asked for AI that helps society", q:"Who asked for help for people and society?",
    line:"This request is spread more evenly around the world than access or safety." },
  { key:"answers", i:at("Improve Claude's responses"), color:0xf4f0e6, label:"Better answers", did:"asked for better answers",        q:"Who asked for better answers?",
    line:"People asked for better answers more often where AI is used less." }
];
export const askOf = key => ASKS.find(a => a.key === key) || null;

/* join to the app's records: countries directly, continents as the sum of the listed countries that have data */
DATA.countries.forEach(c => { c.voices = VOICE_COUNTRIES[c.iso] || null; });
CONTINENTS.forEach(k => {
  const vs = DATA.countries.filter(c => c.continent === k && c.voices).map(c => c.voices), sum = q => vs[0][q].map((_, i) => vs.reduce((s, v) => s + (v[q] ? v[q][i] : 0), 0));
  CONT[k].voices = vs.length ? { n: vs.reduce((s, v) => s + v.n, 0), anthropic: sum("anthropic"), change: sum("change"), keep_what: sum("keep_what"), pooled: vs.length } : null;
});
const pct = (count, n) => 100 * count / n;
export const askShare = (ref, key) => { const v = ref.voices, a = askOf(key); return v && a && v.anthropic[a.i] != null ? pct(v.anthropic[a.i], v.n) : null; };   // null in the data = the study withheld the count (under 15 people): never show it as 0%
/* one row for the ordinary country card: the most common of the four requests there. It opens the Voices card. */
export function voiceRowHTML(r){
  if (!r.voices) return "";
  const a = ASKS.filter(x => askShare(r, x.key) != null).sort((x, y) => askShare(r, y.key) - askShare(r, x.key))[0]; if (!a) return "";
  return `<li class="wish"><button data-wish="${a.key}"><b>${Math.round(askShare(r, a.key))}%</b><span>of Claude users interviewed here ${a.did}<small>See what people want ›</small></span></button></li>`;
}
const topOf = (v, q) => { const p = v[q]; if (!p) return null; const m = Math.max(...p); return { names: VOICE_ANSWERS[q].names.filter((_, i) => p[i] === m), share: pct(m, v.n) }; };

/* Africa = the study's two African regions added together */
const pool = (...names) => names.map(k => VOICE_REGIONS[k]).reduce((s, r) => ({ n: s.n + r.n, anthropic: s.anthropic.map((x, i) => x + r.anthropic[i]) }), { n: 0, anthropic: VOICE_ANSWERS.anthropic.names.map(() => 0) });
const COMPARE = [["Africa", pool("Sub-Saharan Africa", "North Africa")], ["Everyone interviewed", VOICE_REGIONS["All interviews"]], ["North America", VOICE_REGIONS["North America"]]];
const bar = (label, share, color, strong) => share == null ? `<li><span class="vl">${label}</span><span class="vfew">too few to report</span></li>` : `<li class="${strong ? "strong" : ""}"><span class="vl">${label}</span><span class="vb"><i style="width:${Math.min(100, share / VOICE_FULL * 100).toFixed(1)}%;background:${color}"></i></span><span class="vv">${Math.round(share)}%</span></li>`;

export function voicesHeadHTML(key){
  const a = askOf(key), col = hexCss(a.color);
  return `<p class="vline">${a.line}</p><ul class="vbars">${COMPARE.map(([name, r], i) => bar(name, pct(r.anthropic[a.i], r.n), i ? "rgba(var(--ink2),.42)" : col, !i)).join("")}</ul>`;
}
export function voicesCardHTML(r, key, calm){
  const back = calm ? `<button class="btn" id="usageBtn">Back to AI use</button>` : `<button class="btn" id="backBtn">Back to list</button>`;
  const v = r.voices, head = sub => `<div class="top"><div><h2>${r.name}</h2><div class="cont">${sub}</div></div><button class="x" id="closeCard" aria-label="Close">×</button></div>`;
  if (!v) return head("Voices") + `<p class="sub">The study did not publish a breakdown for ${r.name}, so there is no tower here.</p><div class="actions">${back}</div>`;
  const a = askOf(key), hope = topOf(v, "change"), keep = topOf(v, "keep_what"), names = VOICE_ANSWERS.anthropic.names, world = pct(VOICE_REGIONS["All interviews"].anthropic[a.i], VOICE_REGIONS["All interviews"].n);
  const rows = names.map((name, i) => ({ name, i, share: v.anthropic[i] == null ? null : pct(v.anthropic[i], v.n), ask: ASKS.find(x => x.i === i) })).sort((x, y) => y.share - x.share);
  return head(`${fmtInt(v.n)} Claude users interviewed${v.pooled ? ` · ${v.pooled} countries` : ""}`) +
    `<div class="vbig"><b style="color:${hexCss(a.color)}">${Math.round(askShare(r, key))}%</b><span>${a.did}<small>${Math.round(world)}% of everyone interviewed worldwide</small></span></div>
    <h3 class="sech">What they asked Anthropic for</h3><ul class="vbars">${rows.map(x => bar(x.ask ? x.ask.label : x.name, x.share, x.ask ? hexCss(x.ask.color) : "rgba(var(--ink2),.32)", x.i === a.i)).join("")}</ul>
    <div class="stats">${hope ? `<div class="stat"><div class="l">Top thing to change with AI</div><div class="vt">${hope.names.join(" / ")}</div><div class="l">${Math.round(hope.share)}% said so</div></div>` : ""}${keep ? `<div class="stat"><div class="l">Top thing AI should leave alone</div><div class="vt">${keep.names.join(" / ")}</div><div class="l">${Math.round(keep.share)}% said so</div></div>` : ""}</div>
    ${v.n < 500 ? `<p class="tiny">Only ${fmtInt(v.n)} interviews here, so treat small differences with care.</p>` : ""}
    <p class="tiny">People could give several answers, so the shares do not add up to 100%. <a href="${VOICES_SOURCE.explore}" target="_blank" rel="noopener">Read the public interviews</a></p>
    <div class="actions">${v.pooled ? "" : `<button class="btn primary" id="shareBtn">Share this card</button>`}${back}</div>`;
}
/* the share image: this country's share beside everyone's */
export function voicesCardModel(c, key){
  const a = askOf(key), all = VOICE_REGIONS["All interviews"], share = askShare(c, key), world = pct(all.anthropic[a.i], all.n);
  return { title: [[Math.round(share) + "%", 1], ["of Claude users interviewed in " + c.name + " " + a.did, 0]], sub: "Share of interviewed Claude users who " + a.did,
    a: { name: c.name, value: share, display: Math.round(share) + "%" }, b: { name: "Everyone", value: world, display: Math.round(world) + "%" }, color: hexCss(a.color),
    source: `Anthropic Institute, Your thoughts on AI, Dec 2026. ${fmtInt(c.voices.n)} interviews in ${c.name}. Self-selected Claude users.` };
}
