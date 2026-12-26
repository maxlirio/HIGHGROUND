// The same piece of the Vale and the same building plan for both sides of a siege.
// The last coordinate is the approach to the gate in sixteenths of a turn.
import { placeBuilding } from "./economy.js";
import { headcount } from "./siege-war.js";
import { fortress } from "./fortress.js";
const SITES=[
  [560,1240,6],[880,1680,9],[3360,2680,0],[2720,2720,5],[560,2640,15],[1640,2640,7],
  [3280,520,12],[2720,520,12],[1640,3480,9],[1800,2080,14],[1640,1040,1],[2200,1640,6],
  [460,1660,13],[3380,3500,5],[2700,3180,13],[2980,3460,5],[2180,3540,3],[2060,2460,13],
  [460,860,4],[3100,1580,6],[660,2020,11],[2460,2060,7],[460,460,12],[3460,1340,6],
  [860,540,10],[3100,900,13],[940,1060,8],[1660,1460,13],[2580,1500,7],[2020,1260,8],
  [1260,2900,7],[980,2580,7],[860,3060,15],[2260,2900,15],[3100,3060,5],[2900,1940,13]
];
export const castleType = site => site.build.walls === 2 ? "concentric" : "hill";
export function townSiege(m) {
  const {site:s,kind}=m, [x,y,f]=SITES[m.target], defend=kind!=="attack";
  if(kind!=="attack"&&kind!=="defend")throw Error("A siege requires a battle order.");
  // Put the expedition first so we can distinguish paid reinforcements from the town guard.
  return {name:s.name,castleName:s.name,names:m.names, town:s,
    site:{x,y,facing:f*Math.PI/8,layout:fortress(m.target,s)},castle:castleType(s),
    playerSide:defend?"defend":"attack",season:"summer",weather:"clear",provision:s.provision,
    garrison:defend?[...m.own,...s.guards]:s.guards,besiegers:defend?m.enemy:m.own,
    train:defend?{ram:1,trebuchet:1,ladders:12}:{...m.train,ladders:12},
    relief:defend||s.build.stores>0,lord:true};
}

// Forward and lateral offsets leave the gate road, ditch, paths for rams and
// the line between the battery and its target clear. Extra houses line lanes.
// All coordinates are metres forward from the keep and to the side of
// the gate road. The council and both sides in a siege consume this plan.
export function districtPlan(target,site,gateSide) {
  const b=site.build, buildings=[], mirror=target%3===0?-1:1;
  function plot(kind,forward,side,rotation=0) {
    buildings.push({kind,forward,side:side*mirror,rotation});
  }
  plot("town_hall",-16,-98);
  plot("barracks",14,99);
  if(b.barracks>=2)plot("archery_range",-15,102);
  if(b.barracks>=3||site.resource==="horses")plot("stables",-46,103);
  if(b.workshop)plot("siege_workshop",48,106);
  if(b.workshop>=2||site.resource==="iron")plot("blacksmith",72,106);
  if(b.market)plot("market",17,-99);
  if(b.market>=2)plot("weaver",44,-99);
  if(b.mill)plot("mill",-101,35);
  if(b.lumber)plot("lumber_camp",-98,-38);
  if(b.stores)plot("granary",-102,4);
  if(b.stores>=2)plot("tithe_barn",-106,64);
  if(site.capital)plot("palace",-160,0);
  else if(site.resource==="gold")plot("mint",-146,0);
  else if(site.resource==="horses")plot("stables",-149,0);
  else if(site.resource==="iron")plot("siege_workshop",-148,0);
  else if(site.resource==="grain")plot("granary",-148,0);
  else plot("lumber_camp",-148,0);
  plot("temple",-105,-71);
  // A single curtain has room for cottages along the inside of the ring road.
  if(b.walls<2)for(const flank of [-1,1])for(let n=0;n<6;n++)
    plot("house",-46+17*n,flank*(68+(target+n)%3),Math.PI/2);
  for(let n=0;n<5;n++)plot("house",-123,-51+n*15,.08*(n-2));
  for(const side of [-1,1]) {
    if(b.bows)plot("watchtower",89,side*55);
    if(b.bows>1)plot("watchtower",-85,side*69);
    const homes=Math.min(14,7+2*b.hall+b.market+b.mill+(target%3));
    for(let n=0;n<homes;n++) {
      const j=n%7,row=Math.floor(n/7);
      plot("house",-59+20*j+4*row,side*(124+row*15+(j%2)*2),side*Math.PI/2+(j%3-1)*.12);
    }
    for(let j=0;j<3+b.lumber;j++)plot("house",86+j*12,side*(77+j%2*5),Math.PI/2);
    for(let j=0;j<4;j++)plot("house",102+j*14,side*(53-j*4),.45*side);
    if(b.mill>=2)plot("house",-72,side*98);
    if(b.market>=3)plot("house",78,side*140);

  }
  const {school,rank}=site;
  if(rank) {
    // Beyond the back street, clear of the ditch and the gate approach.
    const stages={
      forge:[["blacksmith","blacksmith"],["siege_workshop","watchtower"],["university","watchtower"]],
      stud:[["stables","granary"],["lists","stables"],["archery_range","barracks"]],
      exchange:[["guildhall","weaver"],["barracks","market"],["cathedral","mint"]]
    }[school];
    // The tiltyard and minster run along a whole block of the upper town.
    const positions={forge:[-45,-77,-110],stud:[-45,-98,-155],exchange:[-45,-73,-124]}[school];
    for(let k=0;k<rank;k++){
      plot(stages[k][0],-157,positions[k]);
      plot(stages[k][1],-154,44+k*28,Math.PI);
    }
  }
  // Paint the same lanes and garden plots used by the free-building campaign.
  const lanes=[],plots=[];
  const lane=(width,...pts)=>lanes.push({width,pts});
  const box=(a,b,x,y)=>[[a,b],[x,b],[x,y],[a,y]];
  const front=b.walls===2?91:65;
  lane(10,[front-18,gateSide],[front,gateSide],[148,0],[246,5],[370,-12]);
  for(const sign of [-1,1]){
    const S=x=>sign*x;
    lane(8,[front,gateSide],[front,S(42)],[75,S(82)],[-74,S(82)],[-84,S(55)],[-84,0]);
    lane(7,[75,S(82)],[73,S(114)],[-74,S(114)],[-74,S(82)]);
    lane(6,[75,S(82)],[88,S(90)],[152,S(92)]);
    lane(7,[79,S(68)],[114,S(61)],[148,S(53)],[159,0]);
    lane(5,[0,S(81)],[0,S(114)]);
    lane(4,[-73,S(113)],[-72,S(150)],[66,S(150)],[73,S(113)]);
    lane(4,[-84,S(55)],[-106,S(55)],[-111,S(14)],[-85,0]);
    for(let j=0;j<7;j++) {
      const u=-66+j*20;
      plots.push({toft:box(u,S(118),u+17,S(133)),croft:box(u,S(153),u+17,S(172+j%3*6))});
    }
    for(let j=0;j<4;j++){
      const u=-64+j*34;
      plots.push({toft:box(u,S(87),u+29,S(106)),croft:box(u,S(66),u+29,S(77))});
    }
  }
  lane(6,[-104,55],[-134,55],[-134,-55],[-104,-55]);
  if(rank>1)for(const s of [-1,1])lane(6,[-134,s*55],[-134,s*111],[-74,s*110]);
  if(rank>=2)lane(5,[-134,mirror*-111],[-134,mirror*(school==="forge"?125:163)]);
  return {buildings,lanes,plots};
}

