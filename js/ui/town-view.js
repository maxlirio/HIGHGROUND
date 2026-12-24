import { TOWNS } from "../sim/frontier.js";
// A self-contained architectural display. It accepts building levels and a
// site number. No world, soldiers, command handlers or battlefield camera.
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

// The farmlands and the lanes leading in through the gate.
function landscape(id) {
  const rand=randomAt(id),cv=document.createElement("canvas");
  cv.width=cv.height=1536;
  const g=cv.getContext("2d");
  g.translate(768,768);g.scale(5,5);
  g.fillStyle="#80904d";g.fillRect(-154,-154,308,308);
  for(let i=0;i<140;i++) {
    const x=rand()*300-150,y=rand()*300-150,r=8+rand()*35;
    const grad=g.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,rand()<.5?"#d9c9638a":"#2855389c");grad.addColorStop(1,"#7f8d5000");
    g.fillStyle=grad;g.fillRect(x-r,y-r,2*r,2*r);
  }
  for(const side of [-1,1])for(let i=0;i<7;i++){
    g.save();g.translate(side*(79+rand()*9),i*25-76);g.rotate(side*.2);
    g.fillStyle=["#a2994d","#c6a754","#9a9a52","#987744"][Math.floor(rand()*4)];
    g.fillRect(-17,-11,34,22);
    g.fillStyle="#644b2730";for(let j=-16;j<17;j+=1.7)g.fillRect(j,-10.8,.8,21.6);
    g.restore();
  }
  function path(width,points,ring=0) {
    g.beginPath();
    if(ring)g.arc(0,0,ring,0,2*Math.PI);
    else for(const [x,z] of points)g.lineTo(x,z);
    g.lineCap="round";g.lineJoin="round";
    for(const [extra,color] of [[2,"#94754170"],[0,"#c4a470"],[-1.2,"#d7bd8d80"]]){
      g.lineWidth=width+extra;g.strokeStyle=color;g.stroke();
    }
  }
  path(7,[[10,154],[-6,107],[0,59],[0,11],[0,-12]]);
  path(4,[],39);path(3,[],24);
  path(4,[[-77,55],[-51,47],[-24,30],[0,23],[24,30],[51,47],[111,56]]);
  path(4,[[-100,-25],[-58,-20],[-34,-15],[-16,-13],[17,-13],[55,-21],[96,-23]]);
  for(let i=0;i<95000;i++) {
    g.fillStyle=rand()<.55?"#39280b21":"#f8de942e";
    g.fillRect(rand()*300-150,rand()*300-150,.16+rand()*.7,.17+rand()*.5);
  }
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;
  return map;
}

