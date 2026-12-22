// The live Ranked match uses the same transport as the former shared world.
import { dropSession } from "./client.js";

const CSS = `
#realmjoin { position:fixed; inset:0; z-index:40; display:grid; place-items:center; background:#0d0c0a; }
#realmjoin .rj { width:min(440px, calc(100% - 32px)); text-align:center; }
#realmjoin .rj-t { letter-spacing:.3em; color:var(--gold); font-size:22px; }
#realmjoin .rj-s { color:var(--dim); margin:6px 0 20px; font-size:14px; }
#realmjoin .rj-m { font-size:16px; } #realmjoin .rj-w { color:#e7a07a; font-size:13px; margin-top:10px; min-height:1.3em; }
#realmjoin .rj-dots::after { content:"…"; animation: rjd 1.2s steps(4) infinite; display:inline-block; width:1.2em; text-align:left; overflow:hidden; vertical-align:bottom; }
`;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let styled = false;
const style = () => { if (styled) return; styled = true; const s = document.createElement("style"); s.textContent = CSS; document.head.append(s); };

// the joining card: shown before anything else loads; setStatus(s, why) follows the connection
export function showJoining() {
  style();
  const el = document.createElement("div"); el.id = "realmjoin";
  el.innerHTML = `<div class="rj"><div class="rj-t">HIGHGROUND</div><div class="rj-s">Ranked Battle</div><div class="rj-m"><span class="rj-dots">Joining the field</span></div><div class="rj-w"></div></div>`;
  document.body.append(el);
  const m = el.querySelector(".rj-m"), wv = el.querySelector(".rj-w");
  return {
    status(s, why) {
      if (s === "refused") { dropSession(); m.textContent = "You are signed out"; wv.innerHTML = `${esc(why || "signed out")}. <a href="./play.html?account" style="color:inherit">Sign in again</a>`; return; }
      if (s === "retrying" || s === "reconnecting") { m.innerHTML = `<span class="rj-dots">Reconnecting to Ranked</span>`; wv.textContent = `${why || "No answer"}. Trying again in a few seconds.`; return; }
      if (s === "online") { m.innerHTML = `<span class="rj-dots">Riding in</span>`; wv.textContent = ""; }
      if (s === "restarting") { m.innerHTML = `<span class="rj-dots">Rejoining the battle</span>`; wv.textContent = ""; }
    },
    signedOut() { m.textContent = "Sign in for Ranked"; wv.innerHTML = `This device is not signed in. <a href="./play.html?account" style="color:inherit">Sign in or create your account</a>`; },
    hide(on) { el.style.display = on ? "none" : ""; },
    remove() { el.remove(); },
  };
}
