// Rebuild with Node and sharp. Keep the shipped models' original LOD2 geometry,
// UVs, normals and diffuse maps. One compact GLB avoids loading the full war assets.
const fs=require("node:fs"), sharp=require("sharp");
const output={asset:{version:"2.0"},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],
  materials:[],textures:[],images:[],accessors:[],bufferViews:[],buffers:[{byteLength:0}]};
const chunks=[],buffer=output.buffers[0];
const push=(arr,item)=>arr.push(item)-1;
function block(data) {
  const byteOffset=buffer.byteLength,byteLength=data.length,pad=(4-byteLength%4)%4;
  chunks.push(data,Buffer.alloc(pad));buffer.byteLength+=byteLength+pad;
  return push(output.bufferViews,{buffer:0,byteOffset,byteLength});
}
function word(n) { const b=Buffer.alloc(4); b.writeUInt32LE(n); return b; }
async function model(name) {
  const raw=fs.readFileSync("assets/glb/"+name+".glb"),end=20+raw.readUInt32LE(12);
  const src=JSON.parse(raw.toString("utf8",20,end)),bin=raw.subarray(end+8);
  function view(i) {
    const {byteOffset=0,byteLength,byteStride}=src.bufferViews[i];
    if(byteStride)throw Error("Interleaved data in "+name);
    return bin.subarray(byteOffset,byteOffset+byteLength);
  }
  function access(i) {
    const a=src.accessors[i];
    return push(output.accessors,{...a,bufferView:block(view(a.bufferView))});
  }
  const parts=src.nodes.filter(n=>n.name.endsWith("_LOD2"));
  if(!parts.length)throw Error(name);
  for(const n of parts) {
    const primitives=[];
    for(const p of src.meshes[n.mesh].primitives) {
      const mat=src.materials[p.material];
      const tex=src.textures[mat.pbrMetallicRoughness.baseColorTexture.index];
      const image=src.images[tex.source],alpha=mat.alphaMode==="MASK";
      const resize=sharp(view(image.bufferView)).resize(alpha?384:320);
      const data=await (alpha?resize.png({palette:true}):resize.jpeg({quality:87})).toBuffer();
      const source=push(output.images,{mimeType:alpha?"image/png":"image/jpeg",bufferView:block(data)});
      const index=push(output.textures,{source});
      const material=push(output.materials,{alphaMode:mat.alphaMode,alphaCutoff:mat.alphaCutoff,doubleSided:mat.doubleSided,
        pbrMetallicRoughness:{baseColorTexture:{index},metallicFactor:0,roughnessFactor:1}});
      const attributes=Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,access(v)]));
      primitives.push({attributes,indices:access(p.indices),material});
    }
    const mesh=push(output.meshes,{primitives});
    output.scenes[0].nodes.push(push(output.nodes,{...n,mesh,extras:{model:name}}));
  }
}
(async()=>{
  for(const name of ["house_a","house_b","house_c","town_hall","barracks","watchtower","market","mill","granary",
     "lumber_camp","siege_workshop","gatehouse","wall_stone_straight","shell_keep","concentric_castle","pine","stables","blacksmith","temple","archery_range","weaver","tithe_barn"])await model(name);
  const json=Buffer.from(JSON.stringify(output)),header=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
  const size=28+header.length+buffer.byteLength;
  fs.writeFileSync("assets/ui/town.glb",Buffer.concat([Buffer.from("glTF"),word(2),word(size),word(header.length),Buffer.from("JSON"),header,word(buffer.byteLength),word(0x004e4942),...chunks]));
  console.log(output.meshes.length,"meshes",size,"bytes");
})();
