// Small staff exercises. The drawing uses two units per metre. The same heightfield
// query, standing/prone silhouettes and ambush thresholds run on the 3D field.
import { makeMap } from "./map.js";
import { enoughCover, heightOf, triggerRange } from "./fieldcraft.js";

export const tactics = { fire:"Take aim", ambush:"Ambush", prone:"Lie low", guard:"Hold fast" };
const ridge = (x,y,rx,ry,h) => ({x,y,rx,ry,h});
const grove = (x,y,r) => ({x,y,r});
const post = (name,x,y) => ({name,x,y});
const bow = (unit,goal,hint) => ({unit,goal,hint,kind:"shot",moves:["fire","prone","ambush"],glyph:"bow"});
const trap = (unit,goal,hint,ranged=false) => ({unit,goal,hint,kind:"trap",moves:ranged?["fire","ambush","prone"]:["guard","prone","ambush"],glyph:ranged?"bow":"spear",ranged});
const duck = (unit,goal,hint) => ({unit,goal,hint,kind:"hide",moves:["fire","prone","ambush"],glyph:"rifle"});
export const trials = [
  {
    name:"Stane Ford", region:"The Vale", enemy:"River guard", foe:[318,110], start:[130,326], river:true,
    hills:[ridge(245,173,58,34,4),ridge(369,230,67,43,5)], trees:[grove(506,278,46)],
    posts:[post("West bank",196,224),post("High bank",367,227),post("Pinewood",509,275)],
    steps:[bow("Longbows","Take an aimed shot at the red guard before he crosses. You need clear sight within 80 m.",
      "The western knoll blocks a low shot. Stand on the higher bank overlooking the crossing.")]
  },
  {
    name:"The Ash Road", region:"The Vale", enemy:"Outriders", foe:[485,74], start:[85,315], road:[[485,74],[335,162],[284,268],[195,337]],
    hills:[ridge(452,260,60,39,4)], trees:[grove(175,135,60),grove(307,213,49)],
    posts:[post("Old copse",176,137),post("Road bend",228,298),post("Hazel grove",291,204)],
    steps:[trap("Spearmen","Surprise the outriders on the dotted road. Your spears rush out from cover at 24 m.",
      "Check both the tree line and the distance to the road. The western trees are too far away.")]
  },
  {
    name:"Below the Skyline", region:"The Ardennes", winter:true, enemy:"Marksman", foe:[289,61], start:[105,318],
    hills:[ridge(312,175,109,25,1.25),ridge(110,100,62,38,3)],
    trees:[grove(502,110,45)],
    posts:[post("Reverse slope",329,229),post("Crest",254,174),post("Orchard wall",487,268)],
    steps:[duck("Riflemen","Stay out of the marksman’s sight through his first volley. Only a low ridge separates you.",
      "The crest is 1.25 m high. Cross behind it and lower your profile below the skyline.")]
  },
  {
    name:"The Silent Watch", region:"The Riven Marches", enemy:"Scouts", foe:[78,90], start:[499,325],
    road:[[78,90],[194,142],[300,146],[428,110],[516,132]],
    trees:[grove(138,274,56),grove(371,209,50)], hills:[ridge(260,248,65,33,4)],
    posts:[post("Birches",135,276),post("Elm hollow",376,209),post("Stone spur",261,243)],
    steps:[trap("Sylvan bows","Let the scouts ride past their first lookout. Strike unseen from the woods within 55 m of their route.",
      "Your bows reach farther than spears. Choose trees within 55 m of the later part of the route.",true)]
  },
  {
    name:"Dead Ground", region:"The Ardennes", winter:true, enemy:"Gun crew", foe:[430,73], start:[114,291],
    hills:[ridge(358,171,76,22,1.2),ridge(436,196,48,39,3.5)], trees:[grove(118,139,45)],
    posts:[post("Snowfield",200,245),post("Old quarry",434,196),post("Sunken lane",342,227)],
    steps:[duck("Riflemen","Survive the opening burst without being seen, then return an aimed shot from another position.",
      "Get below the low bank. A skyline position is the last place to wait out a burst."),
      {...bow("Riflemen","The crew is reloading. Move to a firing position with clear sight inside 80 m.","The near lip of the quarry overlooks the gun."),glyph:"rifle"}]
  },
  {
    name:"The Last Crossing", region:"The Vale", river:true, enemy:"Vanguard", foe:[306,103], start:[102,312],
    road:[[306,103],[310,176],[301,278],[376,337]],
    trees:[grove(136,234,56),grove(346,265,47)],hills:[ridge(395,202,56,34,4)],
    posts:[post("River wood",139,237),post("Alder bend",341,260),post("Watch hill",398,200)],
    steps:[trap("Spearmen","Set an ambush within 24 m of the road. Leave the high ground free for your longbows.",
      "The river wood is too far from the road. Let the column come to the alders."),
      bow("Longbows","Cover the ambush. Take an aimed shot at the red vanguard at the ford from within 80 m.",
      "Leave the spears hidden. The watch hill gives the bows a clear shot over the water.")]
  }
];

