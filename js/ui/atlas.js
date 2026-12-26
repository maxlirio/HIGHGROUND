import { SITES, ROADS, BONUS, FREE, supplyRoutes } from "../sim/frontier.js";
import { RES, offer, shortages, output, TROOPS, MACHINES } from "../sim/kingdom.js";
import { icon } from "./insignia.js";

const colors=["#23609c","#9b342e","#2d764a","#74518f","#965e1d","#216a72"];
const esc=x=>String(x).replace(/[&<>"']/g,a=>"&#"+a.charCodeAt(0)+";");
const color=i=>i===FREE?"#837765":colors[i];
const types={gold:"Market",grain:"Farmland",timber:"Woodland",iron:"Iron mine",horses:"Horse pasture"};
export const speciality=k=>types[k]+" · +"+BONUS[k]+" "+k+" / 5 min";
export function income(w) {
  const rates=Object.fromEntries(RES.map(k=>[k,0]));
  for(const c of w.cities)if(c.owner===w.player) {
    const local=output(c);
    for(const k of RES)rates[k]+=local[k];
  }
  return rates;
}
function chart(w,missions,route,resource,art) {
  const targets=new Set(missions.map(m=>m.target));
  const isOwn=i=>w.cities[i]?.owner===w.player;
  const connections=ROADS.map(([a,b])=>{
    const march=(isOwn(a)&&targets.has(b))||(isOwn(b)&&targets.has(a));
    return `<path d="M${SITES[a]}L${SITES[b]}" fill="none" stroke="${march?"#913514":"#795833"}" stroke-dasharray="${march?"8 4":"4 5"}" stroke-width="${march?5:2.5}"/>`;
  }).join("");
  const terrain=(name,xy)=>xy.map(([x,y])=>`<use href="#${name}" x="${x}" y="${y}"/>`).join("");
  return `<div class="k-scroll"><svg class="war-map" viewBox="0 0 960 596" role="group" aria-label="Roads of the Vale. Red rings mark available battles.">
    <defs>
      <radialGradient id="paper"><stop stop-color="#f2deb1"/><stop offset=".84" stop-color="#ddc493"/><stop offset="1" stop-color="#c2a374"/></radialGradient>
      <path id="ridge" d="M0 32L15 4 22 18 35 0 58 33 40 24 30 15 24 29 15 15 9 27Z" stroke="#694919" fill="#907346"/>
      <g id="pine" stroke="#41442b" fill="#777242"><path d="M4 0L0 10H8ZM4 10V14"/></g>
      <g id="grove">${terrain("pine",[[1,8],[12,1],[18,11],[24,5],[32,13],[39,4],[9,16],[27,20]])}</g>
      <path id="river" d="M-5 120Q90 76 178 162T353 287Q447 317 521 286T748 388Q783 407 761 470T816 603"/>
    </defs>
    <rect width="960" height="596" fill="url(#paper)"/>
    <g opacity=".57">${terrain("ridge",[[3,5],[35,15],[312,84],[369,73],[540,98],[586,84],[883,93],[914,73],[21,447],[390,444],[355,461],[901,472],[926,440],[562,385]])}
      ${terrain("grove",[[69,98],[26,147],[236,168],[99,260],[316,380],[26,519],[192,565],[356,293],[622,169],[822,276],[707,400],[879,402],[569,477],[902,11],[798,558],[220,461]])}</g>
    <use href="#river" fill="none" stroke="#877245" stroke-width="13"/><use href="#river" fill="none" stroke="#70979a" stroke-width="10"/>
    ${connections}
    ${route?`<polyline points="${route.map(i=>SITES[i]).join(" ")}" stroke="#fff0aa" stroke-width="10" fill="none"/><polyline points="${route.map(i=>SITES[i]).join(" ")}" stroke="#912c12" stroke-width="5" fill="none"/>`:""}
    ${w.cities.map((c,i)=>{
      const eligible=targets.has(i),own=isOwn(i),match=resource===c.resource;
      const owner=c.owner===FREE?"Independent":esc(w.crowns[c.owner].name);
      const title=`${esc(c.name)} · ${owner}${c.capital?" · Protected capital":""} · ${speciality(c.resource)}`;
      return `<g ${eligible||own?'role="button" tabindex="0"':'aria-disabled="true"'} aria-label="${title}" data-city="${i}" transform="translate(${SITES[i]})" opacity="${resource&&!match&&!own&&!route?.includes(i)?".54":"1"}">
      <title>${title}</title>
      <rect x="-41" y="-25" width="82" height="69" fill="transparent" pointer-events="all"/>
      ${own?'<path d="M0-29L30 0 0 29 -30 0Z" fill="#fff3ba" stroke="#463516" stroke-width="2"/>':""}
      ${eligible||match?`<circle r="26" stroke="${eligible?"#8b2f13":"#76521e"}" stroke-width="4" fill="${match?"#ffd470":"#ffefcf"}"/>`:""}
      <path d="M-17 12V-10H-11V-4H-7V-16H7V-4H11V-10H17V12H5V5Q0-1-5 5V12Z" stroke="#342919" stroke-width="2" fill="${color(c.owner)}"/>
      ${c.capital?`<image href="${w.crowns[c.owner].flag}" x="-11" y="-29" width="22" height="28"/>`:""}
      <g transform="translate(12,-21)"><circle cx="12" cy="12" r="13" fill="#322a20" stroke="#f0d8ab" stroke-width="1.5"/>${art[c.resource]}</g>
      <text text-anchor="middle" y="41" fill="#22190e" stroke="#e4ca97" stroke-width="5" paint-order="stroke" font-family="Georgia,serif" font-weight="bold" font-size="20">${esc(c.name)}</text>
    </g>`;
    }).join("")}
  </svg></div>`;
}

function planner(w,{goal,resource},mine,money) {
  const {cost,locked}=offer(w.cities[mine],goal);
  const need=shortages(w.stock,cost);
  const options=Object.entries({...TROOPS,...MACHINES}).map(([k,[name,batch]])=>`<option value="${k}" ${goal===k?"selected":""}>${batch>1?batch+" ":""}${name}</option>`);
  const rates=income(w);
  return `<section class="k-plan">
    <label>Plan for <select data-goal>${options.join("")}</select></label>
    <div class="k-needs">${need.length?need.map(k=>`<button data-resource="${k}">Find ${cost[k]-w.stock[k]} ${k} ›</button>`).join(""):"All supplies in stock"}${locked?`<small>${esc(w.cities[mine].name)} · ${locked}</small>`:""}</div>
    <div class="k-filters"><button data-resource="" aria-pressed="${!resource}">All</button>${RES.map(k=>`<button data-resource="${k}" aria-pressed="${resource===k}">${money(k,k)}</button>`).join("")}</div>
    ${resource?`<small>${w.stock[resource]} ${resource} in stock · +${rates[resource]} every 5 min${need.includes(resource)&&rates[resource]?" · Enough in "+Math.ceil((cost[resource]-w.stock[resource])/rates[resource])+" shift"+(cost[resource]-w.stock[resource]>rates[resource]?"s":""):""}</small>`:""}
  </section>`;
}

export function war(w,mode,plan,mine,{art,money,crest}) {
  const modes={attack:"Sieges",raid:"Raids",defend:"Defence"};
  const opts=Object.entries(modes).filter(([k])=>w.missions.some(m=>m.kind===k));
  if(!opts.some(([k])=>k===mode))mode=opts[0]?.[0];
  const list=w.missions.filter(m=>m.kind===mode);
  const planning=mode==="attack"&&!w.active;
  const resource=planning?plan.resource:"";
  const paths=resource?supplyRoutes(w,w.player,resource):[];
  const route=paths.find(path=>path.at(-1)===plan.destination)||paths[0];
  const destination=route&&w.cities[route.at(-1)];
  const targets=route?list.filter(m=>m.target===route[1]):resource?[]:list;
  const free=w.cities.filter(c=>c.owner===FREE).length;
  return `<div class="k-grid k-atlas"><div>${chart(w,list,route,resource,art)}
    <div class="k-key">${w.crowns.map((c,i)=>`<span class="${w.player===i?"self":""}"><i style="background:${colors[i]}"></i>${crest(c,20)}
      <span>${esc(c.name)}${w.player===i?" (you)":""}</span><b>${w.cities.filter(city=>city.owner===i).length}</b></span>`).join("")}</div>
    <p class="hint">${free?free+" grey towns are independent. ":""}Diamonds mark your towns. Red rings mark battles. Only a direct road allows a march. Capitals can only be raided.</p>
    </div><div class="k-orders">${w.active?"<h3>Army in the field</h3>":`<div class="k-choose">${opts.map(([k,name])=>`<button data-kind="${k}" aria-pressed="${mode===k}">${name}</button>`).join("")}</div>`}
      ${planning?planner(w,plan,mine,money):""}
      ${route?`<div class="k-route"><label>Destination<select data-destination>${paths.map(path=>`<option value="${path.at(-1)}" ${path===route?"selected":""}>${esc(w.cities[path.at(-1)].name)} · ${path.length===2?"Adjacent":(path.length-1)+" sieges"}</option>`).join("")}</select></label>
      <b>${speciality(destination.resource)}</b><p>${route.map(i=>esc(w.cities[i].name)).join(" → ")}</p>${route.length>2?"Take "+esc(w.cities[route[1]].name)+" first.":""}</div>`:resource?'<p class="hint">No further sources can be captured by road.</p>':""}
      ${targets.map(m=>{
        const c=w.cities[m.target],opponent=w.crowns[m.foe];
        const guards=m.enemy.reduce((n,[,v])=>n+v,0);
        return `<button class="mode" data-mission="${w.missions.indexOf(m)}">${opponent?crest(opponent,30):icon("vale")}<span>
        <small>${opponent?esc(opponent.name):"Independent"} ${m.from!=null?"· From "+esc(w.cities[m.from].name):""} · ${guards} ${m.kind==="attack"?"guards":"enemies"}</small>
        <b>${w.active?"Resume · ":""}${esc(m.title)}</b><span>${m.kind==="attack"?speciality(c.resource):esc(m.brief)}</span></span>${icon("next")}</button>`;
      }).join("")}
    </div></div>`;
}
