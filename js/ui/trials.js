import { trials, inspect, intercept, resolveTrial, tactics } from "../sim/trials.js";
import { GLYPHS } from "./glyphs.js";

const key="hg.trials.1", letters="ABC", count=trials.length;
let stars=Array(count).fill(0);
function load() {
  try {
    const stored=JSON.parse(localStorage.getItem(key));
    if (Array.isArray(stored)) for (let i=0;i<count;i++) if ([1,2,3].includes(stored[i])) stars[i]=Math.max(stars[i],stored[i]);
  } catch { /* in-memory play remains available */ }
}
export function pathLabel() {
  load();
  const n=stars.filter(Boolean).length;
  return n===0 ? "6 battlefield puzzles" : n===count ? "Path complete · "+stars.reduce((a,b)=>a+b,0)+" / 18 stars" : n+" of "+count+" solved · "+trials[n].name;
}
const at = (x,y)=>`left:${x/6}%;top:${y/3.8}%`;
const pin=(glyph,x,y,enemy=false,cls="")=>`<g transform="translate(${x} ${y})" class="${cls}">
  <path d="M-21-21H21V8L0 24-21 8Z" stroke="#402d19" stroke-width="5" fill="${enemy?"#963a2a":"#254e7f"}"/>
  <path d="M-21-21H21V8L0 24-21 8Z" fill="none" stroke="#fff0b9" stroke-width="2"/>
  <g transform="translate(-15 -17) scale(1.25)">${GLYPHS[glyph]||GLYPHS.spear}</g></g>`;
