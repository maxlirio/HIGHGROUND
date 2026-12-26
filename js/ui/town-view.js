import { fortress } from "../sim/fortress.js";
// The same curtain geometry, castle renderer and town plan as a battle.
// No army, simulation loop, or command handlers are installed here.
import { castlePreview } from "../sim/castle.js";
import { castleType, districtPlan } from "../sim/stronghold.js";
import { makeCastles } from "../render/castle.js";
import { kitState } from "../render/castle-kit.js";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

let bundle;
function models() {
  if(!bundle)bundle=new GLTFLoader().loadAsync("./assets/ui/town.glb").then(g=>g.scene).catch(e=>{bundle=null;throw e;});
  return bundle;
}

function randomAt(id) {
  let seed=550+id*7919;
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}

// A relief map in the gate's coordinate frame. Forward is +Z. Use the
// actual streets, enclosed yards, causeway and ditch of this siege.
function landscape(id,plan,world) {
  const rand=randomAt(id),cv=document.createElement("canvas");
  cv.width=cv.height=2048;
  const g=cv.getContext("2d");
  g.translate(1024,1024);g.scale(4,4);
  g.fillStyle="#80904d";g.fillRect(-256,-256,512,512);
  for(let i=0;i<230;i++) {
    const x=rand()*500-250,y=rand()*500-250,r=10+rand()*58;
    const grad=g.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,rand()<.5?"#d9c9638a":"#2855389c");grad.addColorStop(1,"#7f8d5000");
    g.fillStyle=grad;g.fillRect(x-r,y-r,2*r,2*r);
  }
  function trace(pts){
    g.beginPath();
    for(const [forward,side] of pts)g.lineTo(side,forward);
  }
  for(const {croft,toft} of plan.plots) {
    trace(croft);
    g.fillStyle=["#ac9b41","#c6a754","#908b42","#987744"][Math.floor(rand()*4)];
    g.fill();g.save();g.clip();
    g.fillStyle="#644b2750";for(let j=-184;j<184;j+=1.7)g.fillRect(j,-95,.7,190);
    g.restore();
    trace(toft);g.fillStyle="#c4b57055";g.fill();
  }
  for(const p of world.castles[0].parts)if(p.kind==="ditch"||p.kind==="moat") {
    for(const r of p.rsegs) {
      g.beginPath();g.moveTo(r.x0,-r.y0);g.lineTo(r.x1,-r.y1);
      for(const [mul,col] of p.wet?[[1.3,"#897959"],[1,"#40656b"],[.6,"#638f92"]]:[[1.45,"#b5a674"],[1,"#817459"],[.55,"#554933"]]) {
        g.lineWidth=p.width*mul;g.strokeStyle=col;g.stroke();
      }
    }
  }
  for(const {width,pts} of plan.lanes) {
    trace(pts);
    g.lineCap="round";g.lineJoin="round";
    for(const [extra,color] of [[2,"#94754170"],[0,"#c4a470"],[-1.2,"#d7bd8d80"]]){
      g.lineWidth=width+extra;g.strokeStyle=color;g.stroke();
    }
  }
  const gate=world.castles[0].gates[0];
  const inner=world.castles[0].gates.find(g=>g.ring==="inner");
  trace([[0,0],...(inner?[[-inner.y,inner.x]]:[]),[-gate.y,gate.x],[plan.lanes[0].pts[1][0],gate.x]]);
  g.strokeStyle="#c6b287";g.lineWidth=5;g.stroke();
  for(let i=0;i<72000;i++){
    g.fillStyle=i%2?"#292a091f":"#ecd29a29";
    g.fillRect(rand()*512-256,rand()*512-256,.16+rand(),.17+rand());
  }
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;
  return map;
}

function layout(id,plan) {
  const all=new Map(),rand=randomAt(id);
  function put(name,x,z,scale,yaw) {
    if(!all.has(name))all.set(name,[]);
    const obj=new T.Object3D();
    obj.position.set(x,0,z);obj.rotation.y=yaw;obj.scale.setScalar(scale);obj.updateMatrix();
    all.get(name).push(obj.matrix);
  }
  for(const [i,b] of plan.buildings.entries()) {
    const name=b.kind==="house"?["house_a","house_b","house_c"][i%3]:b.kind;
    put(name,b.side,b.forward,1,b.rotation-Math.PI/2);
  }
  // Rows of trees along the outer lanes give the different wards an edge.
  for(const sign of [-1,1])for(let j=0;j<19;j++) {
    const x=sign*(109+rand()*2),z=j*8-72;
    if(plan.buildings.every(b=>Math.hypot(x-b.side,z-b.forward)>10))
      put("pine",x,z,.5+rand()*.34,rand()*6);
  }
  for(let i=0;i<400;i++){
    const a=rand()*Math.PI*2,r=164+rand()*80;
    const x=r*Math.sin(a),z=r*Math.cos(a);
    if(Math.abs(x)<36&&z>0||Math.abs(x)>145&&Math.abs(z)<98)continue;
    if(plan.buildings.some(b=>Math.hypot(x-b.side,z-b.forward)<13))continue;
    put("pine",x,z,.65+rand()*.82,a);
  }
  return all;
}

