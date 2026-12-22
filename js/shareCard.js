/* Share a country's card: a 1080×1080 PNG drawn on an offscreen canvas from the same template as the link previews.
   navigator.share with the file where the browser supports it (iOS Safari, Android Chrome); otherwise the PNG is
   downloaded and the deep link copied, with a toast either way. */
import { DATA } from "./model.js";
import { cardModel, dropModel, placeName, drawPoster, loadCardFont, SITE } from "./cardTemplate.js";
import { voicesCardModel, askOf } from "./voices.js";

const SIZE = 1080;
export const countryUrl = iso => `https://${SITE}/c/${iso}/`;
export const shareText = c => `Here's where ${c.name} stands on AI access. See yours: ${countryUrl(c.iso)}`;

export async function renderCardBlob(c, type = "image/png", voices = null, model = null){
  const cv = document.createElement("canvas"); cv.width = cv.height = SIZE;
  const ctx = cv.getContext("2d");
  await loadCardFont();
  drawPoster(ctx, model ? model : voices ? voicesCardModel(c, voices) : cardModel(c, DATA.countries), SIZE, SIZE);
  return new Promise(res => cv.toBlob(res, type));
}

let toastEl = null, toastT = 0;
export function toast(msg){
  if (!toastEl){ toastEl = document.getElementById("toast"); if (!toastEl){ toastEl = document.createElement("div"); toastEl.id = "toast"; document.body.appendChild(toastEl); } }
  toastEl.textContent = msg; toastEl.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("show"), 2600);
}

export async function shareCountry(c, voices = null){   // voices: a request key while the Voices view is on
  const blob = await renderCardBlob(c, "image/png", voices);
  const file = new File([blob], `${c.iso}-${voices ? "voices" : "ai-access"}.png`, { type: "image/png" });
  const url = voices ? `https://${SITE}/?country=${c.iso}&voices=${voices}` : countryUrl(c.iso);
  const text = voices ? `What Claude users in ${c.name} asked Anthropic for: ${url}` : shareText(c);
  return shareFile(blob, file, url, text, voices ? `What Claude users in ${c.name} asked for` : `Where ${c.name} stands on AI access`);
}
/* the visitor's drop, with a link that greets a friend and invites them to drop too */
export async function shareDrop(c, other){
  const blob = await renderCardBlob(c, "image/png", null, dropModel(c, other)), url = `https://${SITE}/?from=${c.iso}`;
  return shareFile(blob, new File([blob], `dropped-into-${c.iso}.png`, { type: "image/png" }), url, `I got dropped into ${placeName(c)}, where a $20 AI plan costs ${c.subscriptionShareOfIncome}% of monthly GDP per person. Where would you land? ${url}`, "Where would you land?");
}
async function shareFile(blob, file, url, text, title){
  if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })){
    try { await navigator.share({ files: [file], text, title }); return "shared"; }
    catch (e){ if (e && e.name === "AbortError") return "cancelled"; }   // user closed the sheet: not an error; anything else falls through to download
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  let copied = false;   // the clipboard call can hang when the page is not focused (or in automation), so it gets a short deadline
  try { await Promise.race([navigator.clipboard.writeText(url), new Promise((_, rej) => setTimeout(() => rej(new Error("clipboard timeout")), 1500))]); copied = true; } catch (_) {}
  toast(copied ? `Card saved · link copied: ${url}` : `Card saved · ${url}`);
  return copied ? "downloaded+copied" : "downloaded";
}
