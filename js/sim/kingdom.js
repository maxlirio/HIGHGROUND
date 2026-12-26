import {civilise,preference,project,shifts,build,mastery,research} from "./city.js";
import {approach,canMarch,neighbours,FREE,TOWNS,BONUS} from "./frontier.js";
// One shared map. The host advances production from its clock and reserves an
// expedition before issuing a battle ID. Only its owner can change the orders.
export const SHIFT = 300000;
export const RES = Object.keys(BONUS);
export const FOCUS = {mixed:"Balanced",gold:"Trade",grain:"Harvest",timber:"Logging"};
export const TROOPS = {
  spearmen:["Spearmen",32,60,35,0,20],
  archers:["Longbowmen",20,65,20,20,30],
  menatarms:["Men-at-arms",16,110,35,0,45],
  crossbow:["Crossbowmen",16,90,20,30,40],
  knights:["Knights",8,150,50,0,60],
  pikemen:["Pikemen",24,78,32,30,32],
  handgunners:["Handgunners",14,130,25,25,55],
  hobelars:["Hobelars",14,95,42,0,38],
  horsearchers:["Horse archers",12,140,48,25,50]
};
export const MACHINES = {
  ram:["Covered ram",1,65,0,65,45,14],
  mangonel:["Mangonel",1,90,0,85,60,16],
  trebuchet:["Trebuchet",1,130,0,130,90,16],
  siege_tower:["Siege tower",1,115,0,145,90,18]
};
// The council describes work. Paths determine the sequence of levels.
export const WORKS = {
  hall:["Town hall","Unlock higher ranks and increase tax income"],
  mill:["Mill","Gather 10 more grain each shift"],
  lumber:["Woodcutters","Cut 9 more timber each shift"],
  market:["Market","Collect 12 more gold each shift"],
  barracks:["Barracks","Unlock crossbows at II and knights at III. Train faster"],
  workshop:["Siege yard","Build rams and mangonels. At II add towers and trebuchets"],
  walls:["Stone walls","Strengthen the curtain. At II build a second ring"],
  gate:["Gatehouse","Reinforce the gates and station 10 more guards"],
  bows:["Watchtowers","Add a tower pair and 12 archers on the walls"],
  stores:["Granary","Store 9 more days of food and 5 more grain per shift"]
};
export const lands=(w,i)=>w.cities.filter(c=>c.owner===i);
export const total=list=>list.reduce((n,[,v])=>n+v,0);
export const countCrew=train=>Object.entries(train).reduce((n,[k,v])=>n+v*MACHINES[k][6],0);
export const reserve=army=>Object.entries(army).filter(([,n])=>n>0);
const kit={...TROOPS,...MACHINES};
const startingArmy=()=>({spearmen:128,archers:56,menatarms:40,crossbow:0,knights:0});
export function found(roster,now) {
  if (roster.length<2 || roster.length>6) throw Error("Invalid kingdom roster");
  return upgradeWorld({version:2,clock:now,rulers:roster.map(({id,team,name,banner})=>({
    id,team,name,banner,turn:1,active:null,lastKey:null,log:[]
  })),cities:TOWNS.slice(0,2*roster.length).map(({name},i)=>({
    name,owner:i>>1,capital:i%2===0,revision:0,level:i%2?0:1,grain:30,levy:i%2?35:55
  }))},now);
}