export async function townDisplay() {
  const source=await models();
  const canvas=document.createElement("canvas");
  canvas.setAttribute("role","img");canvas.setAttribute("aria-label","Town model");
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(1.75,window.devicePixelRatio||1));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-90,90,70,-70,1,700);
  const light=new T.DirectionalLight(0xffebc3,2.24);
  light.position.set(-148,206,95);
  light.castShadow=true;
  light.shadow.mapSize.set(1536,1536);
  Object.assign(light.shadow.camera,{left:-206,right:206,top:206,bottom:-206,near:1,far:600});
  light.shadow.normalBias=.09;light.shadow.bias=-.0002;
  const floor=new T.Mesh(new T.PlaneGeometry(512,512,320,320),new T.MeshStandardMaterial());
  floor.rotation.x=-Math.PI/2;floor.position.y=-.06;floor.receiveShadow=true;
  const surround=new T.Mesh(new T.PlaneGeometry(1800,1800),new T.MeshStandardMaterial({color:0x7a8d50}));
  surround.rotation.x=-Math.PI/2;surround.position.y=-6;
  scene.add(surround);
  const town=new T.Group();
  scene.add(floor,light,new T.HemisphereLight(0xfff9e6,0x9ba5ac,2.12),town);
  scene.background=new T.Color(0x748351);
  let castle,world,style,timer,kitVersion;
  function removeCastle() {
    if(!castle)return;
    scene.remove(castle.group);
    castle.group.traverse(o=>{if(o.isMesh){o.geometry.dispose();if(o.isInstancedMesh)o.dispose();}});
  }
  function fort(index,site) {
    const layout=fortress(index,site), signature=JSON.stringify(layout);
    if(style===signature)return;
    removeCastle();
    world=castlePreview(layout);
    castle=makeCastles(scene,world.map);
    const pos=floor.geometry.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setZ(i,world.map.h(pos.getX(i),pos.getY(i)));
    pos.needsUpdate=true;floor.geometry.computeVertexNormals();
    style=signature;kitVersion=kitState.ver;
    // Replace the procedural masonry once the detailed kit and textures arrive.
    clearTimeout(timer);
    let retries=0;
    function refresh() {
      if(disposed)return;
      if(kitVersion!==kitState.ver) {
        kitVersion=kitState.ver;renderer.shadowMap.needsUpdate=true;
      }
      draw();
      if(++retries<16)timer=setTimeout(refresh,Math.min(2400,200*retries));
    }
    timer=setTimeout(refresh,250);
  }
  let yaw=.58,zoom=1,current="",id=-1,disposed=false,drag,focus=false;
  function draw() {
    const {clientWidth:w,clientHeight:h}=canvas;
    if(disposed||!w||!h)return;
    const half=Math.max(107,156*h/w)/zoom;
    renderer.setSize(w,h,false);
    Object.assign(camera,{left:-half*w/h,right:half*w/h,top:half,bottom:-half});
    const z=focus?-165:0,x=focus?(id%3===0?32:-32):0;
    camera.position.set(x+315*Math.sin(yaw),244,z+315*Math.cos(yaw));
    camera.lookAt(x,2,z);camera.updateProjectionMatrix();
    // The battle renderer fills instanced curtain matrices during LOD
    // selection, after the kit has replaced its procedural placeholder.
    if(castle)castle.update(world,{cam:camera,st:{tx:x,ty:-z,dist:400}},.3);
    renderer.render(scene,camera);
  }
  function clear(){for(const mesh of [...town.children]){town.remove(mesh);mesh.dispose();}}
  const observer=new ResizeObserver(draw);
  canvas.onpointerdown=e=>{
    if(e.button!==0)return;
    drag={x:e.clientX,yaw};canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{if(drag&&canvas.hasPointerCapture(e.pointerId)){yaw=drag.yaw+(e.clientX-drag.x)*.008;draw();}};
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.oncontextmenu=e=>e.preventDefault();
  return {
    mount(host,index,site,tour=false) {
      if(disposed)return;
      const key=JSON.stringify([index,site.build,site.school,site.rank]);
      if(tour!==focus||id!==index) {
        focus=tour;id=index;
        yaw=focus?-.12:.58;
        zoom=focus?1.48:1;
      }
      if(key!==current) {
        clear();

        fort(index,site);
        const C=world.castles[0], plan=districtPlan(index,site,C.gates[0].x);
        floor.material.map?.dispose();floor.material.map=landscape(index,plan,world);
        floor.material.needsUpdate=true;
        const places=layout(index,plan);
        canvas.dataset.castle=castleType(site);
        canvas.dataset.fortress=C.name;
        canvas.dataset.rings=C.rings.length;
        canvas.dataset.buildings=plan.buildings.length;
        canvas.setAttribute("aria-label",site.name+" · "+C.name+" · "+plan.buildings.length+" town buildings");
        current=key;
        source.traverse(obj=>{
          const matrices=places.get(obj.userData.model);
          if(!obj.isMesh||!matrices)return;
          const mesh=new T.InstancedMesh(obj.geometry,obj.material,matrices.length);
          matrices.forEach((mat,i)=>mesh.setMatrixAt(i,mat));
          mesh.castShadow=mesh.receiveShadow=true;
          town.add(mesh);
        });
        renderer.shadowMap.needsUpdate=true;
        canvas.dataset.models=[...places.keys()].join(" ");
      }
      observer.disconnect();host.prepend(canvas);observer.observe(canvas);
      draw();
    },
    move(how){
      if(how==="reset"){zoom=focus?1.48:1;yaw=focus?-.12:.58;}
      if(how==="in"||how==="out")zoom=Math.max(.9,Math.min(3,zoom+(how==="in" ? .25 : -.25)));
      if(how==="turn")yaw+=Math.PI/4;
      draw();
    },
    dispose(){
      disposed=true;clearTimeout(timer);removeCastle();observer.disconnect();clear();floor.material.map?.dispose();
      floor.geometry.dispose();floor.material.dispose();surround.geometry.dispose();surround.material.dispose();light.shadow.dispose();
      renderer.dispose();renderer.forceContextLoss();canvas.remove();
    }
  };
}
