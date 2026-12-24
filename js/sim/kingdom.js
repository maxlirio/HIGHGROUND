import {civilise,preference,project,shifts,build} from "./city.js";
import {approach,canMarch,neighbours} from "./frontier.js";
// One shared map. The host advances production from its clock and reserves an
// expedition before issuing a battle ID. Only its owner can change the orders.
const TOWNS = ["Harrow", "Westford", "Tor Knap", "Redbank", "Crake Gill", "High Fell",
  "Dunmere", "Fenwick", "Aldwick", "Oakbridge", "Greywatch", "Eastgate"];
export const SHIFT = 300000;
export const RES = ["gold","grain","timber"];
export const FOCUS = {mixed:"Balanced",gold:"Trade",grain:"Harvest",timber:"Logging"};
export const TROOPS = {
  spearmen:["Spearmen",32,60,35,0,20],
  archers:["Longbowmen",20,65,20,20,30],
  menatarms:["Men-at-arms",16,110,35,0,45],
  crossbow:["Crossbowmen",16,90,20,30,40],
  knights:["Knights",8,150,50,0,60]
};
export const MACHINES = {
  ram:["Covered ram",1,65,0,65,45,14],
  mangonel:["Mangonel",1,90,0,85,60,16],
  trebuchet:["Trebuchet",1,130,0,130,90,16],
  siege_tower:["Siege tower",1,115,0,145,90,18]
};
// Name, benefit, base gold, base timber, maximum rank
export const WORKS = {
  hall:["Town hall","Unlock higher ranks and increase tax income",150,105,3],
  mill:["Mill","Gather 10 more grain each shift",50,35,3],
  lumber:["Woodcutters","Cut 9 more timber each shift",45,30,3],
  market:["Market","Collect 12 more gold each shift",65,40,3],
  barracks:["Barracks","Unlock crossbows at II and knights at III. Train faster",90,65,3],
  workshop:["Siege yard","Build rams and mangonels. At II add towers and trebuchets",100,85,2],
  walls:["Stone walls","Strengthen the curtain. At II build a second ring",125,110,2],
  gate:["Gatehouse","Reinforce the gates and station 10 more guards",70,55,2],
  bows:["Watchtowers","Add a tower pair and 12 archers on the walls",85,80,2],
  stores:["Granary","Store 15 more days of food and 5 more grain per shift",65,55,2]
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
  })),cities:TOWNS.slice(0,2*roster.length).map((name,i)=>({
    name,owner:i>>1,capital:i%2===0,revision:0,level:i%2?0:1,grain:30,levy:i%2?35:55
  }))},now);
}

// Keep the existing roster, ownership, history and any battle already in flight.
// Old field orders finish under their original rules without debiting the new army.
export function upgradeWorld(w,now) {
  if (w.version===3) return w;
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
  return w;
}
export function output(c) {
  const b=c.build, base={gold:12+6*b.hall+12*b.market,grain:10+10*b.mill+5*b.stores,timber:10+9*b.lumber};
  if(c.focus!=="mixed") base[c.focus]+=20;
  else for(const k of RES)base[k]+=5;
  if(c.path==="guilds")base.gold+=10;
  if(c.path==="farms")base.grain+=10;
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
      const n=job?Math.min(left,shifts(c,job)):left;
      credit(r,c,n);
      if(job)build(c,job,n);
      left-=n;
    }
    while(c.queue.length && c.queue[0].end<=now) {
      const {item}=c.queue.shift();
      (Object.hasOwn(TROOPS,item)?r.army:r.machines)[item]+=kit[item][1];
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
  const seconds=Math.round(time*(c.path==="crafts"?.75:1)/(1+.25*Math.max(0,c.build[facility]-1)));
  const locked=c.build[facility]<rank?WORKS[facility][0]+" "+rank+" needed":c.queue.length>=4?"Queue full":"";
  return {name,batch,seconds,locked,cost:{gold,grain,timber}};
}
function owned(w,p,city) {
  return Number.isInteger(city)&&w.cities[city]?.owner===p?w.cities[city]:null;
}
export function manage(w,p,{city,item}) {
  const c=owned(w,p,city);
  if(!c||typeof item!=="string")return "Select a town you own.";
  if(Object.hasOwn(FOCUS,item))c.focus=item;
  else if(!preference(c,item))return "Choose a development path, defence or production policy.";
  w.rulers[p].sequence++;
  return null;
}
export function recruit(w,p,{city,item},now) {
  const c=owned(w,p,city),r=w.rulers[p];
  if(!c||typeof item!=="string")return "Select a town you own.";
  const deal=offer(c,item);
  if(!deal||deal.locked)return deal?.locked||"Unknown order.";
  if(RES.some(k=>r.stock[k]<deal.cost[k]))return "Your treasury cannot cover this order.";
  for(const k of RES)r.stock[k]-=deal.cost[k];
  const start=c.queue.at(-1)?.end||now;
  c.queue.push({item,start,end:start+deal.seconds*1000,cost:deal.cost});
  r.sequence++;
  return null;
}

