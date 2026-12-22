/* One drawing routine for every share image: the in-app share (js/shareCard.js, 1080×1080) and the link previews
   (tools/render-cards.mjs, 1200×630 per country). A poster with one fact: a headline, and two brick towers whose heights
   are in exact proportion to the two figures. Pure: takes a model and a 2D context; no Three.js. */
import { CSS_TOKENS as T } from "./colors.js";

export const SITE = "whogetstobuildwithai.com";
const HEAVY = px => `900 extra-condensed ${px}px "Archivo","Arial Narrow",Impact,sans-serif`, SANS = (w, px) => `${w} ${px}px ${T.font}`;
export async function loadCardFont(){
  if (!document.fonts || !document.fonts.load) return;
  const all = Promise.all([document.fonts.load(HEAVY(100)), document.fonts.load(SANS(600, 24)), document.fonts.load(SANS(700, 24))]);
  await Promise.race([all, new Promise(r => setTimeout(r, 3000))]).catch(() => {});   // a blocked font must not block sharing
}

const THE = { US:"the US", GB:"the UK", AE:"the UAE", NL:"the Netherlands", PH:"the Philippines" };
export const placeName = c => THE[c.iso] || c.name;                               // as it reads after "in"
const cost = x => ({ name: x.name, value: 24000 / x.gdpPerCapita, display: (p => p < 1 ? p.toFixed(2) : p.toFixed(1))(24000 / x.gdpPerCapita) + "%" });
/* "Share my drop": where the visitor landed, beside their real country (or the top country) */
export function dropModel(c, other){
  return { title: [["I got dropped into", 0], [placeName(c) + ".", 1], ["Where would you land?", 0]], sub: "Cost of a $20 AI plan as a share of monthly GDP per person", a: cost(c), b: cost(other), color: T.coral, source: "Source: World Bank GDP per person. Figures rounded." };
}
/* What a $20 AI plan weighs here against the country with the highest usage index (or against South Africa, for that country itself).
   title: [text, highlighted] pairs. The multiple comes from the unrounded GDP figures. */
export function cardModel(c, countries){
  const top = countries.reduce((a, b) => (b.usageIndex > a.usageIndex ? b : a), countries[0]);
  const o = c === top || c.iso === top.iso ? countries.find(x => x.iso === "ZA") : top, r = o.gdpPerCapita / c.gdpPerCapita, times = r < 3 ? Math.round(r*10)/10 : Math.round(r);
  const here = placeName(c), there = placeName(o);
  const title = r >= 1.5 ? [["The same $20 AI plan weighs", 0], [`${times} times as much`, 1], [`in ${here}`, 0]]
    : r > 1.12 ? [["The same $20 AI plan weighs", 0], ["more", 1], [`in ${here} than in ${there}`, 0]]
    : r > 0.88 ? [["The same $20 AI plan weighs", 0], ["about the same", 1], [`in ${here} as in ${there}`, 0]]
    : [["The same $20 AI plan weighs", 0], ["less", 1], [`in ${here} than in ${there}`, 0]];
  return { iso: c.iso, title, sub: "Monthly cost as a share of monthly GDP per person", a: cost(c), b: cost(o), color: T.coral, source: "Source: World Bank GDP per person. Figures rounded." };
}

