// Synthetic accounts on an ephemeral loopback port. Never part of the staged game.
import {createServer} from "node:http";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {makeKingdoms} from "../server/kingdoms.mjs";

export const roster=["Rowan","Bryn","Alex Northwind","Eira","Caspian","Ash"].map((name,i)=>({
  name,team:i,banner:[0,6,7,10,9,3][i],id:"internal-id-"+i
}));
export const session=i=>"fixture-session-"+i;
export async function fixture() {
  const dir=mkdtempSync(join(tmpdir(),"hg-test-"));
  const players=structuredClone(roster);
  const accounts={
    ownerOf:t=>players.find(a=>a.team===t),
    session:s=>{const acc=players.find(a=>session(a.team)===s);return acc?{acc}:null;}
  };
  let handle;
  const reopen=()=>{handle=makeKingdoms({dir,accounts});};
  reopen();
  const srv=createServer((req,res)=>{
    const url=new URL(req.url,"http://localhost");
    if (handle(req,res,url)) return;
    const reply=data=>{res.writeHead(200,{"content-type":"application/json"});res.end(JSON.stringify(data));};
    if (url.pathname==="/auth/login") {
      let body="";req.on("data",b=>body+=b);req.on("end",()=>{
        const {name,password}=JSON.parse(body);
        const acc=players.find(a=>a.name===name);
        reply(acc && password==="fixture-only"?{ok:true,session:session(acc.team)}:{ok:false,error:"Unknown account"});
      });
    } else reply({ok:true});
  });
  await new Promise(resolve=>srv.listen(0,"127.0.0.1",resolve));
  const origin="http://127.0.0.1:"+srv.address().port;
  return {origin,players,reopen,close(){srv.close(); rmSync(dir,{recursive:true,force:true});}};
}