export function garrison(c) {
  const b=c.build;
  return [["spearmen",16+Math.floor(c.levy/5)+10*b.gate+(c.defence==="bastion"?12:0)],["archers",10+12*b.bows+(c.defence==="sentries"?8:0)],["menatarms",4+4*b.barracks]];
}
export function settlement(c) {
  return {name:c.name,capital:c.capital,build:{...c.build},provision:10+9*c.build.stores+(c.defence==="larder"?10:0),guards:garrison(c)};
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
    const target=w.cities.indexOf(town),enemyRuler=w.rulers[foe],site=settlement(town);
    const title={attack:"Take ",raid:"Raid ",defend:"Defend "}[kind]+town.name;
    const brief={attack:"Take the keep or force the garrison to yield.",raid:"Break the field army or hold their line for 20 seconds. Win supplies without taking land.",defend:"Hold your town until the attackers withdraw."}[kind];
    const enemy=kind==="defend"?[["spearmen",130],["menatarms",48],["archers",52]]:
      kind==="raid"?[["spearmen",town.levy+24],["archers",32],["menatarms",16]]:site.guards;
    const key=[p,turn,kind,foe,target,town.revision].join("-");
    missions.push({key,kind,site,foe,target,title,brief,from:approach(w,kind==="defend"?foe:p,target),own:reserve(r.army),enemy,player:p,turn,revision:town.revision,
      names:[r.name,enemyRuler.name],banners:[r.banner,enemyRuler.banner]});
  }
  if(turn%3===0) {
    const fronts=lands(w,p).filter(c=>neighbours(w,w.cities.indexOf(c)).some(i=>w.cities[i].owner!==p));
    const town=fronts.find(c=>!c.capital)||fronts[0];
    if(town) {
      const enemies=neighbours(w,w.cities.indexOf(town)).map(i=>w.cities[i].owner).filter(i=>i!==p);
      add("defend",town,enemies[(turn/3-1)%enemies.length]);
    }
  }
  const targets=w.cities.filter((c,i)=>canMarch(w,p,i));
  for(const c of targets)if(!c.capital)add("attack",c);
  for(const c of targets)add("raid",c);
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
      const booty=RES.map(k=>{
        const n=Math.min(from.stock[k],k==="gold"?120:65,Math.max(0,9999-r.stock[k]));
        from.stock[k]-=n; r.stock[k]+=n;
        return n+" "+k;
      });
      c.levy=Math.max(20,c.levy-12);
      news="Seized "+booty.join(", ")+".";
    } else if(!c.capital&&((defend&&lost)||(m.kind==="attack"&&won))) {
      const prev=w.rulers[c.owner];
      for(const job of c.queue)for(const k of RES)prev.stock[k]+=job.cost[k];
      c.queue=[]; c.focus="mixed"; civilise(c); c.owner=defend?m.foe:p; c.revision++;
      c.levy=Math.max(20,Math.floor(c.levy/2));
      news=c.name+" now flies the colours of "+w.rulers[c.owner].name+".";
    }
    for(const town of lands(w,p))credit(r,town,won?2:1);
  }
  r.log.unshift({turn:r.turn,result:changed?"Orders superseded":won?"Victory":lost?"Defeat":"Draw",
    title:m.title,news,dead:changed?0:casualties[0]});
  r.log.length=Math.min(10,r.log.length);r.turn++;r.lastKey=key;r.active=null;
  return true;
}
