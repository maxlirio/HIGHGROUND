import { survey } from "./fort-plan.js";
// The city view exposes policies only. All work and construction belong to the server.
import { WORKS, FOCUS, RES, output, settlement, SHIFT, shortages } from "../sim/kingdom.js";
import { speciality } from "./atlas.js";
import { PATHS, DEFENCES, POLICY, preview, SCHOOLS, research } from "../sim/city.js";

export const groups={paths:"Development",tech:"Technology",defence:"Defences",focus:"Production"};
export function cityView(w,id,group,{choose,money,icon}) {
  const c=w.cities[id],b=c.build,forecast=preview(c),site=settlement(c);
  const income=output(c);
  const yields=t=>RES.filter(k=>t[k]).map(k=>money(k,"+"+t[k])).join("");
  const days=site.provision;
  const guards=site.guards.reduce((n,[,v])=>n+v,0);
  function option(key,chosen,name,detail,tag="") {
    return `<button class="policy" data-item="${key}" aria-pressed="${chosen===key}">
      <span class="gem" aria-hidden="true"></span><span><b>${name}</b><small>${detail}</small></span>${tag}
    </button>`;
  }
  function settings() {
    if(group==="tech")return technology(w,c,money,icon);
    if(group==="focus")return `<p class="hint">Every five minutes, ${c.name} sends these resources to your treasury, even while you’re away.</p>
      ${Object.entries(FOCUS).map(([key,name])=>option(key,c.focus,name,key==="mixed"?"+5 gold, grain and timber":"+20 "+({gold:"gold",grain:"grain",timber:"timber"})[key],`<span class="rates">${yields(output({...c,focus:key}))}</span>`)).join("")}`;
    const civil=group==="paths",plans=civil?PATHS:DEFENCES;
    return `${civil?"":survey(id,site)}<p class="hint">${civil?"Choose what the town builds first. The builders alternate between development and defences.":"Choose how the garrison prepares. Your first upgrade follows this plan, then the builders alternate."}</p>
      ${Object.entries(plans).map(([key,plan])=>{
        const order=[...new Set(plan.order)].map(k=>WORKS[k][0]).join(" · ");
        return option(key,civil?c.path:c.defence,plan.name,order,`<span class="benefit">${plan.benefit}</span>`);
      }).join("")}`;
  }
  const facilities=group==="defence"?["walls","gate","bows","stores"]:["hall","market","mill","lumber","barracks","workshop"];
  const last=c.works.completed;
  const first=forecast[0];
  return `<div class="civic ${group==="tech"?"researching":""}">
    <div class="borough">
      <div class="town-scene" data-model="${id}">
        <span class="model-load">Preparing ${c.name}…</span>
        <div class="town-name"><small>${c.capital?"Capital":"Frontier town"} · Town hall ${b.hall}</small><h3>${c.name}</h3>${c.school?`<strong>${SCHOOLS[c.school].landmark} · ${c.rank||0}/3</strong>`:""}</div>
        <div class="tour-tools">
        ${[["turn","Rotate","↻"],["in","Zoom in","+"],["out","Zoom out","−"],["reset","Reset view",icon("view")]].map(([k,name,txt])=>`<button data-view-city="${k}" title="${name}" aria-label="${name}">${txt}</button>`).join("")}
        </div>
      </div>
      <div class="k-spoils">${speciality(c.resource)} included below</div>
      <div class="town-yields"><span>${FOCUS[c.focus]} · <time data-time="${w.clock+SHIFT}"></time></span>${yields(income)}</div>
      ${group!=="tech"?`<button class="discover" data-group="tech">${c.study?"Researching "+research(c,c.school).name:c.school?SCHOOLS[c.school].name+" · "+c.rank+" of 3 discoveries":"Choose your city’s specialty"} <span>Technology ›</span></button>`:""}
      <div class="work-ledger">
        <div class="overline">${icon("vale")} Town works ${first?"<small>Automatic</small>":""}</div>
        ${first?`<div class="work-first"><strong>${WORKS[first.id][0]} · Level ${first.rank}</strong>
           <time data-time="${w.clock+SHIFT*first.shifts}"></time></div>
           <progress value="${first.done}" max="${first.need}"></progress>
           <span class="next-up">${WORKS[first.id][1]}</span>
           <div class="pipeline">${forecast.slice(1).map(job=>`<span>${icon("next")} ${WORKS[job.id][0]} ${job.rank}</span>`).join("")}</div>`:
           `<b>Both paths complete</b><p class="hint">Choose another development path to expand this town further.</p>`}
        ${last?`<small>Completed · ${WORKS[last.id][0]} ${last.rank}</small>`:""}
      </div>
    </div>
    <aside class="policies">
      ${choose("data-group",groups,group)}
      ${settings()}
      ${group==="paths"?`<div class="overline">Building pace</div>${choose("data-item",POLICY,c.policy)}
      <p class="hint">Reinvest 10 gold and 10 timber from each shift to double construction speed. Changing plans keeps work in progress.</p>`:""}
      ${group==="defence"?`<div class="defence-summary"><b>${guards} guards · ${days} days of food</b><br>${site.guards[1][1]} archers · ${b.walls===2?"Double wall":"Single wall"} · Gate ${b.gate+1}</div>`:""}
      ${group==="tech"?"":`<div class="overline">${group==="defence"?"Defences":"Buildings"}</div>
      <div class="facility-grid">${facilities.map(k=>`<span title="${WORKS[k][1]}">${WORKS[k][0]} <b>${b[k]?"Lv "+b[k]:"—"}</b></span>`).join("")}</div>`}
    </aside>
  </div>`;
}