const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1])/2;
const maps = new WeakMap();
function field(q) {
  if (maps.has(q)) return maps.get(q);
  const res=301, height=new Float32Array(res*res);
  for (const {x,y,rx,ry,h} of q.hills) {
    for(let i=0;i<res;i++) for(let j=0;j<res;j++) {
      const r=((i*2-x)/rx)**2+((j*2-y)/ry)**2;
      if(r<1) height[j*res+i]=Math.max(height[j*res+i],h*(1-r));
    }
  }
  const map=makeMap({size:300,res,height});
  maps.set(q,map);
  return map;
}
// Draw the shot up to the same terrain sample that broke line of sight.
export function intercept(q,p,move) {
  const out=move==="fire", a=out?[p.x,p.y]:q.foe, b=out?q.foe:[p.x,p.y];
  let stop=null;
  field(q).los(a[0]/2,a[1]/2,2.2,b[0]/2,b[1]/2,heightOf(move),null,(x,y)=>{stop=[2*x,2*y];});
  return stop;
}
export function inspect(q,p) {
  const at=[p.x,p.y], [x,y]=q.foe, map=field(q);
  const visible = stance=>map.los(x/2,y/2,2.2,p.x/2,p.y/2,heightOf(stance));
  let closest=Infinity, point=null;
  for (let i=1;i<(q.road?.length||0);i++) {
    const [ax,ay]=q.road[i-1],[bx,by]=q.road[i], dx=bx-ax,dy=by-ay;
    const t=Math.max(0,Math.min(1,((p.x-ax)*dx+(p.y-ay)*dy)/(dx*dx+dy*dy)));
    const b=[ax+t*dx,ay+t*dy];
    if (distance(at,b)<closest) { closest=distance(at,b); point=b; }
  }
  const woods=q.trees.some(g=>distance(at,[g.x,g.y])*2+8<=g.r);
  return {range:distance(q.foe,at), cover:enoughCover(woods?0.75:0), closest, point,
    seen:visible("hold"), low:visible("prone"), shot:map.los(p.x/2,p.y/2,2.2,x/2,y/2,1.6)};
}

export function resolveTrial(q,step,p,move) {
  const read=inspect(q,p), goal=q.steps[step];
  const fail=text=>({ok:false,text}), pass=text=>({ok:true,text});
  if (move==="ambush" && !read.cover) return fail("Your formation is exposed. Lie low behind a rise or set an ambush inside a stand of trees.");
  if (goal.kind==="hide") {
    if (move==="fire") return fail("The muzzle flash gives you away. Wait for the enemy to spend their first volley.");
    if (move==="ambush" || !(move==="prone"?read.low:read.seen)) return pass("The ridge breaks their sight line. The burst passes overhead while your men hold fire.");
    return fail("They can still see you this low. Put the ridge between you and the red gun.");
  }
  if (goal.kind==="trap") {
    if (move!=="ambush") return fail(move==="prone" ? "Low is not hidden here. The patrol passes before you can rise." : "The scouts spot your line and turn back. Wait in cover until they are close.");
    if (read.closest>triggerRange(goal.ranged)) return fail("Hidden, but the patrol stays "+Math.round(read.closest)+" m away. Move closer to the dotted road.");
    return pass("They ride within "+Math.round(read.closest)+" m before they spot you. Your "+(goal.ranged?"bows open fire from cover.":"spears cut off the road."));
  }
  if (move!=="fire") return fail("Your company holds its fire. The enemy slips through before you take the shot.");
  if (!read.shot) return fail("The ridge blocks your shot. Move onto a rise with a clear view of the red banner.");
  if (read.range>80) return fail("At "+Math.round(read.range)+" m this is area fire. Close to 80 m for an aimed shot.");
  return pass("Clear sight at "+Math.round(read.range)+" m. Your first volley stops the advance.");
}
