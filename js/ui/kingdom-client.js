import { settlement } from "../sim/kingdom.js";
export const SESSION="hg.realm.session";
export function token() {
  try { return localStorage.getItem(SESSION); } catch { return null; }
}
export async function request(action,body={},signal) {
  const s=token();
  if (!s) throw Object.assign(Error("Sign in to your kingdom."),{status:401});
  let res,data;
  try {
    res=await fetch(new URL("./kingdoms/"+action,location.href),{
      method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
      body:JSON.stringify({...body,s}),signal:signal || AbortSignal.timeout(18000)
    });
    data=await res.json();
  } catch {
    throw Error("The council is unavailable. Open HIGHGROUND on your game server and try again.");
  }
  if (s!==token()) throw Object.assign(Error("Your account changed. Return to your council."),{status:401});
  if (!res.ok || !data.ok) throw Object.assign(Error(data.error||"Could not reach your council."),{status:res.status});
  return data;
}
export async function currentMission(key) {
  return (await request("active",{key})).mission;
}
export async function reportMission(m,rec) {
  const losses=rec.cas.map(c=>c.dead+c.captured);
  const fallen={};
  if(m.site) {
    let remaining=losses[0];
    for(const [k,n] of m.own) {
      fallen[k]=Math.min(n,remaining,rec.cas[0].byArm?.[k]?.dead||0);
      remaining-=fallen[k];
    }
    // Prisoners are counted by side in the pitched-battle recorder.
    for(const [k,n] of m.own) {
      const take=Math.min(remaining,n-fallen[k]);fallen[k]+=take;remaining-=take;
    }
  }
  const result=await request("result",{key:m.key,winner:rec.outcome.winner,losses,fallen});
  return result.recorded;
}

export async function visitTown(target) {
  const state=await request("state"), c=state.cities[target];
  if(!c||c.owner!==state.player)return null;
  const me=state.crowns[state.player];
  return {kind:"visit",target,site:settlement(c),own:[],enemy:[],train:{},
    names:[me.name,"Visitors"],banners:[me.banner,me.banner]};
}
