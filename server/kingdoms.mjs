// Mounted by the private host alongside its existing account routes.
// Validate every expedition against its owner's reserves.
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { found,grow,orders,muster,resolve,upgradeWorld,manage,recruit,countCrew } from "../js/sim/kingdom.js";

import {TOWNS} from "../js/sim/frontier.js";

const fields={
  state:["s"], battles:["s"], recruit:["s","city","item","sequence"], manage:["s","city","item","sequence"], muster:["s","key","troops","engines"],
  active:["s","key"], cancelLegacy:["s","key"], result:["s","key","winner","losses","lostEngines","fallen","how"]
};
const count=army=>army.reduce((n,row)=>n+row[1],0);
const failure=(status,error)=>[status,{ok:false,error}];
const success=value=>[200,{ok:true,...value}];

export function makeKingdoms({dir, accounts, now=Date.now, seats=6}) {
  const save=v=>path.join(dir,"kingdoms-v"+v+".json");
  const file=save(4);
  function persist(next) {
    const tmp=file+".tmp";
    fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});
    if (fs.existsSync(file)) fs.copyFileSync(file,file+".previous");
    fs.renameSync(tmp,file);
  }
  let world;
  const version=[4,3,2].find(v=>fs.existsSync(save(v)));
  if (version) {
    world=JSON.parse(fs.readFileSync(save(version),"utf8"));
    if (world.version!==version || world.rulers?.length!==seats || world.cities?.length!==(version===4?TOWNS.length:2*seats))
      throw Error("Incompatible Kingdoms save");
    if(version!==4) persist(upgradeWorld(world,now()));
  } else {
    // Pin the original owners once. Reassigning a hold or reusing a name does not transfer access.
    const roster=Array.from({length:seats},(_,i)=>accounts.ownerOf(i));
    if (roster.some(a=>!a?.id || !a.name || !Number.isInteger(a.banner)) || new Set(roster.map(a=>a.id)).size!==seats)
      throw Error("Missing original kingdom owners");
    world=found(roster,now());
    persist(world);
  }
  function request(action,body) {
    if (!Object.hasOwn(fields,action)) return failure(404,"Unknown action.");
    const acc=accounts.session(body?.s)?.acc;
    if (!acc) return failure(401,"Sign in with your original HIGHGROUND account.");
    const player=world.rulers.findIndex(r=>r.id===acc.id && r.team===acc.team);
    if (player<0 || accounts.ownerOf(acc.team)?.id!==acc.id)
      return failure(403,"This account has no kingdom in the original war.");
    if (Object.keys(body).some(k=>!fields[action].includes(k)) ||
        (!["state","battles","manage","recruit"].includes(action) && (typeof body.key!=="string" || !body.key || body.key.length>100)))
      return failure(400,"Invalid order.");
    // The transaction has no asynchronous gap. Commit only after the file swap succeeds.
    const w=structuredClone(world), me=w.rulers[player];
    const stamp=now(),changed=grow(w,stamp);
    const commit=()=>{persist(w);world=w;};
    const stale=()=>failure(409,"Those orders are no longer active. Return to your council.");
    if(action==="manage"||action==="recruit") {
      if(body.sequence!==me.sequence)return stale();
      const issue=(action==="manage"?manage:recruit)(w,player,body,stamp);
      if(issue)return failure(400,issue);
    }
    if (["state","battles","manage","recruit"].includes(action)) {
      if (changed||action==="manage"||action==="recruit") commit();
      return success({player,stamp,clock:w.clock,stock:me.stock,army:me.army,machines:me.machines,sequence:me.sequence,
        turn:me.turn,latest:me.log[0]||null,active:!!me.active,
        crowns:w.rulers.map(({name,banner})=>({name,banner})),
        cities:w.cities.map(c=>c.owner===player?c:{name:c.name,owner:c.owner,capital:c.capital,resource:c.resource}),
        ...(action==="battles"?{missions:orders(w,player)}:{})});
    }
    if (changed && world.rulers[player].active && !me.active) { commit(); return stale(); }
    if(action==="cancelLegacy") {
      if(!me.active||me.active.key!==body.key||me.active.site)return stale();
      me.active=null;
      commit();
      return success({cancelled:true});
    }
    if (action==="active") return me.active?.key===body.key ? success({mission:me.active}) : stale();
    if (action==="muster") {
      if (me.active) return me.active.key===body.key ? success({key:me.active.key}) : stale();
      const mission=muster(w,player,body.key,randomUUID(),{troops:body.troops,engines:body.engines});
      if (!mission) return stale();
      commit();
      return success({key:mission.key});
    }
    if (me.lastKey===body.key) return success({recorded:true});
    if (me.active?.key!==body.key) return stale();
    const {winner,losses,lostEngines={},fallen,how}=body, m=me.active;
    const siege=m.site&&m.kind!=="raid";
    const bound=[count(m.own)+(siege?(m.kind==="attack"?countCrew(m.train):count(m.site.guards)):0)+9,
      count(m.enemy)+(siege&&m.kind==="defend"?60:0)+9];
    const valid=(obj,stock)=>obj&&typeof obj==="object"&&!Array.isArray(obj)&&
      Object.entries(obj).every(([k,n])=>Object.hasOwn(stock,k)&&Number.isSafeInteger(n)&&n>=0&&n<=stock[k]);
    if (![0,1,-1].includes(winner) || !Array.isArray(losses) || losses.length!==2 ||
        !losses.every((n,i)=>Number.isSafeInteger(n)&&n>=0&&n<=bound[i]) ||
        !valid(lostEngines,m.train||{}) ||
        (fallen!==undefined&&(!valid(fallen,Object.fromEntries(m.own))||Object.values(fallen).reduce((a,b)=>a+b,0)>losses[0])))
      return failure(400,"Invalid battle report.");
    if(siege) {
      const took=["taken","terms","starved"].includes(how);
      if(![0,1].includes(winner)||(!took&&!["abandoned","relieved"].includes(how))||took!==(winner===(m.kind==="attack"?0:1)))
        return failure(400,"A confirmed siege outcome is required.");
    }
    if (!resolve(w,player,body.key,winner,losses,lostEngines,fallen)) return stale();
    commit();
    return success({recorded:true});
  }
  return function route(req,res,url) {
    if (!url.pathname.startsWith("/kingdoms/")) return false;
    const reply=(status,data)=>{
      res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});
      res.end(JSON.stringify(data));
    };
    const fail=(status,text)=>reply(...failure(status,text));
    if (req.method!=="POST") {fail(405,"Use POST.");return true;}
    if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"]||"")) {
      fail(415,"Use JSON.");return true;
    }
    const chunks=[];
    let bytes=0;
    req.on("data",chunk=>{bytes+=chunk.length;if(bytes<=4096) chunks.push(chunk);});
    req.on("end",()=>{
      if (bytes>4096) return fail(413,"Request too large.");
      let body;
      try {body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}
      catch {return fail(400,"Invalid JSON.");}
      try {reply(...request(url.pathname.slice("/kingdoms/".length),body));}
      catch {fail(503,"The council could not save your orders. Try again.");}
    });
    return true;
  };
}
