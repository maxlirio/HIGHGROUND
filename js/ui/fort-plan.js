import { fortress } from "../sim/fortress.js";

// Read the actual survey, in gate-road orientation. No hand-placed pins.
const letters={road:"A",side:"B",sap:"C",inner:"◆"};
export function sketch(plan) {
  // From the besiegers looking up the gate road, castle local +x is left.
  // Reflect the geometry and pin positions, keeping the lettering upright.
  const pins=[];
  function pin(x,y,role) {
    const ink=role==="sap"?"#ffac76":role==="inner"?"#98dbc9":"#ffdb8b";
    pins.push(`<g data-entry="${role}" transform="translate(${-x} ${y})"><circle r="7.3" fill="#162225" stroke="${ink}" stroke-width="1.3"/>
      <text text-anchor="middle" y="3.2" fill="${ink}" font-family="Georgia,serif" font-size="10" font-weight="bold">${letters[role]}</text></g>`);
  }
  const walls=plan.rings.map(({pts,mids,towerR},i)=>{
    const between=(edge,t)=>pts[edge].map((v,j)=>v+(pts[(edge+1)%pts.length][j]-v)*t);
    const towers=pts.slice();
    for(const m of mids) {
      const xy=between(m.edge,m.t);
      if(m.kind==="tower")towers.push(xy);
      else pin(...xy,m.role);
    }
    let old="";
    if(!i) {
      const e=plan.weak;
      pin(...between(e,.5),"sap");
      old=`<path d="M${pts[e]} L${pts[(e+1)%pts.length]}" stroke="#ed9259" stroke-width="5" stroke-dasharray="5 2"/>`;
    }
    return `<polygon points="${pts.join(" ")}" fill="${i?"#344b43":"#2c3d38"}" stroke="#c5b591" stroke-width="3.2"/>
      ${old}${towers.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="${towerR*.8}" fill="#928775" stroke="#e5d7b7" stroke-width="1.5"/>`).join("")}`;
  }).join("");
  const {x,y,w,d}=plan.keep;
  return `<svg viewBox="-67 -67 134 134" role="img" aria-label="${plan.name} with the road gate at the bottom">
    <circle r="62" fill="none" stroke="#c8b98955" stroke-dasharray="1 3"/>
    <g transform="scale(-1 1)">
    ${plan.moat?`<polygon points="${plan.rings[0].pts.join(" ")}" stroke="#589ca9" fill="none" stroke-width="9" stroke-linejoin="round" transform="scale(1.21)"/>`:""}
    ${walls}<rect x="${x-w/2}" y="${y-d/2}" width="${w}" height="${d}" fill="#dcc799" stroke="#ded1ac" stroke-width="1.5"/>
    </g>${pins.join("")}</svg>`;
}
export function survey(index,site) {
  const plan=fortress(index,site);
  return `<div class="k-survey">${sketch(plan)}<div><b>${plan.name}</b>
    <small>A · ${plan.iron?"Iron":"Road"} gate ${plan.side==null?"":" &ensp; B · Flank gate"} &ensp; C · Old wall</small>
    ${plan.iron?"Bring a ram for A or take the gatehouse from above.":""} ${plan.moat?"Water moat. Take a bridge or build a crossing first.":plan.advice} ${plan.ground==="earth"?"Foot soldiers can sap C.":"Only artillery can break C quickly."}
    ${plan.rings.length>1?"Pass the inner gate ◆ to take the court.":""}</div></div>`;
}
