// A town's painted elevation for the council. The 3D visit uses its actual
// building list, courtyard, gate and approach on the Vale.
export function townView(b,flag) {
  let seed=87;
  const random=n=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)*n;
  const many=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join("");
  const at=(x,y,s,what)=>`<g transform="translate(${x} ${y}) scale(${s})">${what}</g>`;
  const tree='<path d="M-1 0v-20" stroke="#443e26" stroke-width="4"/><path fill="#293f33" d="M-12-3 0-44 12-3Z"/><path fill="#5d734f" d="M0-44-12-3 0-9Z"/>';
  const rock=(x,y,h,col)=>`<path d="M${x-140} ${y}q55 -24 75 -28L${x} ${y-h}l60 ${h-26} 40 6 51 20Z" fill="${col}"/>`;
  const windows=many(3,i=>`<path d="M${i*9-10} -19v8" stroke="#543d2b" stroke-width="3"/>`);
  function house(i) {
    const roof=["#964a31","#775533","#425566","#ac6135"][i%4];
    return `<ellipse fill="#42382660" rx="29" ry="6"/><path fill="#f2d199" d="M-22-23h31V0h-31z"/>
      <path fill="#a0825c" d="M9 0v-24l8-12 9 14v18Z"/><path fill="${roof}" d="M-27-21-14-37h32L6-21Z"/>
      <path stroke="#614329" stroke-width="2" fill="none" d="M-23-21H9v21M-21-1v-20l27 20m-23-35h35l10 16"/>${windows}<path fill="#463524" d="M14-2v-12h6v11Z"/>`;
  }
  const tower=`<path fill="url(#masonry)" stroke="#625747" d="M-15 0v-65h31V0Z"/>
    <path fill="#867766" d="M-19-51v-12h6v5h6v-6h6v6h6v-6h6v6h4v-6h4v13Z"/>
    <path d="M-18-52h37M-6-43v10M6-43v10m-7 12v9" stroke="#493f35" stroke-width="3"/>`;
  const screen=`<path d="M-129 0V-32h258V0" fill="#ae9876"/>
    <path d="M-130-32h260" stroke="#decaa4" stroke-width="10" stroke-dasharray="9 5"/>
    ${many(16,i=>`<rect x="${i*16-121}" y="-21" width="3" height="8" fill="#504633"/>`)}
    ${at(-127,0,.89,tower)}${at(127,0,.89,tower)}
    <path fill="#392e26" stroke="#d6bc8e" stroke-width="4" d="M-16 0v-19Q0-45 16-19V0"/>${at(-27,0,.82,tower)}${at(27,0,.82,tower)}`;
  return `<svg class="k-paint" viewBox="0 0 600 309" role="img" aria-label="Your town and its defences">
   <defs>
    <linearGradient id="dawn" x2="0" y2="1"><stop stop-color="#6994a3"/><stop offset=".48" stop-color="#f9deb0"/><stop offset=".49" stop-color="#999c6c"/><stop offset="1" stop-color="#55633d"/></linearGradient>
    <linearGradient id="masonry"><stop stop-color="#ffdd9f"/><stop offset=".57" stop-color="#c0a181"/><stop offset=".6" stop-color="#887767"/><stop offset="1" stop-color="#675948"/></linearGradient>
    <filter id="pigment"><feTurbulence type="fractalNoise" baseFrequency=".63" numOctaves="3" stitchTiles="stitch"/></filter>
   </defs>
   <rect width="600" height="309" fill="url(#dawn)"/><circle cx="131" cy="84" r="33" fill="#fff3c0"/>
   ${many(9,i=>rock(i*83-15,145,53+random(47),"#839190"))}
   <path fill="#516f67" d="M0 78Q95 134 162 118T352 142Q470 114 600 83V170H0Z"/>
   ${many(82,i=>at(i*7.5,149+random(20),.3+random(.7),tree))}
   <path d="M0 165Q310 121 600 162v62Q305 151 0 191Z" fill="#b4a85e"/>
   <path fill="#c0a469" d="M300 170Q267 212 301 234T257 310H371Q382 283 326 233T312 168Z"/>
   ${many(6,i=>at(84+i*87,170,.7,house(i)))}
   ${at(300,145,1.3+b.hall*.13,tower)}
   <path d="M300 70V9" stroke="#4d3c28" stroke-width="3"/><image href="${flag}" x="297" y="8" width="30" height="38"/>
   ${at(246,146,1.04,tower)}${at(354,146,1.04,tower)}
   ${at(300,176,1,screen)}
   ${b.walls>=2?at(300,206,1.34,screen):""}
   ${b.gate?at(300,b.walls===2?206:176,.6,'<path stroke="#402f21" stroke-width="4" d="M-16-36V0M0-41V0M16-36V0M-21-21h42M-21-7h42"/>'):""}
   ${many(16,i=>at(i<8?i*32:372+(i-8)*32,193+random(26),.7+random(.43),house(i)))}
   ${b.mill?at(86,216,1.15,`<path d="M-17 0-9-71h18L19 0Z" fill="#ebd4af"/><path d="M-15-67 0-86 16-67Z" fill="#603723"/><g transform="translate(0 -58)"><g class="mill-blades">${many(4,i=>`<path transform="rotate(${i*90})" stroke="#604327" fill="#f8e6b7" d="M0 0v-47h9v36H0Z"/>`)}</g></g>`):""}
   ${many(b.bows,i=>at(180-i*153,236,1.08,tower)+at(420+i*153,236,1.08,tower))}
   ${b.workshop?at(499,243,1.4,house(2)+'<path stroke="#46372d" stroke-width="7" d="M-8-27v-23"/><path fill="none" stroke="#faf2de70" stroke-width="6" d="M-8-51q-20-14 3-27t-15-24"/>'):""}
   ${many(12+b.hall*2,i=>at(23+(i%6)*42+(i%12>=6?330:0),247+random(35),.88+random(.36),house(i)))}
   ${many(24,i=>at(i<12?random(221):386+random(222),280+random(47),.5+random(1.2),tree))}
   <path fill="#a887485c" d="M0 286 211 257 253 310H0ZM600 279 440 263 401 310H600Z"/>
   <rect width="600" height="309" filter="url(#pigment)" opacity=".16" style="mix-blend-mode:multiply"/>
  </svg>`;
}