// Keep the existing roster, ownership, history and any battle already in flight.
// Old field orders finish under their original rules without debiting the new army.
export function upgradeWorld(w,now) {
  if(w.version===4)return w;
  if(w.version===2)upgradeSettlements(w,now);
  if(w.version!==3)throw Error("Unknown kingdom save");
  for(const r of w.rulers)Object.assign(r.stock,{iron:8,horses:0});
  // Past shifts predate the new industries. Keep any elapsed time, queue
  // and outstanding expedition intact until the next host clock update.
  for(const [id,{name,resource}] of TOWNS.entries()) {
    const c=w.cities[id];
    if(c){c.resource=resource;continue;}
    const town={name,resource,owner:FREE,capital:false,revision:0,levy:45,focus:"mixed",queue:[],
      build:{hall:1,mill:+(resource==="grain"),lumber:+(resource==="timber"),market:+(resource==="gold"),
        barracks:1,workshop:0,walls:0,gate:0,bows:0,stores:0}};
    civilise(town);
    w.cities.push(town);
  }
  w.version=4;
  return w;
}
function upgradeSettlements(w,now) {
  if (w.version!==2) throw Error("Unknown kingdom save");
  w.version=3; w.clock=now;
  for (const [i,r] of w.rulers.entries()) {
    const own=lands(w,i);
    r.stock={gold:520,grain:240+own.reduce((n,c)=>n+c.grain,0),timber:390};
    r.army=startingArmy(); r.machines={ram:0,mangonel:0,trebuchet:0,siege_tower:0};
    r.sequence=0;
  }
  for (const c of w.cities) {
    const n=c.level;
    c.build={hall:c.capital||n>=3?2:1,mill:+(n>=1),lumber:1,market:+c.capital,barracks:n>=3?2:1,
      workshop:+c.capital,walls:+(n>=5),gate:0,bows:+(n>=3),stores:0};
    c.focus="mixed"; c.queue=[];
    c.levy=Math.min(75,Math.max(30,c.levy));
    civilise(c);
    delete c.work; delete c.level; delete c.grain;
  }
}
export function output(c) {
  const b=c.build, base={gold:12+6*b.hall+12*b.market,grain:10+10*b.mill+5*b.stores,timber:10+9*b.lumber,iron:0,horses:0};
  if(c.focus!=="mixed") base[c.focus]+=20;
  else for(const k of ["gold","grain","timber"])base[k]+=5;
  if(c.resource)base[c.resource]+=BONUS[c.resource];
  if(c.path==="guilds")base.gold+=10;
  if(c.path==="farms")base.grain+=10;
  if(mastery(c,"exchange"))base.gold+=c.rank===3?50:18;
  if(mastery(c,"forge"))base.iron+=c.resource==="iron"?5:2;
  if(mastery(c,"stud"))base.horses+=c.resource==="horses"?3:1;
  if(c.policy==="invest"&&project(c)){base.gold-=10;base.timber-=10;}
  return base;
}
function credit(r,c,n) {
  const income=output(c);
  for (const k of RES) r.stock[k]=Math.max(r.stock[k],Math.min(9999,r.stock[k]+income[k]*n));
  c.levy=Math.min(75,c.levy+n*3);
}
export function grow(w,now) {
  const ticks=Math.max(0,Math.floor((now-w.clock)/SHIFT));
  let changed=ticks>0;
  if(ticks)w.clock+=ticks*SHIFT;
  for(const c of w.cities) {
    if(c.owner===FREE)continue;
    const r=w.rulers[c.owner];
    let left=ticks;
    // Income from the previous release predates the charter. Do not spend
    // that time on upgrades the player never had a chance to choose.
    if(!c.works) {
      if(left)credit(r,c,left);
      civilise(c); changed=true; left=0;
    }
    // Catch up a long absence in one iteration per completed project.
    while(left>0) {
      const job=project(c);
      const n=Math.min(left,job?shifts(c,job):left,c.study?.left??left);
      credit(r,c,n);
      if(job)build(c,job,n);
      if(c.study && (c.study.left-=n)===0) {
        c.rank=c.study.tier;
        delete c.study;
      }
      left-=n;
    }
    while(c.queue.length && c.queue[0].end<=now) {
      const {item}=c.queue.shift();
      const stock=Object.hasOwn(TROOPS,item)?r.army:r.machines;
      stock[item]=(stock[item]||0)+kit[item][1];
      changed=true;
    }
  }
  // A lost border cuts off the expedition. Return the entire force once,
  // including its marching supplies, without touching the contested town.
  for(const [p,r] of w.rulers.entries()) {
    const m=r.active;
    if(m && invalidated(w,p,m)) {
      resolve(w,p,m.key,-1,[0,0]); changed=true;
    }
  }
  return changed;
}