export function buildDistricts(w,G,m) {
  const C=G.castle, b=m.site.build, f=C.facing, cos=Math.cos(f),sin=Math.sin(f);
  const planOfFort=G.cfg.site.layout;
  for(const wall of C.sections) {
    wall.weak=wall.ring==="outer" && wall.edge===planOfFort.weak;
    wall.ground=planOfFort.ground;
    wall.thickMul=(wall.thickMul||1)*(.49+.24*b.walls)*(wall.weak?.48:1);
    if(wall.weak)wall.label+=" · old masonry";
  }
  for(const gate of C.gates) {
    const side=gate.entry==="side", inner=gate.entry==="inner";
    gate.iron=gate.entry==="road"&&planOfFort.iron;
    gate.reinforcement=(.6+.28*b.gate)*(side?.58:inner?.8:planOfFort.strength);
    gate.label=side?"the flank gate":inner?"the inner gate":"the road gate";
  }
  const gate=C.gates.find(g=>g.ring==="outer")||C.gates[0];
  const gateSide=gate?(gate.y-C.y)*cos-(gate.x-C.x)*sin:0;
  const plan=districtPlan(m.target,m.site,gateSide);
  const xy=([u,v])=>[C.x+cos*u-sin*v,C.y+sin*u+cos*v];
  G.districts=plan.buildings.map(({kind,forward,side,rotation})=>{
    const [x,y]=xy([forward,side]);
    const house=placeBuilding(w,G.def,kind,x,y,f+rotation,true);
    house.district=true;
    return house;
  });
  const lanes=plan.lanes.map(({width,pts})=>({width,pts:pts.map(xy)}));
  const plots=plan.plots.map(({toft,croft})=>({toft:toft.map(xy),croft:croft.map(xy)}));
  G.streets={id:"council",plan:{plots,lanes},built:new Set(plots.keys())};
  const remaining=Object.fromEntries(m.own);
  G.expedition=[];
  for(const u of G.units[0])for(const id of u.members) {
    if(remaining[u.arm]>0) { remaining[u.arm]--; G.expedition.push([id,u.arm]); }
  }
  G.train=(w.siege?.engines||[]).filter(e=>e.team===0&&Object.hasOwn(m.train,e.kind));
}
export function siegeReport(w,G) {
  const {winner,how}=G.outcome,fallen={},lostEngines={};
  const {lost}=headcount(w,G);
  for(const [id,k] of G.expedition)if(!w.S.alive[id]||w.S.team[id]!==0)fallen[k]=(fallen[k]||0)+1;
  for(const e of G.train)if(e.state==="burnt"||e.team!==0||e.abandoned)lostEngines[e.kind]=(lostEngines[e.kind]||0)+1;
  return {winner,how,losses:lost,lostEngines,fallen};
}
