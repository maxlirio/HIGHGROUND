import { icon } from "./insignia.js";
import { CROWNS, WORKS, found, lands, grow, finished, orders, muster, resolve, project } from "../sim/kingdom.js";

const SLOT = "hg.kingdom.v1";
export function loadWar() {
  const w = JSON.parse(localStorage.getItem(SLOT) || "null");
  if (w && (w.version !== 1 || !CROWNS[w.player] || w.cities?.length !== 6 ||
    w.cities.some(c => !CROWNS[c.owner] || !WORKS[c.level]))) throw Error("This campaign needs a compatible save.");
  return w;
}
function save(w) {
  localStorage.setItem(SLOT, JSON.stringify(w));
}
export function currentMission(key) {
  const m = loadWar()?.active;
  return m?.key === key ? m : null;
}
export function reportMission(m, rec) {
  const w = loadWar();
  if (!w || w.active?.key !== m.key) return false;
  grow(w, Date.now());
  const result = resolve(w, m.key, rec.outcome.winner, rec.cas.map(c => c.dead + c.captured));
  if (result) save(w);
  return result;
}

const esc = x => String(x).replace(/[&<>"']/g, a => "&#" + a.charCodeAt(0) + ";");
const crest = (i, size = 40) => `<svg width="${size}" viewBox="0 0 38 46" aria-hidden="true" class="crest">
  <path d="M2 3H36V23Q36 36 19 44Q2 36 2 23Z" fill="${["#245094","#9d342c","#296645"][i]}" stroke="#f1cf88" stroke-width="1.5"/>
  <path d="M5 6H33V23Q33 34 19 41Q5 34 5 23Z" fill="none" stroke="#f1cf8880" stroke-width=".7"/>
  <path fill="${i ? "#f8f2dc" : "#f4cc65"}" d="${["M19 9L22 18 31 18 24 24 26 32 19 27 12 32 14 24 7 18 16 18Z","M10 12H14V16H17V12H21V16H24V12H28V19L25 22V31H13V22L10 19Z","M25 11A11 11 0 1 0 28 28A10 10 0 0 1 25 11Z"][i]}"/></svg>`;

function chart(w, missions) {
  const pos = [[104,250],[242,249],[410,69],[344,151],[76,55],[192,124]];
  const terrain = (name, xy) => xy.map(([x,y]) => `<use href="#${name}" x="${x}" y="${y}"/>`).join("");
  return `<svg class="war-map" viewBox="0 0 504 320" role="img" aria-label="Cities of the Vale. Rings mark the targets of your orders.">
    <defs>
      <radialGradient id="paper"><stop stop-color="#f2deb1"/><stop offset="1" stop-color="#c9ad75"/></radialGradient>
      <path id="ridge" d="M0 22L10 3 15 12 23 0 39 22 27 16 20 10 16 19 10 10 6 18Z" stroke="#694919" fill="#907346"/>
      <g id="pine" stroke="#41442b" fill="#777242"><path d="M4 0L0 10H8ZM4 10V14"/></g>
      <g id="grove">${terrain("pine",[[1,8],[12,1],[18,11],[24,5],[32,13],[39,4],[9,16],[27,20]])}</g>
      <path id="river" d="M-8 105Q65 87 117 139T242 164Q243 178 281 173T385 218Q398 238 378 266T394 325"/>
    </defs>
    <rect width="504" height="320" fill="url(#paper)"/>
    <g opacity=".58">${terrain("ridge",[[118,7],[154,16],[190,4],[173,40],[213,25],[4,18],[2,51],[422,239],[458,229],[456,260],[414,270]])}
      ${terrain("grove",[[14,136],[47,151],[128,193],[12,261],[146,274],[265,33],[320,12],[435,108],[414,153],[232,94],[342,263]])}</g>
    <use href="#river" fill="none" stroke="#877245" stroke-width="11"/><use href="#river" fill="none" stroke="#6d9394" stroke-width="9"/>
    <path fill="none" stroke="#7a5129" stroke-dasharray="5 4" stroke-width="2" d="M104 250Q171 229 242 249Q301 221 344 151L410 69Q281 49 192 124Q115 102 76 55Q69 152 104 250L192 124Q251 207 344 151"/>
    <g transform="translate(461 42)" fill="#69552f"><circle r="14" fill="none" stroke="#69552f"/><path d="M0-21 4-4 20 0 4 4 0 21-4 4-20 0-4-4Z"/></g>
    ${w.cities.map((c,i) => `<g data-city="${i}" transform="translate(${pos[i]})">
      ${missions.some(m => m.target === i) ? '<circle r="23" stroke="#83361d" stroke-width="2" fill="#f6eac9"/>' : ""}
      <path d="M-16 11V-9H-10V-4H-6V-16H6V-4H10V-9H16V11H4V4Q0-1-4 4V11Z" stroke="#342919" stroke-width="2" fill="${CROWNS[c.owner].colour}"/>
      <text text-anchor="middle" y="37" fill="#22190e" stroke="#e4ca97" stroke-width="4" paint-order="stroke" font-weight="bold" font-size="17">${esc(c.name)}</text></g>`).join("")}
  </svg>`;
}
const total = force => force.reduce((n, [, count]) => n + count, 0);
export function council(el, signal) {
  el.replaceChildren();
  const status = document.createElement("p");
  status.setAttribute("role", "alert");
  const error = () => { status.textContent = "Could not access the campaign save. Allow site storage and reload to continue."; el.prepend(status); };
  function draw() {
    const w = loadWar();
    if (!w) {
      el.innerHTML = `<small>Kingdoms</small><h2>Join a kingdom</h2>
        <p class="hint">Your towns build and recruit. You lead the armies.</p>
        <div class="crowns">${CROWNS.map((c,i)=>`<button class="mode" data-join="${i}">${crest(i,48)}<span><b>${c.name}</b>
        <small>${c.strength}</small></span>${icon("next")}</button>`).join("")}</div>
        <p class="hint">One solo campaign, saved on this device.</p>`;
      return;
    }
    const last = w.clock;
    grow(w, Date.now());
    if (last !== w.clock) save(w);
    const mine = lands(w,w.player), missions = orders(w), end = finished(w);
    const latest = w.log[0];
    const open = el.querySelector("details")?.open;
    el.innerHTML = `<div class="council">
      <header class="k-head">${crest(w.player)}<div><small>${end ? "War concluded" : "War council · Turn " + w.turn}</small>
      <h2>Kingdom of ${CROWNS[w.player].name}</h2></div><b>${mine.length} / 6 cities</b></header>
      ${latest ? `<p class="dispatch"><b>${esc(latest.result)} · ${esc(latest.title)}</b> &nbsp; ${esc(latest.news)} ${Number(latest.dead)} dead or captured.</p>` : ""}
      <div class="k-grid"><div>${chart(w, missions)}
        <div class="k-key">${CROWNS.map((c,i)=>`<span style="color:${c.colour}">◆ ${c.name} · ${lands(w,i).length}</span>`).join("")}</div>
        <p class="hint">Take all six cities. Rings mark targets. Expect a counterattack every third turn.</p></div>
        <div class="k-orders"><h3>${end ? (mine.length ? "The Vale is yours" : "Your kingdom has fallen") : w.active ? "Army in the field" : "Army missions"}</h3>
        ${missions.map((m,i) => `<button class="mode" data-mission="${i}"><span>
          <small>${CROWNS[m.foe].name} · ${total(m.own)} troops against ${total(m.enemy)}</small>
          <b>${w.active ? "Resume · " : ""}${esc(m.title)}</b><span>${esc(m.brief)}</span></span>${icon("next")}</button>`).join("")}
        ${w.active ? '<p class="hint">Resume from deployment with the same armies.</p>' : ""}
        ${end ? '<p>Begin another war to command a different kingdom.</p>' : ""}</div></div>
      <details ${open ? "open" : ""}><summary>City reports</summary><div class="k-towns">${w.cities.map(c => `<article>
        <b style="color:${CROWNS[c.owner].colour}">${esc(c.name)}</b> · ${WORKS[c.level]}<br>
        ${Number(c.levy)} recruits · ${Number(c.grain)} grain<br>
        <small>${project(c) ? "Building " + project(c) + " · " + Number(c.work) + "/" + (c.level + 2) + " days" : "All works completed"}</small>
        <progress aria-label="Construction" value="${project(c) ? c.work : 1}" max="${project(c) ? c.level + 2 : 1}"></progress></article>`).join("")}</div>
      <p class="hint">Each battle advances two days. An hour away adds one day. Mills feed levies, barracks supply armoured foot, bowyers train archers, stables raise knights and walls add defenders.</p></details>
      <button class="ghost" data-reset>Start another war</button></div>`;
    el.querySelectorAll("[data-mission]").forEach(b => {
      const selected = missions[Number(b.dataset.mission)];
      const city = el.querySelector(`[data-city="${selected.target}"]`);
      const mark = () => city.classList.toggle("target", b.matches(":focus-visible, :hover"));
      for (const event of ["focus","blur","pointerenter","pointerleave"]) b.addEventListener(event, mark);
      b.onclick = () => {
        try {
          const fresh = loadWar();
          if (!fresh || fresh.id !== w.id || fresh.turn !== w.turn || (fresh.active && fresh.active.key !== selected.key)) return draw();
          const m = muster(fresh, selected.key); save(fresh);
          location.href = "./?" + new URLSearchParams({ mode: "battle", mission: m.key, banner: CROWNS[w.player].banner });
        } catch { error(); }
      };
    });
  }
  el.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    try {
      if (b.hasAttribute("data-join") && !loadWar()) {
        save(found(Number(b.dataset.join), Date.now(), Array.from(crypto.getRandomValues(new Uint32Array(3))).join("-"))); draw();
      }
      if (b.hasAttribute("data-reset") && confirm("Replace this kingdom and all its progress?")) {
        localStorage.removeItem(SLOT); draw();
      }
    } catch { error(); }
  }, {signal});
  const redraw = () => { try { draw(); } catch { error(); } };
  redraw();
  addEventListener("pageshow", e => { if (e.persisted) redraw(); }, {signal});
  const timer = setInterval(() => { if (!document.hidden) { try { const w = loadWar(); if (w && !finished(w) && Date.now() - w.clock >= 3600000) redraw(); } catch { error(); } } }, 60000);
  signal?.addEventListener("abort", () => clearInterval(timer), {once:true});
  addEventListener("storage", e => { if (e.key === SLOT) redraw(); }, {signal});
}
