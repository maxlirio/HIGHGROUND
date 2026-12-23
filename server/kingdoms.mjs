// Mounted by the private host alongside its existing account routes.
// No client-supplied team, name, banner or army is accepted.
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { found,grow,orders,muster,resolve } from "../js/sim/kingdom.js";

const fields={
  state:["s"], muster:["s","key"], active:["s","key"], result:["s","key","winner","losses"]
};
const count=army=>army.reduce((n,row)=>n+row[1],0);
const failure=(status,error)=>[status,{ok:false,error}];
const success=value=>[200,{ok:true,...value}];

export function makeKingdoms({dir, accounts, now=Date.now, seats=6}) {
  const file=path.join(dir,"kingdoms-v2.json");
  function persist(next) {
    const tmp=file+".tmp";
    fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});
    if (fs.existsSync(file)) fs.copyFileSync(file,file+".previous");
    fs.renameSync(tmp,file);
  }
  let world;
  if (fs.existsSync(file)) {
    world=JSON.parse(fs.readFileSync(file,"utf8"));
    if (world.version!==2 || world.rulers?.length!==seats || world.cities?.length!==2*seats)
      throw Error("Incompatible Kingdoms save");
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
        (action!=="state" && (typeof body.key!=="string" || !body.key || body.key.length>100)))
      return failure(400,"Invalid order.");
    // The transaction has no asynchronous gap. Commit only after the file swap succeeds.
    const w=structuredClone(world), me=w.rulers[player];
    grow(w,now());
    const commit=()=>{persist(w);world=w;};
    const stale=()=>failure(409,"Those orders are no longer active. Return to your council.");
    if (action==="state") {
      if (w.clock!==world.clock) commit();
      return success({player,turn:me.turn,latest:me.log[0]||null,active:!!me.active,
        crowns:w.rulers.map(({name,banner})=>({name,banner})),
        cities:w.cities.map(c=>c.owner===player?c:{name:c.name,owner:c.owner,capital:c.capital}),
        missions:orders(w,player)});
    }
    if (action==="active") return me.active?.key===body.key ? success({mission:me.active}) : stale();
    if (action==="muster") {
      if (me.active) return me.active.key===body.key ? success({key:me.active.key}) : stale();
      const mission=muster(w,player,body.key,randomUUID());
      if (!mission) return stale();
      commit();
      return success({key:mission.key});
    }
    if (me.lastKey===body.key) return success({recorded:true});
    if (me.active?.key!==body.key) return stale();
    const {winner,losses}=body;
    if (![0,1,-1].includes(winner) || !Array.isArray(losses) || losses.length!==2 ||
        !losses.every((n,i)=>Number.isSafeInteger(n) && n>=0 && n<=count(i?me.active.enemy:me.active.own)+9))
      return failure(400,"Invalid battle report.");
    if (!resolve(w,player,body.key,winner,losses)) return stale();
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
