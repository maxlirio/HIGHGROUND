import { icon } from "./insignia.js";
import { WORKS,project } from "../sim/kingdom.js";
import { bannerById,drawBanner } from "./heraldry.js";
import { request,SESSION,token } from "./kingdom-client.js";

const esc=x=>String(x).replace(/[&<>"']/g,a=>"&#"+a.charCodeAt(0)+";");
const colors=["#23609c","#9b342e","#2d764a","#74518f","#965e1d","#216a72"];
const total=army=>army.reduce((n,[,count])=>n+count,0);
const crest=(c,size)=>`<img alt="" class="crest" width="${size}" src="${c.flag}">`;
function chart(w,missions) {
  const pos=[[66,246],[143,204],[430,60],[346,93],[65,55],[140,91],
    [434,257],[363,209],[245,38],[240,127],[242,267],[274,192]];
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
    <path d="M66 246L143 204 140 91 65 55M140 91L245 38 240 127 346 93 430 60M346 93L363 209 434 257M363 209L274 192 242 267 143 204 240 127 274 192" fill="none" stroke="#7a5129" stroke-dasharray="5 4" stroke-width="2"/>
    ${w.cities.map((c,i)=>`<g data-city="${i}" transform="translate(${pos[i]})">
      <title>${esc(c.name)} · ${esc(w.crowns[c.owner].name)}${c.capital?" · Protected capital":""}</title>
      ${missions.some(m=>m.target===i)?'<circle r="23" stroke="#83361d" stroke-width="2" fill="#f6eac9"/>':""}
      <path d="M-14 10V-8H-9V-3H-6V-14H6V-3H9V-8H14V10H4V4Q0-1-4 4V10Z" stroke="#342919" stroke-width="2" fill="${colors[c.owner]}"/>
      ${c.capital?`<image href="${w.crowns[c.owner].flag}" x="-10" y="-23" width="20" height="25"/>`:""}
      <text text-anchor="middle" y="31" fill="#22190e" stroke="#e4ca97" stroke-width="4" paint-order="stroke" font-weight="bold" font-size="15">${esc(c.name)}</text>
    </g>`).join("")}
  </svg>`;
}

export function council(el,signal,{login,signOut}) {
  let loading=false, busy=false, signature="", serial=0;
  const status=document.createElement("p");
  status.className="msg bad";
  status.setAttribute("role","alert");
  function problem(err) {
    if (signal.aborted) return;
    if (err.status===401) return login();
    el.innerHTML='<div class="card"><h3>War council</h3><button data-refresh>Try again</button> <button data-signout class="ghost">Sign out</button></div>';
    status.textContent=err.message;
    el.querySelector("h3").after(status);
    signature="";
  }
  async function refresh(force=false) {
    if (signal.aborted || busy || loading && !force) return;
    const id=++serial;
    if (!token()) return login();
    loading=true;
    try {
      const w=await request("state");
      if (signal.aborted || id!==serial || busy) return;
      const hash=JSON.stringify(w);
      if (hash!==signature) { draw(w); signature=hash; }
    } catch(err) { if (id===serial && !busy) problem(err); }
    finally { if (id===serial) loading=false; }
  }
  function draw(w) {
    const {missions,crowns,player,latest}=w, me=crowns[player], mine=w.cities.filter(c=>c.owner===player);
    for (const c of crowns) c.flag=drawBanner(bannerById(c.banner),64,80).toDataURL();
    const open=el.querySelector("details")?.open;
    el.innerHTML=`<div class="council">
      <header class="k-head">${crest(me,46)}<div><small>War council · Turn ${w.turn}</small>
      <h2>Kingdom of ${esc(me.name)}</h2></div>
      <b>${mine.length} / ${w.cities.length} cities</b>
      <button data-signout class="ghost">Sign out</button></header>
      ${latest?`<p class="dispatch"><b>${esc(latest.result)} · ${esc(latest.title)}</b> &nbsp; ${esc(latest.news)} ${Number(latest.dead)} dead or captured.</p>`:""}
      <div class="k-grid"><div>${chart(w,missions)}
        <div class="k-key">${crowns.map((c,i)=>`<span class="${player===i?"self":""}"><i style="background:${colors[i]}"></i>${crest(c,20)}<span>${esc(c.name)}${i===player?" (you)":""}</span><b>${w.cities.filter(city=>city.owner===i).length}</b></span>`).join("")}</div>
        <p class="hint">All six kingdoms share this map. Bannered capitals are protected. Capture towns to expand your borders.</p></div>
        <div class="k-orders"><h3>${w.active?"Army in the field":"Army missions"}</h3>
        ${missions.map((m,i)=>`<button class="mode" data-mission="${i}">${crest(crowns[m.foe],25)}<span>
          <small>${esc(crowns[m.foe].name)} · ${total(m.own)} against ${total(m.enemy)}</small>
          <b>${w.active?"Resume · ":""}${esc(m.title)}</b><span>${esc(m.brief)}</span></span>${icon("next")}</button>`).join("")}
        ${w.active?'<p class="hint">Resume from deployment with the same armies.</p>':""}</div></div>
      <details ${open?"open":""}><summary>Your city reports</summary><div class="k-towns">${mine.map(c=>`<article>
        <b>${esc(c.name)}</b> · ${WORKS[c.level]}<br>
        ${Number(c.levy)} recruits · ${Number(c.grain)} grain<br>
        <small>${project(c)?"Building "+project(c)+" · "+Number(c.work)+"/"+(c.level+2)+" days":"All works completed"}</small>
        <progress aria-label="Construction" value="${project(c)?c.work:1}" max="${project(c)?c.level+2:1}"></progress></article>`).join("")}</div>
      <p class="hint">Your towns build and recruit automatically. Each battle advances two days. An hour away adds one day.</p></details></div>`;
    el.querySelectorAll("[data-mission]").forEach(b=>{
      const m=missions[+b.dataset.mission];
      const city=el.querySelector(`[data-city="${m.target}"]`);
      const mark=()=>city.classList.toggle("target",b.matches(":focus-visible, :hover"));
      for (const event of ["focus","blur","pointerenter","pointerleave"]) b.addEventListener(event,mark);
      b.onclick=async()=>{
        if (busy || signal.aborted) return;
        busy=true;
        for (const btn of el.querySelectorAll("button")) btn.disabled=true;
        try {
          const {key}=await request("muster",{key:m.key});
          if (!signal.aborted) location.href="./?"+new URLSearchParams({mode:"battle",mission:key});
        } catch(err) {
          busy=false;
          if (err.status===409) return refresh(true);
          problem(err);
        }
      };
    });
  }
  el.textContent="Opening your war council…";
  el.addEventListener("click",e=>{
    if (e.target.closest("[data-refresh]")) refresh(true);
    if (e.target.closest("[data-signout]")) signOut();
  },{signal});
  addEventListener("storage",e=>{
    if (e.key===SESSION || e.key===null) { el.replaceChildren(); signature=""; busy=false; refresh(true); }
  },{signal});
  addEventListener("pageshow",e=>{ if(e.persisted){ busy=false; signature=""; el.replaceChildren();refresh(true); } },{signal});
  const timer=setInterval(()=>{ if (!document.hidden) refresh(); },30000);
  signal.addEventListener("abort",()=>{clearInterval(timer); el.replaceChildren();},{once:true});
  refresh();
}