export function offer(c,item) {
  if(!Object.hasOwn(kit,item))return null;
  const [name,batch,gold,grain,timber,time]=kit[item];
  const engine=Object.hasOwn(MACHINES,item), facility=engine?"workshop":"barracks";
  const rank=({trebuchet:2,siege_tower:2,crossbow:2,knights:3})[item]||1;
  const tools=engine&&mastery(c,"forge")>=2, fair=!engine&&mastery(c,"exchange")===3;
  const unlock={pikemen:["exchange",2,"Guild militia"],handgunners:["forge",3,"Black powder"],
    hobelars:["stud",2,"Light cavalry"],horsearchers:["stud",3,"Mounted archery"]}[item];
  const seconds=Math.round(time*(tools ? .5 : 1)*(c.path==="crafts" ? .75 : 1)/(1+.25*Math.max(0,c.build[facility]-1)));
  const locked=unlock&&mastery(c,unlock[0])<unlock[1]?unlock[2]+" needed":c.build[facility]<rank?WORKS[facility][0]+" "+rank+" needed":c.queue.length>=4?"Queue full":"";
  const iron=({menatarms:4,crossbow:2,knights:6,handgunners:8,pikemen:2,horsearchers:2,mangonel:3,trebuchet:8,siege_tower:5})[item]||0;
  const horses=["knights","hobelars","horsearchers"].includes(item)?Math.ceil(batch/(mastery(c,"stud")>=2?2:1)):0;
  return {name,batch,seconds,locked,cost:{gold:fair?Math.ceil(gold*.75):gold,grain,timber:tools?Math.ceil(timber*.75):timber,iron,horses}};
}
export const shortages=(stock,cost)=>RES.filter(k=>cost[k]>stock[k]);
function owned(w,p,city) {
  return Number.isInteger(city)&&w.cities[city]?.owner===p?w.cities[city]:null;
}
export function manage(w,p,{city,item}) {
  const c=owned(w,p,city);
  if(!c||typeof item!=="string")return "Select a town you own.";
  if(item.startsWith("research-")) {
    const key=item.slice(9),job=research(c,key),stock=w.rulers[p].stock;
    if(!job||job.locked)return job?.locked||"That research is unavailable here.";
    const need=shortages(stock,job.cost);
    if(need.length)return "Short by "+need.map(k=>(job.cost[k]-stock[k])+" "+k).join(", ")+".";
    for(const [k,n] of Object.entries(job.cost))stock[k]-=n;
    c.school=key;
    c.study={tier:job.tier,left:job.need};
  } else if(Object.hasOwn(FOCUS,item))c.focus=item;
  else if(!preference(c,item))return "Choose a development path, defence or production policy.";
  w.rulers[p].sequence++;
  return null;
}
export function recruit(w,p,{city,item},now) {
  const c=owned(w,p,city),r=w.rulers[p];
  if(!c||typeof item!=="string")return "Select a town you own.";
  const deal=offer(c,item);
  if(!deal||deal.locked)return deal?.locked||"Unknown order.";
  const need=shortages(r.stock,deal.cost);
  if(need.length)return "Short by "+need.map(k=>(deal.cost[k]-r.stock[k])+" "+k).join(", ")+".";
  for(const k of RES)r.stock[k]-=deal.cost[k];
  const start=c.queue.at(-1)?.end||now;
  c.queue.push({item,start,end:start+deal.seconds*1000,cost:deal.cost});
  r.sequence++;
  return null;
}

