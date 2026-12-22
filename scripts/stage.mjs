// Stage the public tree from an exact commit. The packed assets and game code
// travel together. Never infer a release from the unrelated historical main branch.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, unlinkSync, existsSync } from "node:fs";
import { resolve } from "node:path";
const git = (...args) => execFileSync("git",args,{encoding:"utf8"}).trim();
const folder=resolve(process.argv[2] || "dist/HIGHGROUND");
if (existsSync(folder)) throw Error("Choose an empty destination that does not exist yet.");
const source=git("rev-parse","HEAD");
const files=["assets","css","get","js","maps","vendor",".nojekyll","index.html","play.html","sw.js","manifest.json","README.md"];
for (const f of files) git("cat-file","-e",source+":"+f);
mkdirSync(folder,{recursive:true});
const archive = folder+".tar";
if (existsSync(archive)) throw Error("Archive already exists: "+archive);
git("archive","--format=tar","--output="+archive,source,"--",...files);
try { execFileSync("tar",["-xf",archive,"-C",folder]); }
finally { unlinkSync(archive); }
writeFileSync(folder+"/release.json",JSON.stringify({source,date:git("show","-s","--format=%cI",source),tree:git("rev-parse",source+"^{tree}"),tests:"tests/release.mjs"},null,2)+"\n");
console.log("Staged "+source+" in "+folder);