function technology(w,c,money,icon) {
  const cost=price=>Object.entries(price).map(([k,n])=>money(k,n)).join("");
  const keys=c.school?[c.school]:Object.keys(SCHOOLS);
  return `<p class="hint">${c.school?"Research continues while your builders work. The city keeps its discoveries if conquered.":"Choose one permanent specialty for this city. Each discovery adds buildings and unlocks a local advantage. You pay once per tier."}</p>
    <div class="schools">${keys.map(key=>{
      const school=SCHOOLS[key],job=research(c,key),need=job?shortages(w.stock,job.cost):[];
      return `<article class="school ${key}"><header>${icon(({exchange:"vale",forge:"swords",stud:"campaign"})[key])}
          <div><b>${school.name}</b><small>${school.landmark}</small></div><span>${c.rank||0} / 3</span></header>
        <button class="look" data-tour="${key}">Preview completed district ↗</button>
        <ol>${school.steps.map(([name,benefit,price],i)=>{
          const learned=c.rank>i,active=job?.tier===i+1;
          return `<li class="${learned?"learned":active?"current":""}"><span>${learned?"✓":i+1}</span><div>
            <b>${name}</b><small>${benefit}</small>
            ${active&&c.study?`<progress value="${job.need-c.study.left}" max="${job.need}"></progress> <time data-time="${w.clock+SHIFT*c.study.left}"></time>`:""}
            ${!active&&!learned?`<small>Hall ${i+1} · ${cost(price)}</small>`:""}
          </div></li>`;
        }).join("")}</ol>
        ${!job?'<div class="school-complete">All discoveries complete</div>':c.study?"":`
        <div class="tuition">${cost(job.cost)}<span>${job.need*5} min</span></div>
        <button data-item="research-${key}" ${job.locked||need.length?"disabled":""}>${job.locked||(c.school?"Research "+job.name:"Found "+school.landmark)}</button>
        ${need.map(k=>`<button class="k-find" data-resource="${k}">Find ${job.cost[k]-w.stock[k]} ${k} ›</button>`).join("")}`}
      </article>`;
    }).join("")}</div>`;
}