const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = s => Math.round(Math.max(0, Math.min(255, ((n >> s) & 255) * k))); return `rgb(${f(16)},${f(8)},${f(0)})`; };
/* an isometric brick tower standing on (x, base), `h` tall including a part-brick at the top, so height stays exact */
function tower(ctx, x, base, w, h, u, col){
  const d = w * 0.225, l = x - w/2, r = x + w/2, poly = (p, c) => { ctx.fillStyle = c; ctx.beginPath(); p.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.fill(); };
  const y0 = base - d, side = shade(col, .88), dark = shade(col, .7);
  for (let y = 0; y < h - 0.01; y += u){ const b = y0 - y, t = y0 - Math.min(h, y + u);
    poly([[l,b],[x,b+d],[x,t+d],[l,t]], side); poly([[r,b],[x,b+d],[x,t+d],[r,t]], dark);
    ctx.strokeStyle = col; ctx.lineWidth = w*0.014; ctx.beginPath(); ctx.moveTo(l, t); ctx.lineTo(x, t+d); ctx.lineTo(r, t); ctx.stroke(); }
  const t = y0 - h; poly([[l,t],[x,t+d],[r,t],[x,t-d]], col);
  const sr = w*0.117, sh = w*0.066; [[x, t-d*.5],[x-w*.25, t],[x+w*.25, t],[x, t+d*.5]].forEach(([a, b]) => {
    ctx.fillStyle = side; ctx.beginPath(); ctx.ellipse(a, b, sr, sr*.48, 0, 0, Math.PI); ctx.lineTo(a-sr, b-sh); ctx.lineTo(a+sr, b-sh); ctx.fill();
    ctx.fillStyle = col; ctx.strokeStyle = side; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(a, b-sh, sr, sr*.48, 0, 0, Math.PI*2); ctx.fill(); ctx.stroke(); });
  return t - d*.5 - sh - sr*.48;                                                   // top of the highest stud: the figure sits above this
}
/* wrap [text, highlighted] runs into lines of words */
function wrap(ctx, title, maxW){
  const words = title.flatMap(([s, hot]) => s.toUpperCase().split(" ").map(w => ({ w, hot }))), sp = ctx.measureText(" ").width, lines = [[]]; let x = 0;
  words.forEach(o => { const w = ctx.measureText(o.w).width; if (x && x + w > maxW){ lines.push([]); x = 0; } lines[lines.length-1].push({ ...o, x }); x += w + sp; });
  return { lines, over: words.some(o => ctx.measureText(o.w).width > maxW) };
}
function paragraph(ctx, s, x, y, maxW, lh){ let line = ""; const out = []; s.split(" ").forEach(w => { const n = line ? line + " " + w : w; if (ctx.measureText(n).width > maxW && line){ out.push(line); line = w; } else line = n; }); out.push(line); out.forEach((l, i) => ctx.fillText(l, x, y + i*lh)); return out.length*lh; }

export function drawPoster(ctx, m, W, H){
  const wide = W / H > 1.3, P = wide ? 50 : 64, cream = T.cream;
  ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H); ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  // headline: as large as fits its box
  const boxW = wide ? W*0.55 - P : W - 2*P, boxH = wide ? 400 : 345; let px = wide ? 124 : 132, L;
  for (;; px -= 2){ ctx.font = HEAVY(px); L = wrap(ctx, m.title, boxW); if ((!L.over && L.lines.length*px*0.88 <= boxH) || px < 40) break; }
  L.lines.forEach((ln, i) => ln.forEach(o => { ctx.fillStyle = o.hot ? T.yellow : cream; ctx.fillText(o.w, P + o.x, P + px*0.78 + i*px*0.88); }));
  // towers: heights in exact proportion; the taller one fills the space
  const base = wide ? H - 118 : H - 176, tw = wide ? 150 : 190, xs = wide ? [W*0.685, W*0.885] : [W*0.52, W*0.83], numPx = wide ? 100 : 130;
  const room = base - (wide ? P : P + boxH + 28) - numPx*0.8 - tw*0.55 - 22, max = Math.max(m.a.value, m.b.value), hs = [m.a, m.b].map(t => room*t.value/max), u = room/10;
  [m.a, m.b].forEach((t, i) => {
    const y = tower(ctx, xs[i], base, tw, hs[i], u, i ? cream : m.color); ctx.textAlign = "center";
    ctx.fillStyle = i ? cream : "#fff"; ctx.font = HEAVY(numPx); ctx.fillText(t.display, xs[i], y - 18);
    let s = wide ? 25 : 31; const lim = xs[1] - xs[0] - 14; do { ctx.font = SANS(700, s); s--; } while (ctx.measureText(t.name).width > lim && s > 14); ctx.fillStyle = "#fff"; ctx.fillText(t.name, xs[i], base + (wide ? 36 : 44)); ctx.textAlign = "left";
  });
  // what the figures are, then the address and the source
  ctx.fillStyle = "#fff";
  if (wide){ ctx.font = SANS(600, 23); ctx.fillText(m.sub, P, H - 118); } else { ctx.font = SANS(600, 29); const h = 36*Math.ceil(ctx.measureText(m.sub).width / 230); paragraph(ctx, m.sub, P, base - h + 30, 262, 36); }
  ctx.fillStyle = cream; ctx.font = SANS(800, wide ? 27 : 29); ctx.fillText(SITE, P, H - (wide ? 46 : 54));
  ctx.fillStyle = "#fff"; ctx.font = SANS(500, wide ? 17 : 19); const sw = wide ? 500 : 525, foot = H - (wide ? 46 : 54), one = ctx.measureText(m.source).width;
  if (one <= sw) ctx.fillText(m.source, W - P - one, foot); else { const lines = paragraph(ctx, m.source, 0, -999, sw, 24)/24; paragraph(ctx, m.source, W - P - sw, foot - (lines-1)*24, sw, 24); }   // first call only counts the lines (drawn off canvas)
}
