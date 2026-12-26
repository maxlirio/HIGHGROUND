import { survey } from "./fort-plan.js";
import { cityView } from "./city-management.js";
import { speciality, war, income } from "./atlas.js";
import { supplyRoutes } from "../sim/frontier.js";
import { SCHOOLS,PATHS,DEFENCES,POLICY,project } from "../sim/city.js";
import { icon } from "./insignia.js";
import { TROOPS, MACHINES, RES, FOCUS, SHIFT, offer, shortages, FIELD_LIMIT, ENGINE_LIMIT, countCrew, provisions } from "../sim/kingdom.js";
import { bannerById,drawBanner } from "./heraldry.js";
import { request,SESSION,token } from "./kingdom-client.js";

const esc=x=>String(x).replace(/[&<>"']/g,a=>"&#"+a.charCodeAt(0)+";");
const total=army=>army.reduce((n,[,count])=>n+count,0);
const crest=(c,size)=>`<img alt="" class="crest" width="${size}" src="${c.flag}">`;
const KIT={...TROOPS,...MACHINES};
const tabs={town:"Cities",army:"Army & siege",war:"Battles"};
const currency={gold:"Gold",grain:"Grain",timber:"Timber",iron:"Iron",horses:"Horses"};
const art={
  iron:'<path d="M2 13L7 6 18 4 22 11 17 18 6 20Z" fill="#718696" stroke="#b2cadb"/><path d="M2 13L14 11 18 4 7 6Z" fill="#d1dfeb"/><path d="M14 11L17 18 22 11 18 4Z" fill="#9eacbf"/>',
  horses:'<path fill="#de9b68" stroke="#ffe1be" d="M5 21Q11 15 10 11L5 14 2 11 9 4V1L13 4Q21 7 21 21Z"/><path fill="#643822" d="M15 5Q21 9 21 21H17Q19 11 15 5"/><circle cx="9" cy="8" r="1.2" fill="#341e15"/>',
  gold:'<ellipse cx="12" cy="12" rx="9" ry="9" fill="#d49a30" stroke="#ffdc7e"/><path d="M12 5l5 7-5 7-5-7Z" fill="#ffe39a"/>',
  grain:'<path stroke="#e2b85e" fill="#eac56b" d="M12 22V5M12 18Q4 18 4 12Q12 12 12 18M12 18Q20 18 20 12Q12 12 12 18M12 11Q6 11 5 5Q12 6 12 11M12 11Q18 11 19 5Q12 6 12 11M12 7Q8 3 12 1Q16 3 12 7"/>',
  timber:'<path d="M3 12 14 3Q21 2 21 10L10 20Z" fill="#ad683c" stroke="#efc68f"/><ellipse cx="7" cy="16" rx="4" ry="5" transform="rotate(-40 7 16)" stroke="#754026" fill="#f2c386"/><path stroke="#7e4d30" d="M9 13 19 5M11 17 21 8"/>'
};
const money=(k,n)=>`<span class="k-money" title="${currency[k]}"><svg viewBox="0 0 24 24" aria-label="${currency[k]}" role="img">${art[k]}</svg>${n}</span>`;
const price=cost=>RES.filter(k=>cost[k]).map(k=>money(k,cost[k])).join("");
const clock=ms=>{const n=Math.max(0,Math.ceil(ms/1000));return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");};
const sum=obj=>Object.values(obj).reduce((a,b)=>a+b,0);
const choose=(attr,items,value)=>`<div class="k-choose">${Object.entries(items).map(([k,name])=>`<button ${attr}="${k}" aria-pressed="${k===value}">${name}</button>`).join("")}</div>`;
function training(w,c,group) {
  const selector=choose("data-group",{troops:"Recruit",train:"Build engines"},group);
  const groups={troops:Object.keys(TROOPS),train:Object.keys(MACHINES)};
  return selector+`<div class="k-deals">${groups[group].map(item=>{
    const {name,locked,cost,batch,seconds}=offer(c,item);
    const missing=shortages(w.stock,cost);
    const reason=locked||(missing.length?"Need "+missing.map(k=>(cost[k]-w.stock[k])+" "+k).join(", "):"");
    const own=w.army[item]??w.machines[item]??0;
    const action=group==="troops"?"Recruit":"Build";
    return `<div class="k-deal"><span><b>${batch>1?batch+" ":""}${name}</b>
      <small>${own+" ready · "+seconds+"s"+(MACHINES[item]?" · Includes "+MACHINES[item][6]+" crew":"")}</small>
      ${missing.map(k=>`<button class="k-find" data-resource="${k}" data-order="${item}">Find ${cost[k]-w.stock[k]} ${k} ›</button>`).join("")}</span>
      <button data-item="${item}" ${reason?"disabled":""} aria-label="${action} ${name}">${reason||action}
      <span>${price(cost)}</span></button></div>`;
  }).join("")}</div>`;
}
function queueHTML(w) {
  const queues=w.cities.flatMap(c=>c.owner!==w.player?[]:c.queue.map((job,i)=>`<div class="k-job">
    <span>${c.name} · ${KIT[job.item][1]} ${KIT[job.item][0]}</span>
    <progress max="${job.end-job.start}" data-start="${job.start}"></progress><time data-time="${job.end}"></time>
  </div>`));
  return queues.length?`<div class="k-queue"><small>Production queue</small>${queues.join("")}</div>`:"";
}
function towns(w,id,group,army) {
  const c=w.cities[id];
  const bar=`<div class="k-towns">${w.cities.map((town,i)=>town.owner===w.player?`<button data-town="${i}" aria-pressed="${i===id}">
      ${money(town.resource,"")}${town.name} <small>${army&&town.queue.length?town.queue.length+" queued":"Lv "+town.build.hall}</small></button>`:"").join("")}</div>`;
  if(!army)return bar+cityView(w,id,group,{money,choose,icon});
  return bar+`<div class="k-grid"><div>
    <div class="k-caption"><h3>Reserves</h3><span>${sum(w.army)} soldiers · ${sum(w.machines)} engines</span></div>
    <div class="k-ledger">${Object.entries({...w.army,...w.machines}).map(([k,n])=>`<span>${KIT[k][0]} <b>${n}</b></span>`).join("")}</div>
    ${queueHTML(w)}
    <p class="hint">Each town can train four orders in sequence. Use the Royal foundry path to improve barracks and siege yards. Dispatch troops from Battles.</p>
  </div><div><div class="k-caption"><h3>${c.name}</h3><span>Barracks ${c.build.barracks} · Siege yard ${c.build.workshop}</span></div>${training(w,c,group)}</div></div>`;
}
function modelFrame(id) {
  return `<div class="town-scene dispatch-model" data-model="${id}"><span class="model-load">Preparing town…</span></div>`;
}
function draft(w,m) {
  let left=FIELD_LIMIT;
  const troops={},engines={};
  for(const [k,v] of Object.entries(w.army)){troops[k]=Math.min(v,left);left-=troops[k];}
  if(m.kind==="attack")for(const k of Object.keys(w.machines))engines[k]=0;
  return {troops,engines};
}
function musterView(w,m,send) {
  const at=m.site, b=at.build, opponent=w.crowns[m.foe]||{name:m.names[1]}, raid=m.kind==="raid", attack=m.kind==="attack";
  const row=([k,n])=>{
    const available=w.army[k]??w.machines[k];
    const max=Math.min(available,MACHINES[k]?ENGINE_LIMIT:FIELD_LIMIT);
    return `<div class="k-slider"><label for="q-${k}">${KIT[k][0]}</label><input type="range" data-pick="${k}" min="0" max="${max}" value="${n}" aria-label="${KIT[k][0]} quantity">
      <input type="number" id="q-${k}" min="0" max="${max}" data-pick="${k}" value="${n}"><span>/ ${available}</span></div>`;
  };
  return `<button class="k-return" data-tab="war">‹ All missions</button><div class="k-grid">
    <div>${modelFrame(m.target)}
    <div class="k-caption">${opponent.flag?crest(opponent,30):icon("vale")}<h3>${esc(m.title)}</h3></div><p>${esc(m.brief)}</p>
    ${attack?`<p class="k-spoils">${speciality(w.cities[m.target].resource)} · First shipment on capture</p>`:""}
    <p class="hint">${esc(opponent.name)} · ${total(m.enemy)} ${attack?"guards":"enemies"} · ${m.enemy.map(([k,n])=>n+" "+KIT[k][0]).join(", ")}</p>
    ${raid?"":survey(m.target,at)}
    <p class="hint">${raid?"Field battle · Plunder up to 120 gold, 65 grain and 65 timber.":
      (b.walls===2?"Double walls":"Single wall")+" · Gate "+(1+b.gate)+" · "+at.provision+" days of food"+(attack?" · 12 ladders supplied. Hold the innermost courtyard with 8+ fighters and a majority for 10 seconds.":` · ${total(at.guards)} local guards join you`)}</p>
    </div><div class="k-dispatch">
    <div class="k-caption"><h3>Expedition</h3><button data-all>Fill ranks</button><button data-clear>Clear</button></div>
    ${Object.entries(send.troops).filter(([k])=>w.army[k]).map(row).join("")}
    ${attack?`<div class="k-caption"><h4>Siege engines</h4><button data-tab="army" data-yard>Siege yard ›</button></div>
      ${Object.entries(send.engines).filter(([k])=>w.machines[k]).map(row).join("")||'<p class="hint">No engines ready. You can still use ladders, mines or a blockade.</p>'}`:""}
    <div class="k-march"><p id="strength"></p><button data-march>March to ${at.name}</button></div>
    <button class="k-return" data-grain data-resource="grain" hidden>Find grain on the map ›</button>
    <p class="hint">Your lord and eight household troops join you. Survivors and intact engines return. The first 40 soldiers march for free.</p>
  </div></div>`;
}

export function council(el,signal,{login,signOut}) {
  const url=new URLSearchParams(location.search);
  let snapshot="",w, mine=Number(url.get("town")??-1), tab=url.has("warMap")?"war":"town", group="paths", mode="attack";
  let busy=false, serial=0, message="", pick=null, send=null, offset=0, polling=false;
  let display,loading,tour="";
  const plan={goal:"knights",resource:"",destination:null};
  async function paint() {
    const host=el.querySelector("[data-model]");
    if(!host)return;
    const id=Number(host.dataset.model);
    const site=pick?pick.site:w.cities[id];
    try {
      loading??=import("./town-view.js").then(m=>m.townDisplay());
      display=await loading;
      if(signal.aborted||!host.isConnected)return;
      if(tour&&group==="tech"&&tab==="town"){
        display.mount(host,id,{...site,school:tour,rank:3},true);
        const label=host.querySelector(".town-name");
        label.innerHTML=`<small>Preview · ${SCHOOLS[tour].name}</small><h3>${SCHOOLS[tour].landmark}</h3><button data-tour="">Return to current city</button>`;
      }else display.mount(host,id,site);
      host.querySelector(".model-load")?.remove();
    } catch(err) {
      if(!host.isConnected)return;
      host.querySelector(".model-load").textContent="3D preview unavailable";
      console.warn("City preview",err);
    }
  }
  function problem(err) {
    if(signal.aborted)return;
    if(err.status===401)return login();
    if(w&&err.status!==403&&!(tab==="war"&&!w.missions)) {message=err.message; draw(); return;}
    snapshot="";w=null;
    el.innerHTML=`<div class="card"><h3>War council</h3><p role="alert">${esc(err.message)}</p><button data-refresh>Try again</button> <button data-signout class="ghost">Sign out</button></div>`;
  }
  function accept(next) {
    offset=next.stamp-Date.now();delete next.stamp;
    const signature=JSON.stringify(next);if(snapshot===signature)return;
    snapshot=signature;
    if(!w) {
      // A route can span several battles. Remember just the destination
      // within this tab and recalculate the roads against the live map.
      try {
        const saved=JSON.parse(sessionStorage.getItem("hg.route."+next.player));
        if(saved&&Object.hasOwn(KIT,saved.goal)&&RES.includes(saved.resource)) {
          plan.resource=saved.resource;plan.goal=saved.goal;
          plan.destination=Number.isInteger(saved.destination)?saved.destination:null;
        }
      }catch{}
    }
    w=next;
    if(w.cities[mine]?.owner!==w.player)mine=w.cities.findIndex(c=>c.owner===w.player);
    if(pick) {
      const matched=w.missions.find(m=>m.key===pick.key);
      if(!matched||w.active){pick=null;send=null;message="The orders have changed. Check the war map.";}
      else pick=matched;
    }
    for(const c of w.crowns)c.flag=drawBanner(bannerById(c.banner),64,80).toDataURL();
    draw();
  }
  async function refresh() {
    if(signal.aborted||busy||polling)return;
    if(!token())return login();
    polling=true;
    const id=++serial;
    try {
      const next=await request(tab==="war"?"battles":"state");
      if(!signal.aborted&&id===serial)accept(next);
    } catch(err){if(id===serial)problem(err);}
    finally {polling=false;}
  }
  function timers() {
    const time=Date.now()+offset;
    for(const t of el.querySelectorAll("time"))t.textContent=clock(+t.dataset.time-time);
    for(const p of el.querySelectorAll("[data-start]"))p.value=Math.max(0,time-Number(p.dataset.start));
  }
  function strength() {
    if(!pick)return;
    const n=sum(send.troops), engines=sum(send.engines),crew=countCrew(send.engines);
    const grain=provisions(n,crew);
    const issue=n<20||n>FIELD_LIMIT?`Send 20–${FIELD_LIMIT} soldiers.`:engines>ENGINE_LIMIT?"Bring up to five engines.":grain>w.stock.grain?"Short by "+(grain-w.stock.grain)+" grain. Send a smaller force.":"";
    el.querySelector("#strength").textContent=issue||`${n} soldiers${crew?" + "+crew+" crew":""} · ${sum(w.army)-n} in reserve · ${grain} grain`;
    el.querySelector("[data-march]").disabled=!!issue;
    el.querySelector("[data-grain]").hidden=grain<=w.stock.grain;
  }
  function draw() {
    const me=w.crowns[w.player], prev=w.latest, rates=income(w);
    if(tab==="war"&&w.missions&&!w.active){
      const key="hg.route."+w.player;
      if(plan.destination!==null&&w.cities[plan.destination]?.owner===w.player) {
        plan.destination=null;plan.resource=shortages(w.stock,offer(w.cities[mine],plan.goal).cost)[0]||"";
      }
      try {
        if(plan.resource)sessionStorage.setItem(key,JSON.stringify(plan));
        else sessionStorage.removeItem(key);
      }catch{}
    }
    const keep=el.querySelector(".k-deals")?.scrollTop||0;
    el.innerHTML=`<section class="council"><header class="k-head">${crest(me,43)}
      <div><small>Turn ${w.turn} · ${w.cities.filter(c=>c.owner===w.player).length} / ${w.cities.length} towns</small><h2>Kingdom of ${esc(me.name)}</h2></div>
      <div class="k-stock">${RES.map(k=>`<button data-resource="${k}" title="Find ${k} · +${rates[k]} every 5 min">
      <small>${currency[k]}</small>${money(k,w.stock[k])}<span>+${rates[k]} / 5m</span></button>`).join("")}</div><button data-signout class="ghost">Sign out</button></header>
      <nav class="k-tabs">${Object.entries(tabs).map(([k,v],i)=>`<button data-tab="${k}" aria-pressed="${tab===k}">${icon(["vale","swords","campaign"][i])}${v}</button>`).join("")}</nav>
      ${tab==="war"&&w.active&&w.missions&&!w.missions[0].site?'<p class="dispatch">Your previous field battle is saved. Finish it or <button data-cancel-old>Cancel old order</button> to choose a new siege.</p>':""}
      ${message?`<p class="dispatch" role="status">${esc(message)}</p>`:""}
      ${tab==="war"&&prev&&!pick&&!message&&!w.active?`<p class="dispatch">${esc(prev.result)} · ${esc(prev.title)} · ${esc(prev.news)} ${Number(prev.dead)} lost.</p>`:""}
      ${tab==="war"?w.missions?pick?musterView(w,pick,send):war(w,mode,plan,mine,{art,money,crest}):'<p class="hint">Checking frontier roads…</p>':towns(w,mine,group,tab==="army")}
    </section>`;
    if(keep&&el.querySelector(".k-deals"))el.querySelector(".k-deals").scrollTop=keep;
    const scroll=el.querySelector(".k-scroll");
    if(scroll) {
      const mark=scroll.querySelector(".war-map polyline")||scroll.querySelector(`[data-city="${mine}"]`);
      const bounds=mark.getBoundingClientRect(), outer=scroll.getBoundingClientRect();
      scroll.scrollLeft=bounds.left-outer.left+(bounds.width-outer.width)/2;
    }
    strength();timers();paint();
  }
  function showPage(k) {
    pick=null;send=null;message="";tab=k;group=k==="army"?"troops":"paths";
  }
  function begin(i) {
    if(tab!=="war"||!w.missions)return;
    const target=w.missions[i];
    if(!target)return;
    if(w.active)return launch(target);
    showPage("war");pick=target;send=draft(w,pick);draw();
    window.scrollTo(0,0);
  }
  async function transact(action,body,onSuccess) {
    const id=++serial;
    busy=true;el.setAttribute("aria-busy","true");
    try {
      const data=await request(action,body);
      if(signal.aborted||id!==serial)return;
      onSuccess(data);
    } catch(err) {
      if(signal.aborted||id!==serial)return;
      problem(err);
      if(err.status===409)setTimeout(refresh,100);
    } finally {busy=false;el.removeAttribute("aria-busy");}
  }
  function launch(m) {
    if(tab!=="war"||!m)return;
    const open=key=>{location.href="./?"+new URLSearchParams({mode:m.site&&m.kind!=="raid"?"siege":"battle",mission:key});};
    if(w.active)return open(m.key);
    transact("muster",{key:m.key,...send},data=>open(data.key));
  }
  el.textContent="Opening your war council…";
  el.addEventListener("click",e=>{
    if(busy)return;
    const button=e.target.closest("button,[data-city]");
    if(!button||button.disabled)return;
    const d=button.dataset;
    if("refresh" in d)return refresh();
    if("signout" in d)return signOut();
    if(!w)return;
    message="";
    if("cancelOld" in d) {
      if(confirm("Cancel the old field battle? No troops or territory will be lost."))transact("cancelLegacy",{key:w.missions[0].key},()=>setTimeout(refresh,0));
      return;
    }
    if("tour" in d) {
      tour=d.tour;
      draw();
      el.querySelector(".town-scene")?.scrollIntoView({block:"nearest"});
      return;
    }
    if("group" in d||"item" in d||"town" in d||"tab" in d||"resource" in d)tour="";
    if("viewCity" in d){display?.move(d.viewCity);return;}
    if("resource" in d) {
      plan.resource=d.resource;plan.destination=null;mode="attack";
      if(d.order)plan.goal=d.order;
      if(tab!=="war"||pick){
        showPage("war");serial++;polling=false;snapshot="";delete w.missions;
        draw();refresh();window.scrollTo(0,0);return;
      }
    }
    else if("town" in d)mine=Number(d.town);
    else if("tab" in d){
      showPage(d.tab);if("yard" in d)group="train";
      serial++;polling=false;snapshot="";delete w.missions;
      draw();refresh();return;
    }
    else if("kind" in d)mode=d.kind;
    else if("group" in d)group=d.group;
    else if("city" in d) {
      const city=Number(d.city);
      const current=w.missions.some(m=>m.kind===mode)?mode:["attack","raid","defend"].find(k=>w.missions.some(m=>m.kind===k));
      const i=w.missions.findIndex(m=>m.target===city&&m.kind===current);
      if(i>=0)return begin(i);
      if(w.cities[city].owner===w.player){mine=city;showPage("town");}
      else if(!w.active&&current==="attack"&&!w.cities[city].capital){
        const town=w.cities[city], route=supplyRoutes(w,w.player,town.resource).find(path=>path.at(-1)===city);
        if(route) {
          plan.resource=town.resource;plan.destination=city;
          message="No direct road to "+town.name+". Take "+w.cities[route[1]].name+" first.";
        } else message="No open route to "+town.name+".";
      }
      else if(!w.active)message=w.missions.some(m=>m.target===city)?"Choose the matching battle type to target this town.":"No direct road from your territory.";
      else message="Finish your current expedition first.";
    } else if("item" in d) {
      const item=d.item;
      if(button.getAttribute("aria-pressed")==="true")return;
      return transact(tab==="army"?"recruit":"manage",{city:mine,item,sequence:w.sequence},next=>{
        const choice=FOCUS[item]||PATHS[item]?.name||DEFENCES[item]?.name||POLICY[item];
        message=item.startsWith("research-")?"Research funded in "+w.cities[mine].name+".":choice?"":KIT[item][0]+" added to the queue.";
        accept(next);
      });
    } else if("mission" in d)return begin(Number(d.mission));
    else if("march" in d)return launch(pick);
    else if("all" in d)send.troops=draft(w,pick).troops;
    else if("clear" in d)for(const part of [send.troops,send.engines])for(const k of Object.keys(part))part[k]=0;
    else return;
    draw();
  },{signal});
  el.addEventListener("change",e=>{
    if(!w||busy)return;
    const d=e.target.dataset;
    if("goal" in d){
      plan.goal=e.target.value;
      plan.resource=shortages(w.stock,offer(w.cities[mine],plan.goal).cost)[0]||"";
      plan.destination=null;
    }else if("destination" in d)plan.destination=Number(e.target.value);
    else return;
    message="";draw();
    el.querySelector("goal" in d?"[data-goal]":"[data-destination]")?.focus({preventScroll:true});
  },{signal});
  el.addEventListener("input",e=>{
    const input=e.target,k=input.dataset.pick;
    if(!k||!send)return;
    const n=Math.min(+input.max,Math.max(0,Math.floor(+input.value||0)));
    (Object.hasOwn(MACHINES,k)?send.engines:send.troops)[k]=n;
    for(const field of el.querySelectorAll(`[data-pick="${k}"]`))if(field!==input||input.value!=="")field.value=n;
    strength();
  },{signal});
  el.addEventListener("focusout",e=>{
    if(e.target.dataset.pick&&e.target.value==="")e.target.value="0";
  },{signal});
  el.addEventListener("keydown",e=>{
    if(e.target.matches("[data-city]")&&["Enter"," "].includes(e.key)){e.preventDefault();e.target.dispatchEvent(new MouseEvent("click",{bubbles:true}));}
  },{signal});
  for(const event of ["pointerover","focusin"])el.addEventListener(event,e=>{
    const k=e.target.closest("[data-mission]")?.dataset.mission;
    el.querySelectorAll("[data-city]").forEach(c=>c.classList.toggle("target",k!=null&&+c.dataset.city===w.missions[k].target));
  },{signal});
  function reset(){Object.assign(plan,{goal:"knights",resource:"",destination:null});serial++;polling=false;busy=false;snapshot="";w=null;mine=-1;showPage("town");el.replaceChildren();refresh();}
  addEventListener("storage",e=>{if(e.key===SESSION||e.key===null)reset();},{signal});
  addEventListener("pageshow",e=>{if(e.persisted)reset();},{signal});
  const timer=setInterval(()=>{
    if(document.hidden||!w)return;
    timers();
    const now=Date.now()+offset;
    if(now>=w.clock+SHIFT||w.cities.some(c=>c.queue?.[0]?.end<=now))refresh();
  },1000);
  const poll=setInterval(()=>{if(!document.hidden)refresh();},20000);
  window.render_game_to_text=()=>JSON.stringify(w?{tab,group,plan,income:income(w),townCount:w.cities.length,city:w.cities[mine]?.name,stock:w.stock,army:w.army,
    engines:w.machines,order:pick?.title,send,active:w.active,development:w.cities[mine].path,defence:w.cities[mine].defence,building:project(w.cities[mine]),missions:w.missions?.map(m=>m.title)||[]}:{loading:true});
  signal.addEventListener("abort",()=>{loading?.then(d=>d.dispose()).catch(()=>{});clearInterval(timer);clearInterval(poll);el.replaceChildren();delete window.render_game_to_text;},{once:true});
  refresh();
}
