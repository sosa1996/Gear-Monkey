import {mkdir,writeFile,rm,rename} from "node:fs/promises";
import {createHash} from "node:crypto";
import {readOwnedCache} from "../item cache/load.mjs";

const source="Napalmsteak/WoW-Classic-Item-Caches";
const root=new URL("../item cache/",import.meta.url);
const get=async url=>{
 const r=await fetch(url,{headers:{"User-Agent":"GearMonkeyItemCache/1.0",Accept:"application/json"},signal:AbortSignal.timeout(60000)});
 if(!r.ok)throw Error("Upstream HTTP "+r.status);
 return r.json();
};
const owned=await readOwnedCache();
const revision=await get("https://api.github.com/repos/"+source+"/commits/main");
if(!/^[a-f0-9]{40}$/.test(revision.sha||""))throw Error("Invalid upstream commit");
if(revision.sha===owned.manifest.upstream.commit){console.log("Upstream mirror is current");process.exit(0);}
const base="https://raw.githubusercontent.com/"+source+"/"+revision.sha+"/";
const [raw,registry]=await Promise.all([get(base+"Forever%20Cache.json"),get(base+"itemDatabaseSources.json")]);
if(!Array.isArray(raw)||raw.length<owned.raw.length*.9||!raw.every(x=>x.itemExpansion==="Forever"&&Number.isSafeInteger(x.itemId)&&x.itemId>0)||new Set(raw.map(x=>x.itemId)).size!==raw.length||!Array.isArray(registry)||!registry.some(x=>x.expansion==="Forever"))throw Error("Upstream cache validation failed; retaining mirror");
const staged=new URL("upstream-next/",root);
await rm(staged,{recursive:true,force:true});await mkdir(staged,{recursive:true});
const shards=[];
for(let start=0;start<raw.length;start+=800){
 const records=raw.slice(start,start+800),name="forever-"+String(shards.length+1).padStart(2,"0")+".json",bytes=Buffer.from(JSON.stringify(records));
 const sha=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
 await writeFile(new URL(name,staged),bytes);
 shards.push({file:"upstream/"+name,start,count:records.length,sha});
}
const manifest={...owned.manifest,upstream:{repository:source,commit:revision.sha,updatedAt:revision.commit.committer.date,originalCount:raw.length,registryCount:registry.length,shards}};
await rm(new URL("upstream/",root),{recursive:true,force:true});await rename(staged,new URL("upstream/",root));
await writeFile(new URL("itemDatabaseSources.json",root),JSON.stringify(registry));
await writeFile(new URL("manifest.json",root),JSON.stringify(manifest,null,2)+"\n");
console.log("Mirrored upstream revision "+revision.sha+" ("+raw.length+" items)");
