// Metres in castle.js coordinates. The first edge faces the expedition.
// Preserve each town's footprint and approaches across changes of ownership.
const plans = [
  {name:"Four Corners", pts:[[-39,27],[39,27],[39,-29],[-39,-29]],
    keep:[12,-12,20,18], side:1, ground:"earth", iron:true, strength:1.3,
    advice:"The watch guards the main crossing. The flank gate has a wooden door."},
  {name:"The Spur", pts:[[-26,35],[26,35],[35,-8],[19,-32],[0,-43],[-32,-22]],
    keep:[-5,-13,18,22], side:5, ground:"rock", strength:.75,
    advice:"The narrow end sits on bedrock. Bring axes to the lighter road gate."},
  {name:"Crown Court", pts:[[-23,33],[23,33],[40,15],[40,-14],[22,-35],[-22,-35],[-40,-14],[-40,15]],
    keep:[9,-14,21,18], ground:"earth", iron:true, strength:1.4,
    advice:"Short walls leave little room for ladders. Undermine the old masonry or bring a ram."},
  {name:"The Long Ward", pts:[[-24,41],[24,41],[29,-41],[-29,-41]],
    keep:[-6,-23,19,23], side:3, ground:"earth", strength:1.15,
    advice:"The long court exposes a frontal charge. A flank attack cuts the distance to the keep."},
  {name:"The Shield", pts:[[-36,28],[36,28],[38,-14],[0,-43],[-38,-14]],
    keep:[0,-14,25,16], ground:"rock", strength:1.35,
    advice:"The towers cover the gate. Concentrate stone shot on a single wing or scale the long front."},
  {name:"The Twin Wings", pts:[[-31,27],[31,27],[42,-3],[30,-30],[-30,-30],[-42,-3]],
    keep:[-10,-12,20,19], side:3, ground:"earth", strength:.9,
    advice:"A rear approach bypasses the main guard. The wide front also takes two ladder companies."}
];

// Different families recur across the Vale. Each site's survey changes the
// gate offset, shoulder, rear line and tower pattern, independent of the seed.
const surveys = [
  [0,0,.5,0], [4,-3,.39,1], [-4,2,.61,0],
  [2,5,.43,1], [-3,-4,.54,1], [5,2,.57,0]
];
export function fortress(index, site) {
  const p=plans[index%plans.length], v=Math.floor(index/plans.length);
  const [skew,depth,t,mirror]=surveys[v], {walls,gate,bows}=site.build;
  const double=walls===2, sign=mirror?-1:1, n=p.pts.length;
  // A broad headland, a long rear enclosure or a splayed court.
  const [breadth,reach]=[[1,1],[1,1],[1.06,.94],[.96,1.18],[.95,1.11],[1.08,1]][v];
  const points=p.pts.map(([x,y],i)=>[x*breadth+(i>1?skew:0),y*reach+(i<2?0:depth)]);
  const side=p.side==null?null:mirror?n-p.side:p.side;
  const door=(edge,t,w,d,role)=>({edge,t,w,d,role,kind:"gatehouse"});
  const mids=[door(0,t,14+gate,12,"road")];
  if(side!=null)mids.push(door(side,.5,11,9,"side"));

  const spans=points.map(([x,y],i)=>{
    const [a,b]=points[(i+1)%n];return {edge:i,length:Math.hypot(a-x,b-y)};
  }).filter(s=>s.edge!==0&&s.edge!==side).sort((a,b)=>b.length-a.length);
  const weak=spans[(v+index%6)%Math.min(2,spans.length)].edge;
  const watch=spans.filter(s=>s.edge!==weak&&s.length>=32);
  for(const s of watch.slice(0,Math.min(watch.length, (v%2)+(bows||0)))) {
    mids.push({edge:s.edge,t:.5,kind:"tower",r:4.5});
  }
  const scale=f=>points.map(([x,y])=>[x*f,y*f]);
  const moat=v===1||v===4;
  const outer={id:"outer",wall:double?"outer":"curtain",pts:scale(double?1.31:1),
    towerR:4.8+(index%3)*.55,mids,[moat?"moat":"ditch"]:{off:double?13:15,width:moat?10:7+v%3}};
  const rings=[outer];
  if(double) {
    const innerMids=[door(0,t<=.5?.59:.41,12,10,"inner")];
    // Split long inner walks so the garrison has separate positions to hold.
    for(const s of spans)if(s.length>=51)innerMids.push({kind:"tower",edge:s.edge,t:.5,r:3.6});
    rings.push({id:"inner",wall:"inner",pts:scale(.77),towerR:4,mids:innerMids});
  }
  const [x,y,w,d]=p.keep, k=double?.77:1;
  const keep={x:(x*sign+skew*.6)*k,y:(y+depth*.5)*k,w:w*k,d:d*k};
  const wing=keep.x>0?-1:1;
  const hallX=index%6===4?21:index%6===3?14:16;
  const buildings=[{kind:"well",x:10*wing*k,y:6*k,r:1.2},
    {kind:v%2?"chapel":"hall",x:(hallX*wing+skew*.65)*k,y:-9*k,w:9*k,d:7*k}];
  // Every iron gate leaves an alternative for armies with no siege train.
  const iron=!!p.iron||(gate===2&&(side!=null||p.ground==="earth"));
  return {name:p.name,iron,ground:p.ground,advice:p.advice,strength:p.strength,
    moat,side,weak,rings,keep,buildings};
}