function mapArt(q,stage,selected,prior,result,move) {
  const s=q.steps[stage], winter=q.winter, [ex,ey]=q.foe;
  const [x,y]=prior && s.unit===q.steps[stage-1].unit ? [prior.x,prior.y] : q.start;
  const red=s.kind==="trap"?"horse":winter?"rifle":"sword";
  const shot=move==="fire", from=selected&&[selected.x,selected.y];
  const flight=result && (shot || (s.kind==="hide" && move==="prone"));
  const stop=flight && intercept(q,selected,move);
  let seed=37;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  function wood(cx,cy,r,n) {
    return Array.from({length:n},()=>{
      const a=rand()*Math.PI*2, d=Math.sqrt(rand())*r;
      return [cx+Math.cos(a)*d,cy+Math.sin(a)*d*0.8];
    }).sort((a,b)=>a[1]-b[1]).map(([x,y])=>`<use href="#spruce" transform="translate(${x} ${y}) scale(${.65+rand()*.6})"/>`).join("");
  }
  const hills=q.hills.map(h=>`<g transform="translate(${h.x} ${h.y}) scale(${h.rx/90} ${h.ry/55})">
    ${[1.33,1.08,.86,.63,.38].map((k,i)=>`<path d="M-88 5C-103-32-64-51-12-54S65-48 87-9 41 53-8 56-68 49-88 5Z" transform="scale(${k})" fill="url(#hill)" opacity=".62" stroke="#85633c" stroke-width="1.5"/>`).join("")}</g>`).join("");
  const road=q.road?.map(p=>p.join(",")).join(" ");
  const river="M-20 135 Q93 93 203 144T380 142 Q494 91 630 161";
  return `<svg viewBox="0 0 600 380" aria-hidden="true" class="chart-art">
    <defs>
      <radialGradient id="vellum"><stop stop-color="${winter?"#eef1e8":"#efda9e"}"/><stop offset="1" stop-color="${winter?"#b6c7c7":"#c9ab74"}"/></radialGradient>
      <linearGradient id="hill" x2=".45" y2="1"><stop stop-color="#fff1c7"/><stop offset="1" stop-color="#876338"/></linearGradient>
      <pattern id="ruled" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M0 48V0H48" stroke="#655036" fill="none" opacity=".18"/></pattern>
      <g id="spruce"><ellipse cx="4" rx="10" ry="3" fill="#382c1f44"/><path d="M0 0V-10" stroke="#524629" stroke-width="3"/>
        <path d="M0-26 -7-13 -4-14 -10-4 Q0 0 10-4L4-14 7-13Z" fill="#415941" stroke="#324635"/>
        <path d="M0-26 -7-13 -4-14 -10-4 -2-6Z" fill="${winter?"#dfe9de":"#889256"}"/></g>
    </defs>
    <path d="M0 0H600V380H0Z" fill="url(#vellum)"/>
    <path d="M0 0H600V380H0Z" fill="url(#ruled)"/>
    ${Array.from({length:170},()=>`<path d="M${rand()*600} ${rand()*380}l-2-4m4 4 2-5" stroke="#695631" opacity=".24"/>`).join("")}
    ${q.river ? [35,31,25,19].map((w,i)=>`<path d="${river}" fill="none" stroke="${["#80663b","#f2da9d","#5d9396","#83b0aa"][i]}" stroke-width="${w}"/>`).join(""):""}
    ${q.river?`<path d="M302 184L325 132" stroke="#715431" stroke-width="22"/><path d="M302 184L325 132" stroke="#e2be82" stroke-width="18" stroke-dasharray="4 1"/>`:""}
    ${hills}
    ${road?`<polyline points="${road}" fill="none" stroke="#ffefc4" stroke-width="12" opacity=".55"/><polyline points="${road}" fill="none" stroke="#963a2a" stroke-width="4" stroke-dasharray="4 7" stroke-linecap="round"/>`:""}
    ${wood(30,35,61,27)}${wood(578,356,62,30)}
    ${q.trees.map(g=>wood(g.x,g.y,g.r,44)).join("")}
    <g transform="translate(554 52)" fill="#694c28" stroke="#694c28">
      <circle r="21" fill="none"/><path d="M0-29 5-5 29 0 5 5 0 29-5 5-29 0-5-5Z"/><path d="M0-28V28L-5 5-28 0-5-5" fill="#fff3cd"/>
    </g>
    ${prior&&s.unit!==q.steps[stage-1].unit?pin(q.steps[stage-1].glyph,prior.x,prior.y):""}
    ${selected?`<path d="M${x},${y} L${from}" stroke="#20436a" stroke-dasharray="6 6" stroke-width="3" fill="none"/>`:""}
    ${pin(s.glyph,x,y,false,"our-piece")}
    ${pin(red,ex,ey,true,"enemy-piece")}
    <text text-anchor="middle" x="${ex}" y="${ey-32}" font-size="17" font-weight="bold" fill="#6f2419" stroke="#f4e8bf" stroke-width="4" paint-order="stroke">${q.enemy}</text>
    ${flight ? `<path class="flying" d="M${shot?from:q.foe}L${stop || (shot?q.foe:from)}" stroke="${shot?"#143c70":"#882419"}" stroke-width="4" pathLength="1"/>`:""}
    ${stop ? `<g class="ridge-hit" transform="translate(${stop})"><circle r="12" fill="#f6e8c7" stroke="#632015" stroke-width="2"/><path d="M-6-6L6 6M6-6L-6 6" stroke="#902d21" stroke-width="4"/></g>`:""}
    <rect x="6" y="6" width="588" height="368" fill="none" stroke="#493223" opacity=".65"/>
  </svg>
  ${q.posts.map((p,i)=>p===prior?"":`<button class="post" data-post="${i}" aria-label="${letters[i]} · ${p.name}" title="${p.name}" aria-pressed="${selected===p}" style="${at(p.x,p.y)}" ${result?"disabled":""}>${letters[i]}</button>`).join("")}`;
}

export function mountPath(el,signal) {
  load();
  let index=Math.min(stars.filter(Boolean).length,count-1), stage=0, post, move, result, prior, hint, missed, saved=true;
  const reset=()=>{stage=0; prior=post=move=result=null; hint=missed=false;};
  reset();
  const draw=()=>{
    const q=trials[index], s=q.steps[stage], final=stage+1===q.steps.length;
    const r=post && inspect(q,post), good=result?.ok;
    const n=stars.filter(Boolean).length;
    el.innerHTML=`<div class="trial-head">
      <div><small>Fieldcraft &nbsp; / &nbsp; ${q.region}</small><h2>${q.name}</h2></div>
      <div class="score">${n} / ${count} solved <b>★ ${stars.reduce((a,b)=>a+b,0)}</b></div>
    </div>
    <nav aria-label="Battlefield puzzles" class="trail">${trials.map((t,i)=>`<button data-trial="${i}" aria-label="${i+1}. ${t.name}, ${stars[i]} stars" title="${i>n?"Solve the previous puzzle first":t.name}" aria-current="${i===index?"step":"false"}" ${i>n?"disabled":""}><span>${i+1}</span><small>${stars[i]?"★".repeat(stars[i]):""}</small></button>`).join("")}</nav>
    <div class="trial-layout">
      <div class="trial-map">${mapArt(q,stage,post,prior,result,move)}</div>
      <div class="trial-panel">
        <small>Order ${stage+1} of ${q.steps.length} &nbsp; · &nbsp; ${s.unit}</small>
        <p>${s.goal}</p>
        ${result ? `<div role="status" class="verdict ${good?"pass":""}"><b>${good?final?"Field won &nbsp; "+"★".repeat(3-Number(missed)-Number(hint)):"Well played":"Try a different order"}</b><p>${result.text}</p></div>`
          : `<div class="reading" aria-live="polite">${post?`<b>${post.name}</b> · ${r.cover?"Woods":"Open"}<br>${q.road&&s.kind==="trap"?Math.round(r.closest)+" m from the road":Math.round(r.range)+" m from the enemy"} · ${r.seen?"In sight":"Out of sight"}`:prior?"Choose a new position on the map.":"Choose A, B or C on the map."}</div>
          <div class="choices">${s.moves.map(m=>`<button data-tactic="${m}" aria-pressed="${move===m}">${tactics[m]}</button>`).join("")}</div>`}
        ${hint&&!good?`<p class="clue">${s.hint}</p>`:""}
        <div class="trial-controls">
          ${!result?`<button class="commit" data-commit ${post&&move?"":"disabled"}>Give order</button>`: `<button class="commit" data-next>${good?final?index===count-1?"Finish path":"Next field":"Next order":"Try again"}</button>`}
          ${!hint&&!good?'<button data-hint>Hint</button>':""}
          ${result?'<button data-retry>Restart</button>':""}
        </div>
      </div>
    </div>
    <div class="trial-foot"><span>${saved?"★ Solve &nbsp; ★ No mistakes &nbsp; ★ No hints":"Storage unavailable. Progress lasts for this page."}</span><a href="./?mode=battle&intro&banner=0">Practise in 3D &nbsp; ›</a></div>`;
    if (result) {
      const slow = !document.body.classList.contains("still") && !matchMedia("(prefers-reduced-motion: reduce)").matches;
      const from=prior && s.unit===q.steps[stage-1].unit ? [prior.x,prior.y] : q.start;
      const travel=(selector,pts,duration)=>el.querySelector(selector).animate(pts.map(([x,y])=>({transform:`translate(${x}px,${y}px)`})),{duration:slow?duration:0,easing:"ease-in-out",fill:"forwards"});
      travel(".our-piece",[from,[post.x,post.y]],700);
      if (q.road && s.kind==="trap") {
        const end=good?r.point:q.road.at(-1);
        const segment=q.road.findIndex(([x,y],i)=>i>0 && (x-end[0])*(q.road[i-1][0]-end[0])<=0 && (y-end[1])*(q.road[i-1][1]-end[1])<=0);
        travel(".enemy-piece",[...q.road.slice(0,segment>0?segment:1),end],1450);
      }
    }
  };
  const click=e=>{
    const button=e.target.closest("button"); if (!button || button.disabled) return;
    const d=button.dataset;
    let focus;
    if ("trial" in d) { index=+d.trial; reset(); }
    else if ("post" in d) { post=trials[index].posts[+d.post]; focus='[data-post="'+d.post+'"]'; }
    else if ("tactic" in d) { move=d.tactic; focus='[data-tactic="'+move+'"]'; }
    else if ("hint" in d) hint=true;
    else if ("retry" in d) { const used=missed, helped=hint; reset(); missed=used; hint=helped; }
    else if ("commit" in d) {
      result=resolveTrial(trials[index],stage,post,move);
      if (!result.ok) missed=true;
      if (result.ok && stage+1===trials[index].steps.length) {
        load(); stars[index]=Math.max(stars[index],3-Number(missed)-Number(hint));
        try {localStorage.setItem(key,JSON.stringify(stars)); saved=true;} catch {saved=false;}
      }
      focus="[data-next]";
    } else if ("next" in d) {
      if (result.ok && stage+1===trials[index].steps.length) {
        if(index===count-1) {
          el.innerHTML=`<div class="finish"><small>Fieldcraft complete</small><h2>All six fields won</h2><p>${stars.reduce((a,b)=>a+b,0)} of 18 stars · Put your orders to the test in a full battle.</p><button data-trial="0">Replay path</button> <a class="commit" href="./?mode=battle&intro&banner=0">Fight at Stane Ford</a></div>`;
          return;
        }
        index++; reset();
      } else {
        if(result.ok) { prior=post; stage++; }
        result=post=move=null;
      }
    } else return;
    draw();
    if(focus) el.querySelector(focus)?.focus({preventScroll:true});
  };
  el.addEventListener("click",click,{signal});
  el.snapshot=()=>({field:trials[index].name,stage:stage+1,stars:[...stars],post:post?.name,move,result});
  draw();
}
