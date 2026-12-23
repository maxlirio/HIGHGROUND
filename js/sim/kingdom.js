// The server owns the campaign. Capitals cannot change hands. A frontier town
// changes its revision whenever it changes hands, invalidating other claims to it.
export const WORKS = ["Keep", "Mill", "Barracks", "Bowyer", "Stables", "Curtain wall"];
const HOUR = 3600000;
const TOWNS = ["Harrow", "Westford", "Tor Knap", "Redbank", "Crake Gill", "High Fell",
  "Dunmere", "Fenwick", "Aldwick", "Oakbridge", "Greywatch", "Eastgate"];
const ARMS = ["archers", "menatarms", "hobelars", "billmen", "crossbow", "pikemen"];
export function found(roster, now) {
  if (roster.length < 2 || roster.length > TOWNS.length / 2) throw Error("Invalid kingdom roster");
  return { version:2, clock:now, rulers:roster.map(({id,team,name,banner})=>({
    id,team,name,banner,turn:1,active:null,lastKey:null,log:[]
  })), cities:TOWNS.slice(0,2*roster.length).map((name,i)=>({
    name,owner:i>>1,capital:i%2===0,revision:0,level:i%2?0:1,work:0,grain:30,levy:i%2?35:55
  })) };
}
export const lands = (w,side) => w.cities.filter(c=>c.owner===side);
const capacity = c => 60 + c.level * 15;
export const project = c => c.level===WORKS.length-1 ? null : WORKS[c.level+1];

function develop(w, days) {
  for (const c of w.cities) for (let d=0;d<days;d++) {
    c.grain=Math.min(130,c.grain+(c.level>=1?24:15));
    if (project(c) && c.grain>=8) {
      c.grain-=8;
      if (++c.work>=c.level+2) { c.level++; c.work=0; }
    }
    const raised=Math.min(capacity(c)-c.levy,c.level>=2?12:6,Math.floor(c.grain/2));
    c.levy+=raised;
    c.grain-=2*raised;
  }
}
export function grow(w,now) {
  const days=Math.floor((now-w.clock)/HOUR);
  if (days<=0) return;
  develop(w,Math.min(60,days));
  w.clock+=days*HOUR;
}

function force(w,side) {
  const towns=lands(w,side);
  const reserve=towns.reduce((n,c)=>n+c.levy,0);
  const level=Math.max(...towns.map(c=>c.level));
  const list=[["spearmen",32+Math.min(65,Math.floor(reserve*.35))],
    ["archers",16+Math.min(42,Math.floor(reserve*.16))+(level>=3?15:0)]];
  function add(arm,n) {
    const row=list.find(([key])=>key===arm);
    if (row) row[1]+=n; else list.push([arm,n]);
  }
  add(ARMS[side],side===0?20:10);
  if (level>=2) add("menatarms",10);
  if (level>=4) add("knights",6);
  return list;
}

export function orders(w,player) {
  const ruler=w.rulers[player], {turn,active}=ruler;
  if (active) return [active];
  const rivals=w.rulers.map((_,i)=>i).filter(i=>i!==player);
  const missions=[];
  function add(kind,foe) {
    const defend=kind==="defend", towns=lands(w,defend?player:foe);
    const town=towns.find(c=>!c.capital) || towns[0];
    if (kind==="attack" && town.capital) return;
    const target=w.cities.indexOf(town);
    const own=force(w,player),enemy=force(w,foe);
    if (town.level>=5) (defend?own:enemy).push(["levy",24]);
    const title={attack:"Take ",defend:"Defend ",raid:"Raid "}[kind]+town.name;
    const brief={
      attack:"Break their army to capture this town for your kingdom.",
      defend:town.capital?"Hold the capital for six minutes to protect its grain stores.":"Hold for six minutes to keep the town under your banner.",
      raid:"Break their line or send 20 troops beyond it for 20 seconds. Seize grain and weaken their next army."
    }[kind];
    const key=[player,turn,kind,foe,target,town.revision].join("-");
    missions.push({key,title,kind,brief,foe,target,own,enemy,player,turn,revision:town.revision,
      names:[ruler.name,w.rulers[foe].name],banners:[ruler.banner,w.rulers[foe].banner]});
  }
  if (turn%3===0) add("defend",rivals[(turn/3-1)%rivals.length]);
  else {
    for (const foe of rivals) add("attack",foe);
    add("raid",rivals[(turn-1)%rivals.length]);
  }
  return missions;
}
export function muster(w,player,key,battleId) {
  const choice=orders(w,player).find(m=>m.key===key);
  if (!choice) return null;
  return w.rulers[player].active ??= {...choice,key:battleId};
}
function losses(w,side,n) {
  for (const c of lands(w,side)) {
    const take=Math.min(c.levy,n);
    c.levy-=take; n-=take;
  }
}
export function resolve(w,player,key,winner,casualties) {
  const ruler=w.rulers[player],m=ruler.active;
  if (!m || m.key!==key || ![0,1,-1].includes(winner)) return false;
  const city=w.cities[m.target], defend=m.kind==="defend", won=winner===0, lost=winner===1;
  let news=city.name+" held.";
  const changed=city.revision!==m.revision;
  if (changed) news="The town changed hands during the battle. No further losses or transfers were applied.";
  else {
    losses(w,player,casualties[0]); losses(w,m.foe,casualties[1]);
    if ((m.kind==="raid" && won) || (defend && lost && city.capital)) {
      const grain=Math.min(60,city.grain);
      city.grain-=grain; city.levy=Math.max(0,city.levy-45);
      const home=lands(w,defend?m.foe:player).find(c=>c.capital);
      home.grain=Math.min(130,home.grain+grain);
      home.levy=Math.min(capacity(home),home.levy+20);
      news="The raid took "+grain+" grain from "+city.name+".";
    } else if (!city.capital && ((defend && lost) || (m.kind==="attack" && won))) {
      city.owner=defend?m.foe:player;
      city.revision++;
      city.levy=Math.floor(city.levy/2);
      news=city.name+" now flies the colours of "+w.rulers[city.owner].name+".";
    }
    develop(w,2);
  }
  ruler.log.unshift({turn:ruler.turn,result:changed?"Orders superseded":won?"Victory":lost?"Defeat":"Draw",
    title:m.title,news,dead:changed?0:casualties[0]});
  ruler.log.length=Math.min(10,ruler.log.length);
  ruler.turn++; ruler.lastKey=key; ruler.active=null;
  return true;
}