export function garrison(c) {
  const b=c.build;
  const guards=[["spearmen",16+Math.floor(c.levy/5)+10*b.gate+(c.defence==="bastion"?12:0)],["archers",10+12*b.bows+(c.defence==="sentries"?8:0)],["menatarms",4+4*b.barracks]];
  if(mastery(c,"forge")===3)guards.push(["handgunners",10]);
  if(mastery(c,"exchange")>=2)guards.push(["pikemen",12]);
  return guards;
}
export function settlement(c) {
  return {name:c.name,capital:c.capital,resource:c.resource,school:c.school,rank:c.rank||0,build:{...c.build},provision:10+(mastery(c,"stud")===3?12:0)+9*c.build.stores+(c.defence==="larder"?10:0),guards:garrison(c)};
}
export const FIELD_LIMIT=600;
export const ENGINE_LIMIT=5;
// The first forty travel on their own rations, so an empty treasury can't lock out raids.
export const provisions=(n,crew=0)=>Math.max(0,Math.ceil((n+crew-40)/5));
export function orders(w,p) {
  const r=w.rulers[p], {turn,active}=r;
  if(active)return [active];
  const missions=[];

  function add(kind,town,foe=town.owner) {
    const target=w.cities.indexOf(town),enemyRuler=foe===FREE?{name:town.name+" Guard",banner:5}:w.rulers[foe],site=settlement(town);
    const title={attack:"Take ",raid:"Raid ",defend:"Defend "}[kind]+town.name;
    const brief={attack:"Take the keep or force the garrison to yield.",raid:"Break the field army or hold their line for 20 seconds. Win supplies without taking land.",defend:"Hold your town until the attackers withdraw."}[kind];
    const enemy=kind==="defend"?[["spearmen",130],["menatarms",48],["archers",52]]:
      kind==="raid"?[["spearmen",town.levy+24],["archers",32],["menatarms",16]]:site.guards;
    const key=[p,turn,kind,foe,target,town.revision].join("-");
    missions.push({key,kind,site,foe,target,title,brief,from:approach(w,kind==="defend"?foe:p,target),own:reserve(r.army),enemy,player:p,turn,revision:town.revision,
      names:[r.name,enemyRuler.name],banners:[r.banner,enemyRuler.banner]});
  }
  if(turn%3===0) {
    const rivals=c=>neighbours(w,w.cities.indexOf(c)).map(i=>w.cities[i].owner).filter(i=>i!==p&&i!==FREE);
    const fronts=lands(w,p).filter(c=>rivals(c).length);
    const town=fronts.find(c=>!c.capital)||fronts[0];
    if(town) {
      const enemies=rivals(town);
      add("defend",town,enemies[(turn/3-1)%enemies.length]);
    }
  }
  const targets=w.cities.filter((c,i)=>canMarch(w,p,i));
  for(const c of targets)if(!c.capital)add("attack",c);
  for(const c of targets)if(c.owner!==FREE)add("raid",c);
  return missions;
}
export function muster(w,p,key,battleId,dispatch) {
  const r=w.rulers[p];
  if(r.active)return r.active.key===key?r.active:null;
  const choice=orders(w,p).find(m=>m.key===key);
  if(!choice)return null;
  const troops=dispatch?.troops??(dispatch?null:r.army), engines=dispatch?.engines??{};
  const valid=(list,stock)=>list&&typeof list==="object"&&!Array.isArray(list)&&
    Object.entries(list).every(([k,n])=>Object.hasOwn(stock,k)&&Number.isSafeInteger(n)&&n>=0&&n<=stock[k]);
  if(!valid(troops,r.army)||!valid(engines,r.machines))return null;
  const own=reserve(troops),train=Object.fromEntries(reserve(engines));
  if(total(own)<20||total(own)>FIELD_LIMIT||total(reserve(train))>ENGINE_LIMIT)return null;
  if(choice.kind!=="attack"&&Object.keys(train).length)return null;
  const grain=provisions(total(own),countCrew(train));
  if(r.stock.grain<grain)return null;
  r.stock.grain-=grain;
  for(const [k,n] of own) r.army[k]-=n;
  for(const [k,n] of Object.entries(train))r.machines[k]-=n;
  return r.active={...choice,key:battleId,own,train,grain};
}
function invalidated(w,p,m) {
  const c=w.cities[m.target];
  return c.revision!==m.revision || !canMarch(w,m.kind==="defend"?m.foe:p,m.target);
}
export function resolve(w,p,key,winner,casualties,lostEngines={},fallen=null) {
  const r=w.rulers[p],m=r.active;
  if(!m||m.key!==key||![0,1,-1].includes(winner))return false;
  const c=w.cities[m.target],defend=m.kind==="defend",won=winner===0,lost=winner===1;
  const changed=invalidated(w,p,m);
  let news=c.name+" held.";
  if(m.site) {
    // Return survivors, never the entire army on top of unspent reserves.
    let left=Math.min(total(m.own),casualties[0]);
    for(const [k,n] of m.own) {
      const dead=changed?0:fallen?(fallen[k]||0):Math.min(n,left);
      r.army[k]+=n-dead; left-=dead;
    }
    for(const [k,n] of Object.entries(m.train))r.machines[k]+=n-(changed?0:lostEngines[k]||0);
  }
  if(changed){
    r.stock.grain+=m.grain||0;
    news="The frontier changed. Your expedition returned intact.";
  }
  else {
    c.levy=Math.max(20,c.levy-Math.floor(casualties[defend?0:1]/2));
    if(m.kind==="raid"&&won) {
      const from=w.rulers[m.foe];
      const booty=["gold","grain","timber"].map(k=>{
        const n=Math.min(from.stock[k],k==="gold"?120:65,Math.max(0,9999-r.stock[k]));
        from.stock[k]-=n; r.stock[k]+=n;
        return n+" "+k;
      });
      c.levy=Math.max(20,c.levy-12);
      news="Seized "+booty.join(", ")+".";
    } else if(!c.capital&&((defend&&lost)||(m.kind==="attack"&&won))) {
      const prev=w.rulers[c.owner];
      for(const job of c.queue)for(const k of RES)prev.stock[k]+=job.cost[k]??0;
      c.queue=[]; c.focus="mixed"; civilise(c); c.owner=defend?m.foe:p; c.revision++;
      c.levy=Math.max(20,Math.floor(c.levy/2));
      news=c.name+" now flies the colours of "+w.rulers[c.owner].name+".";
      if(c.owner===p)news+=" +"+BONUS[c.resource]+" "+c.resource+" every 5 min.";
    }
    // A capture pays the first shipment immediately. Other towns run on
    // the host clock, so fighting elsewhere cannot farm the whole kingdom.
    if(m.kind==="attack"&&won)credit(r,c,1);
  }
  r.log.unshift({turn:r.turn,result:changed?"Orders superseded":won?"Victory":lost?"Defeat":"Draw",
    title:m.title,news,dead:changed?0:casualties[0]});
  r.log.length=Math.min(10,r.log.length);r.turn++;r.lastKey=key;r.active=null;
  return true;
}