function layout(id,b) {
  const all=new Map(),rand=randomAt(id),turn=Math.PI/2;
  function put(name,x,z,scale=1,yaw=0) {
    if(!all.has(name))all.set(name,[]);
    const obj=new T.Object3D();
    obj.position.set(x,0,z);obj.rotation.y=yaw;obj.scale.setScalar(scale);obj.updateMatrix();
    all.get(name).push(obj.matrix);
  }
  if(b.walls===2)put("concentric_castle",0,-5,.49);
  else put("shell_keep",0,-5,.84);
  const mirror=id%2?1:-1;
  put("town_hall",mirror*32,3,.71+.04*b.hall,turn);
  put("barracks",-mirror*32,3,.91,turn);
  if(b.market)put("market",mirror*23,21,.74+.05*b.market);
  if(b.mill)put("mill",mirror*42,-23,.88+.12*b.mill);
  if(b.lumber)put("lumber_camp",-mirror*51,-24,1+.08*b.lumber);
  if(b.workshop)put("siege_workshop",-mirror*22,21,.73);
  if(b.workshop>1||TOWNS[id].resource==="iron")put("blacksmith",-mirror*42,18,.68,turn);
  if(b.barracks>1)put("archery_range",-mirror*19,-27,.64);
  if(b.barracks>2||TOWNS[id].resource==="horses")put("stables",-mirror*27,-39,.74);
  if(b.stores)put("granary",mirror*19,-27,.8,turn);
  if(b.stores>1)put("tithe_barn",mirror*25,-39,.68);
  if(b.market>1)put("weaver",mirror*43,18,.73);
  put("temple",0,-33,.72);
  for(let i=0;i<32;i++) {
    if(i===0||i===2||i===30||i===10||i===22||i===13||i===19||i===6||i===26)continue;
    const a=i*Math.PI/16,r=46+rand()*1.7;
    put(["house_a","house_b","house_c"][i%3],r*Math.sin(a),r*Math.cos(a),.54+rand()*.11,a+rand()*.09);
  }
  for(const side of [-1,1]){
    if(b.bows)put("watchtower",side*21,51,1);
    if(b.bows===2)put("watchtower",side*31,-46,1);
    for(let i=0;i<3+b.hall;i++)put("house_b",side*(9+rand()*3),58+i*8,.68,turn);
  }
  if(b.walls)for(let i=2;i<=60;i++) {
    const a=i*Math.PI/31;
    put("wall_stone_straight",55*Math.sin(a),55*Math.cos(a),.93,a);
  }
  if(b.gate||b.walls)put("gatehouse",0,55,.98+b.gate*.1);
  for(let i=0;i<193;i++){
    const a=rand()*Math.PI*2,r=62+rand()*62;
    const x=r*Math.sin(a),z=r*Math.cos(a);
    if(Math.abs(x)<22&&z>0||Math.abs(x)>65&&Math.abs(z)<60)continue;
    put("pine",x,z,.35+rand()*.6,a);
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
  light.position.set(-70,98,45);
  light.castShadow=true;
  light.shadow.mapSize.set(1536,1536);
  Object.assign(light.shadow.camera,{left:-98,right:98,top:98,bottom:-98,near:1,far:310});
  light.shadow.normalBias=.09;light.shadow.bias=-.0002;
  const floor=new T.Mesh(new T.PlaneGeometry(305,305),new T.MeshStandardMaterial());
  floor.rotation.x=-Math.PI/2;floor.position.y=-.13;floor.receiveShadow=true;
  const town=new T.Group();
  scene.add(floor,light,new T.HemisphereLight(0xfff9e6,0x9ba5ac,1.65),town);
  scene.background=new T.Color(0x748351);
  let yaw=.42,zoom=1,current="",id=-1,disposed=false,drag;
  function draw() {
    const {clientWidth:w,clientHeight:h}=canvas;
    if(disposed||!w||!h)return;
    const half=Math.max(53,74*h/w)/zoom;
    renderer.setSize(w,h,false);
    Object.assign(camera,{left:-half*w/h,right:half*w/h,top:half,bottom:-half});
    camera.position.set(162*Math.sin(yaw),143,162*Math.cos(yaw));
    camera.lookAt(0,2,0);camera.updateProjectionMatrix();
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
    mount(host,site,levels) {
      if(disposed)return;
      const key=site+":"+JSON.stringify(levels);
      if(key!==current) {
        clear();current=key;
        if(id!==site) {
          floor.material.map?.dispose();floor.material.map=landscape(site);
          floor.material.needsUpdate=true;id=site;yaw=.42;zoom=1;
        }
        const places=layout(site,levels);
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
      if(how==="reset"){zoom=1;yaw=.42;}
      if(how==="in"||how==="out")zoom=Math.max(.9,Math.min(2,zoom+(how==="in" ? .25 : -.25)));
      if(how==="turn")yaw+=Math.PI/4;
      draw();
    },
    dispose(){
      disposed=true;observer.disconnect();clear();floor.material.map?.dispose();
      floor.geometry.dispose();floor.material.dispose();light.shadow.dispose();
      renderer.dispose();renderer.forceContextLoss();canvas.remove();
    }
  };
}
