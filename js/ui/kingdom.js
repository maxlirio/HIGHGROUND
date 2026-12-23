import { townView } from "./town-view.js";
import { icon } from "./insignia.js";
import { WORKS, TROOPS, MACHINES, RES, FOCUS, SHIFT, output, offer, garrison, FIELD_LIMIT, ENGINE_LIMIT, countCrew, provisions } from "../sim/kingdom.js";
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
    ${w.cities.map((c,i)=>`<g role="button" tabindex="0" data-city="${i}" transform="translate(${pos[i]})">
      <title>${esc(c.name)} · ${esc(w.crowns[c.owner].name)}${c.capital?" · Protected capital":""}</title>
      ${missions.some(m=>m.target===i)?'<circle r="23" stroke="#83361d" stroke-width="2" fill="#f6eac9"/>':""}
      <path d="M-14 10V-8H-9V-3H-6V-14H6V-3H9V-8H14V10H4V4Q0-1-4 4V10Z" stroke="#342919" stroke-width="2" fill="${colors[c.owner]}"/>
      ${c.capital?`<image href="${w.crowns[c.owner].flag}" x="-10" y="-23" width="20" height="25"/>`:""}
      <text text-anchor="middle" y="31" fill="#22190e" stroke="#e4ca97" stroke-width="4" paint-order="stroke" font-weight="bold" font-size="15">${esc(c.name)}</text>
    </g>`).join("")}
  </svg>`;
}


const KIT={...TROOPS,...MACHINES};
const tabs={town:"My towns",army:"Army & siege",war:"War map"};
const modes={attack:"Sieges",raid:"Raids",defend:"Defence"};
const currency={gold:"Gold",grain:"Grain",timber:"Timber"};
const art={
  gold:'<ellipse cx="12" cy="12" rx="9" ry="9" fill="#d49a30" stroke="#ffdc7e"/><path d="M12 5l5 7-5 7-5-7Z" fill="#ffe39a"/>',
  grain:'<path stroke="#e2b85e" fill="#eac56b" d="M12 22V5M12 18Q4 18 4 12Q12 12 12 18M12 18Q20 18 20 12Q12 12 12 18M12 11Q6 11 5 5Q12 6 12 11M12 11Q18 11 19 5Q12 6 12 11M12 7Q8 3 12 1Q16 3 12 7"/>',
  timber:'<path d="M3 12 14 3Q21 2 21 10L10 20Z" fill="#ad683c" stroke="#efc68f"/><ellipse cx="7" cy="16" rx="4" ry="5" transform="rotate(-40 7 16)" stroke="#754026" fill="#f2c386"/><path stroke="#7e4d30" d="M9 13 19 5M11 17 21 8"/>'
};
const money=(k,n)=>`<span class="k-money" title="${currency[k]}"><svg viewBox="0 0 24 24" aria-label="${currency[k]}" role="img">${art[k]}</svg>${n}</span>`;
const price=cost=>RES.filter(k=>cost[k]).map(k=>money(k,cost[k])).join("");
const clock=ms=>{const n=Math.max(0,Math.ceil(ms/1000));return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");};
const sum=obj=>Object.values(obj).reduce((a,b)=>a+b,0);
const choose=(attr,items,value)=>`<div class="k-choose">${Object.entries(items).map(([k,name])=>`<button ${attr}="${k}" aria-pressed="${k===value}">${name}</button>`).join("")}</div>`;
function townOrders(w,c,group) {
  const choices={works:"Buildings",defence:"Defences",focus:"Production",troops:"Recruit",train:"Build engines"};
  const groups={works:Object.keys(WORKS).slice(0,6),defence:Object.keys(WORKS).slice(6),troops:Object.keys(TROOPS),train:Object.keys(MACHINES)};
  const selector=choose("data-group",Object.fromEntries(Object.entries(choices).filter(([k])=>
    ["troops","train"].includes(k)===["troops","train"].includes(group))),group);
  if(group==="focus")return selector+`<p class="hint">Direct the workers in ${c.name}. Each town adds to your shared treasury every five minutes, even while you’re away.</p>
    ${Object.entries(FOCUS).map(([k,name])=>`<button class="k-deal" data-item="${k}" aria-pressed="${k===c.focus}">
      <span><b>${name}</b><small>${k==="mixed"?"+5 of each resource":"+20 "+currency[k].toLowerCase()}</small></span>
      <span>${price(output({...c,focus:k}))}</span></button>`).join("")}`;
  return selector+`<div class="k-deals">${groups[group].map(item=>{
    const {name,detail,rank,locked,cost,batch,seconds}=offer(c,item);
    const missing=RES.filter(k=>cost[k]>w.stock[k]);
    const reason=locked||(missing.length?"Need "+missing.map(k=>(cost[k]-w.stock[k])+" "+k).join(", "):"");
    const own=w.army[item]??w.machines[item];
    const action=batch?group==="troops"?"Recruit":"Build":rank?"Upgrade":"Build";
    return `<div class="k-deal"><span><b>${batch>1?batch+" ":""}${name} ${batch?"":"<em>"+(rank?"Lv "+rank:"New")+"</em>"}</b>
      <small>${batch?own+" ready · "+seconds+"s"+(MACHINES[item]?" · Includes "+MACHINES[item][6]+" crew":""):detail}</small></span>
      <button data-item="${item}" ${reason?"disabled":""} aria-label="${action} ${name}">${reason||action}
      ${locked?"":`<span>${price(cost)}</span>`}</button></div>`;
  }).join("")}</div>`;
}
function queueHTML(w) {
  const queues=w.cities.flatMap(c=>c.owner!==w.player?[]:c.queue.map((job,i)=>`<div class="k-job">
    <span>${c.name} · ${KIT[job.item][1]} ${KIT[job.item][0]}</span>
    <progress max="${job.end-job.start}" data-start="${job.start}"></progress><time data-time="${job.end}"></time>
  </div>`));
  return queues.length?`<div class="k-queue"><small>Production queue</small>${queues.join("")}</div>`:"";
}
function towns(w,id,group) {
  const c=w.cities[id],income=output(c), recruiting=["troops","train"].includes(group);
  return `<div class="k-towns">${w.cities.map((town,i)=>town.owner===w.player?`<button data-town="${i}" aria-pressed="${i===id}">
      ${icon(town.capital?"crown":"vale")}${town.name} <small>${town.queue.length?town.queue.length+" queued":"Lv "+town.build.hall}</small></button>`:"").join("")}</div>
    <div class="k-grid"><div>
      <div class="k-portrait">${townView(c.build,w.crowns[w.player].flag)}
        <a href="./?mode=siege&visit=${id}">${icon("view")}Visit in 3D</a>
      </div>
      <div class="k-caption"><h3>${c.name}</h3><span>${c.capital?"Protected capital":"Frontier town"} · ${total(garrison(c))} guards</span></div>
      ${recruiting?`<div class="k-ledger">${Object.entries({...w.army,...w.machines}).map(([k,n])=>`<span>${KIT[k][0]} <b>${n}</b></span>`).join("")}</div>`:
      `<button class="k-production" data-group="focus"><span>${FOCUS[c.focus]} · <time data-time="${w.clock+SHIFT}"></time></span>
        <span>${RES.map(k=>money(k,"+"+income[k])).join("")}</span>${icon("next")}</button>
      <p class="hint">${c.build.walls===2?"Double curtain":"Single curtain"} · ${18+15*c.build.stores} days of supplies · ${garrison(c)[1][1]} archers on the walls</p>`}
      ${queueHTML(w)}
    </div><div>${townOrders(w,c,group)}
      ${recruiting?`<p class="hint">Queue up to four orders per town. Completed troops and engines join your reserves. Choose how many to send on the war map.</p>`:""}
    </div></div>`;
}
function war(w,mode) {
  const opts=Object.fromEntries(Object.entries(modes).filter(([k])=>w.missions.some(m=>m.kind===k)));
  if(!opts[mode])mode=Object.keys(opts)[0];
  const list=w.missions.filter(m=>m.kind===mode);
  return `<div class="k-grid"><div>${chart(w,list)}
    <div class="k-key">${w.crowns.map((c,i)=>`<span class="${w.player===i?"self":""}"><i style="background:${colors[i]}"></i>${crest(c,20)}
      <span>${esc(c.name)}${w.player===i?" (you)":""}</span><b>${w.cities.filter(city=>city.owner===i).length}</b></span>`).join("")}</div>
    <p class="hint">Select a town on the shared map. Bannered capitals can be raided but never captured.</p>
    </div><div class="k-orders">${w.active?"<h3>Army in the field</h3>":choose("data-kind",opts,mode)}
      ${list.map(m=>`<button class="mode" data-mission="${w.missions.indexOf(m)}">${crest(w.crowns[m.foe],30)}<span>
        <small>${esc(w.crowns[m.foe].name)} · ${total(m.enemy)} ${m.kind==="attack"?"guards":"enemies"}</small>
        <b>${w.active?"Resume · ":""}${esc(m.title)}</b><span>${esc(m.brief)}</span></span>${icon("next")}</button>`).join("")}
    </div></div>`;
}
function draft(w,m) {
  let left=FIELD_LIMIT;
  const troops={},engines={};
  for(const [k,v] of Object.entries(w.army)){troops[k]=Math.min(v,left);left-=troops[k];}
  if(m.kind==="attack")for(const k of Object.keys(w.machines))engines[k]=0;
  return {troops,engines};
}
function musterView(w,m,send) {
  const at=m.site, b=at.build, opponent=w.crowns[m.foe], raid=m.kind==="raid", attack=m.kind==="attack";
  const row=([k,n])=>{
    const available=w.army[k]??w.machines[k];
    const max=Math.min(available,MACHINES[k]?ENGINE_LIMIT:FIELD_LIMIT);
    return `<div class="k-slider"><label for="q-${k}">${KIT[k][0]}</label><input type="range" data-pick="${k}" min="0" max="${max}" value="${n}" aria-label="${KIT[k][0]} quantity">
      <input type="number" id="q-${k}" min="0" max="${max}" data-pick="${k}" value="${n}"><span>/ ${available}</span></div>`;
  };
  return `<button class="k-return" data-tab="war">‹ All missions</button><div class="k-grid">
    <div><div class="k-portrait">${townView(b,w.crowns[w.cities[m.target].owner].flag)}</div>
    <div class="k-caption">${crest(opponent,30)}<h3>${esc(m.title)}</h3></div><p>${esc(m.brief)}</p>
    <p class="hint">${esc(opponent.name)} · ${total(m.enemy)} ${attack?"guards":"enemies"} · ${m.enemy.map(([k,n])=>n+" "+KIT[k][0]).join(", ")}</p>
    <p class="hint">${raid?"Field battle · Plunder up to 120 gold, 65 grain and 65 timber.":
      (b.walls===2?"Double walls":"Single wall")+" · Gate "+(1+b.gate)+" · "+at.provision+" days of food"+(attack?" · 12 ladders supplied":` · ${total(at.guards)} local guards join you`)}</p>
    </div><div class="k-dispatch">
    <div class="k-caption"><h3>Expedition</h3><button data-all>Fill ranks</button><button data-clear>Clear</button></div>
    ${Object.entries(send.troops).filter(([k])=>w.army[k]).map(row).join("")}
    ${attack?`<div class="k-caption"><h4>Siege engines</h4><button data-tab="army" data-yard>Siege yard ›</button></div>
      ${Object.entries(send.engines).filter(([k])=>w.machines[k]).map(row).join("")||'<p class="hint">No engines ready. You can still use ladders, mines or a blockade.</p>'}`:""}
    <div class="k-march"><p id="strength"></p><button data-march>March to ${at.name}</button></div>
    <p class="hint">Your lord and eight household troops join you. Survivors and intact engines return. The first 40 soldiers march for free.</p>
  </div></div>`;
}

export function council(el,signal,{login,signOut}) {
  const url=new URLSearchParams(location.search);
  let snapshot="",w, mine=Number(url.get("town")??-1), tab=url.has("warMap")?"war":"town", group="works", mode="attack";
  let busy=false, serial=0, message="", pick=null, send=null, offset=0, polling=false;
  function problem(err) {
    if(signal.aborted)return;
    if(err.status===401)return login();
    if(w&&err.status!==403) {message=err.message; draw(); return;}
    snapshot="";w=null;
    el.innerHTML=`<div class="card"><h3>War council</h3><p role="alert">${esc(err.message)}</p><button data-refresh>Try again</button> <button data-signout class="ghost">Sign out</button></div>`;
  }
  function accept(next) {
    offset=next.stamp-Date.now();delete next.stamp;
    const signature=JSON.stringify(next);if(snapshot===signature)return;
    snapshot=signature;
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
      const next=await request("state");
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
  }
  function draw() {
    const me=w.crowns[w.player], prev=w.latest;
    const keep=el.querySelector(".k-deals")?.scrollTop||0;
    el.innerHTML=`<section class="council"><header class="k-head">${crest(me,43)}
      <div><small>Turn ${w.turn} · ${w.cities.filter(c=>c.owner===w.player).length} / 12 towns</small><h2>Kingdom of ${esc(me.name)}</h2></div>
      <div class="k-stock">${RES.map(k=>money(k,w.stock[k])).join("")}</div><button data-signout class="ghost">Sign out</button></header>
      <nav class="k-tabs">${Object.entries(tabs).map(([k,v],i)=>`<button data-tab="${k}" aria-pressed="${tab===k}">${icon(["vale","swords","campaign"][i])}${v}</button>`).join("")}</nav>
      ${w.active&&!w.missions[0].site?'<p class="dispatch">Your previous field battle is saved. Finish it or <button data-cancel-old>Cancel old order</button> to choose a new siege.</p>':""}
      ${message?`<p class="dispatch" role="status">${esc(message)}</p>`:""}
      ${w.active&&tab!=="war"?`<button class="k-resume" data-mission="0">Resume · ${esc(w.missions[0].title)} · ${total(w.missions[0].own)} soldiers ${icon("next")}</button>`:
        prev&&!pick&&!message&&!w.active?`<p class="dispatch">${esc(prev.result)} · ${esc(prev.title)} · ${esc(prev.news)} ${Number(prev.dead)} lost.</p>`:""}
      ${tab==="war"?pick?musterView(w,pick,send):war(w,mode):towns(w,mine,group)}
    </section>`;
    if(keep&&el.querySelector(".k-deals"))el.querySelector(".k-deals").scrollTop=keep;
    strength();timers();
  }
  function showPage(k) {
    pick=null;send=null;message="";tab=k;group=k==="army"?"troops":"works";
  }
  function begin(i) {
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
    if("town" in d)mine=Number(d.town);
    else if("tab" in d){showPage(d.tab);if("yard" in d)group="train";}
    else if("kind" in d)mode=d.kind;
    else if("group" in d)group=d.group;
    else if("city" in d) {
      const city=Number(d.city);
      const i=w.missions.findIndex(m=>m.target===city&&m.kind===mode);
      if(i>=0)return begin(i);
      if(w.cities[city].owner===w.player){mine=city;showPage("town");}
      else if(!w.active)return begin(w.missions.findIndex(m=>m.target===city));
      else message="Finish your current expedition first.";
    } else if("item" in d) {
      const item=d.item;
      return transact("manage",{city:mine,item,sequence:w.sequence},next=>{
        message=Object.hasOwn(FOCUS,item)?FOCUS[item]+" ordered at "+w.cities[mine].name+".":
          Object.hasOwn(KIT,item)?KIT[item][0]+" added to the queue.":WORKS[item][0]+" upgraded to level "+next.cities[mine].build[item]+".";
        accept(next);
      });
    } else if("mission" in d)return begin(Number(d.mission));
    else if("march" in d)return launch(pick);
    else if("all" in d)send.troops=draft(w,pick).troops;
    else if("clear" in d)for(const part of [send.troops,send.engines])for(const k of Object.keys(part))part[k]=0;
    else return;
    draw();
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
  function reset(){serial++;polling=false;busy=false;snapshot="";w=null;mine=-1;showPage("town");el.replaceChildren();refresh();}
  addEventListener("storage",e=>{if(e.key===SESSION||e.key===null)reset();},{signal});
  addEventListener("pageshow",e=>{if(e.persisted)reset();},{signal});
  const timer=setInterval(()=>{
    if(document.hidden||!w)return;
    timers();
    const now=Date.now()+offset;
    if(now>=w.clock+SHIFT||w.cities.some(c=>c.queue?.[0]?.end<=now))refresh();
  },1000);
  const poll=setInterval(()=>{if(!document.hidden)refresh();},20000);
  window.render_game_to_text=()=>JSON.stringify(w?{tab,group,city:w.cities[mine]?.name,stock:w.stock,army:w.army,
    engines:w.machines,order:pick?.title,send,active:w.active,missions:w.missions.map(m=>m.title)}:{loading:true});
  signal.addEventListener("abort",()=>{clearInterval(timer);clearInterval(poll);el.replaceChildren();delete window.render_game_to_text;},{once:true});
  refresh();
}
