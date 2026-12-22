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
const crest = (i, size = 34) => `<svg width="${size}" viewBox="0 0 38 46" aria-hidden="true" class="crest">
  <path d="M2 3H36V23Q36 36 19 44Q2 36 2 23Z" fill="${CROWNS[i].colour}" stroke="#fae6ae" stroke-width="2"/>
  <path fill="#292217" d="${["M19 6L23 16 34 17 25 24 28 35 19 28 10 35 13 24 4 17 15 16Z","M8 8H13V13H17V8H21V13H25V8H30V18L27 21V32H11V21L8 18Z","M26 9A14 14 0 1 0 30 29A12 12 0 0 1 26 9Z"][i]}"/></svg>`;
function chart(w, missions) {
  const pos = [[107,256],[242,261],[413,75],[344,154],[76,57],[192,132]];
  return `<svg class="war-map" viewBox="0 0 504 320" role="img" aria-label="The six cities of the Vale, coloured by owner">
    <defs><pattern id="hills" width="44" height="28" patternUnits="userSpaceOnUse"><path d="M2 20L12 6 22 20M19 20L26 10 35 20" fill="none" stroke="#725b36" stroke-width="1.6"/></pattern></defs>
    <rect width="504" height="320" fill="#d8bf8c"/>
    <path fill="url(#hills)" opacity=".62" d="M0 0H335L201 67 106 110 26 214H0ZM312 290L410 220 504 160V320H290Z"/>
    <path d="M-4 90Q100 69 164 118T260 160Q359 183 382 217T412 330" fill="none" stroke="#578083" stroke-width="10"/>
    <g fill="none" stroke="#715735" stroke-dasharray="4 4" stroke-width="2"><path d="M107 256L242 261 344 154 413 75 192 132 76 57 107 256 192 132 344 154"/></g>
    ${w.cities.map((c,i) => `<g transform="translate(${pos[i]})">
      ${missions.some(m => m.target === i) ? '<circle r="25" stroke="#63351d" stroke-width="2" fill="#f1dfab"/>' : ""}
      <path d="M-16 11V-9H-10V-4H-6V-16H6V-4H10V-9H16V11H4V4Q0-1-4 4V11Z" stroke="#342919" stroke-width="2" fill="${CROWNS[c.owner].colour}"/>
      <text text-anchor="middle" y="36" fill="#22190e" stroke="#e4ca97" stroke-width="4" paint-order="stroke" font-weight="bold" font-size="16">${esc(c.name)}</text></g>`).join("")}
  </svg>`;
}
const total = force => force.reduce((n, [, count]) => n + count, 0);
export function council(el) {
  const status = document.createElement("p");
  status.setAttribute("role", "alert");
  const error = () => { status.textContent = "Could not access the campaign save. Allow site storage and reload to continue."; el.prepend(status); };
  function draw() {
    const w = loadWar();
    if (!w) {
      el.innerHTML = `<h2>Join a kingdom</h2><p>Choose your banner. The towns build and recruit. You command every battle.</p>
        <div class="crowns">${CROWNS.map((c,i)=>`<button class="mode" data-join="${i}">${crest(i,46)}<b>${c.name}</b><span>${c.strength}</span><small>Capital and ${c.home}</small></button>`).join("")}</div>
        <p class="hint">A solo campaign against two rivals. Your war is saved in this browser.</p>`;
      return;
    }
    const last = w.clock;
    grow(w, Date.now());
    if (last !== w.clock) save(w);
    const mine = lands(w,w.player), missions = orders(w), end = finished(w);
    const latest = w.log[0];
    el.innerHTML = `<header class="k-head">${crest(w.player)}<div><small>${end ? "War concluded" : "War council · Turn " + w.turn}</small>
      <h2>Kingdom of ${CROWNS[w.player].name}</h2></div><b>${mine.length} / 6 cities</b></header>
      ${latest ? `<p class="dispatch"><b>${esc(latest.result)} · ${esc(latest.title)}</b> &nbsp; ${esc(latest.news)} ${Number(latest.dead)} dead or captured.</p>` : ""}
      <div class="k-grid"><div>${chart(w, missions)}
        <div class="k-key">${CROWNS.map((c,i)=>`<span style="color:${c.colour}">◆ ${c.name} · ${lands(w,i).length}</span>`).join("")}</div>
        <p class="hint">Capture all six cities. Rings mark orders. Every third turn brings a counterattack.</p></div>
        <div class="k-orders"><h3>${end ? (mine.length ? "The Vale is yours" : "Your kingdom has fallen") : w.active ? "Army in the field" : "Army missions"}</h3>
        ${missions.map((m,i) => `<button class="mode" data-mission="${i}"><small>${CROWNS[m.foe].name} · ${total(m.own)} troops against ${total(m.enemy)}</small>
          <b>${w.active ? "Resume · " : ""}${esc(m.title)} →</b><span>${esc(m.brief)}</span></button>`).join("")}
        ${w.active ? '<p class="hint">Resume starts the current battle again from deployment with the same armies.</p>' : ""}
        ${end ? '<p>Begin another war to command a different kingdom.</p>' : ""}</div></div>
      <h3>City reports</h3><div class="k-towns">${w.cities.map(c => `<article>
        <b style="color:${CROWNS[c.owner].colour}">${esc(c.name)}</b> · ${WORKS[c.level]}<br>
        ${Number(c.levy)} recruits · ${Number(c.grain)} grain<br>
        <small>${project(c) ? "Building " + project(c) + " · " + Number(c.work) + "/" + (c.level + 2) + " days" : "All works completed"}</small>
        <progress aria-label="Construction" value="${project(c) ? c.work : 1}" max="${project(c) ? c.level + 2 : 1}"></progress></article>`).join("")}</div>
      <p class="hint">Each battle advances two days. An hour away adds one day. Mills feed levies, barracks supply armoured foot, bowyers train archers, stables raise knights and walls add defenders.</p>
      <button class="ghost" data-reset>Start another war</button>`;
    el.querySelectorAll("[data-mission]").forEach(b => b.onclick = () => {
      try {
        const fresh = loadWar(), selected = missions[Number(b.dataset.mission)];
        if (!fresh || fresh.id !== w.id || fresh.turn !== w.turn || (fresh.active && fresh.active.key !== selected.key)) return draw();
        const m = muster(fresh, selected.key); save(fresh);
        location.href = "./?" + new URLSearchParams({ mode: "battle", mission: m.key, banner: CROWNS[w.player].banner });
      } catch { error(); }
    });
  }
  el.onclick = e => {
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
  };
  const redraw = () => { try { draw(); } catch { error(); } };
  redraw();
  addEventListener("pageshow", e => { if (e.persisted) redraw(); });
  setInterval(() => { if (!document.hidden) { try { const w = loadWar(); if (w && !finished(w) && Date.now() - w.clock >= 3600000) redraw(); } catch { error(); } } }, 60000);
  addEventListener("storage", e => { if (e.key === SLOT) redraw(); });
}
