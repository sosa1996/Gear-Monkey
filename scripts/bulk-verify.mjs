import {mkdir,writeFile,rename} from "node:fs/promises";
import {createHash} from "node:crypto";
import {gunzipSync} from "node:zlib";
import {readOwnedCache,buildOwnedCatalog} from "../item cache/load.mjs";
import {playerRecordReason,randomGreenAllowed} from "../catalog.mjs";
import {verifyBulk} from "./bulk-verification-core.mjs";
import {makeSourceSnapshot} from "./source-evidence.mjs";
const ROOT=new URL("../verification cache/",import.meta.url);
const API="https://gblaku.github.io/wow-forever-kb/api/";
const DB="https://github.com/foreverfraddons/forever-db/releases/latest/download/forever.json.gz";
const sha=x=>createHash("sha256").update(x).digest("hex");
async function atomic(name,value){
 const file=new URL(name,ROOT),tmp=new URL(name+".tmp",ROOT);
 await writeFile(tmp,JSON.stringify(value)+"\n");await rename(tmp,file);
}
async function download(url,gzip=false){
 const res=await fetch(url,{signal:AbortSignal.timeout(120000),headers:{"User-Agent":"GearMonkey-BulkVerification/1.0","Accept":gzip?"application/octet-stream":"application/json"}});
 if(!res.ok)throw Error("HTTP "+res.status+" "+url);
 const bytes=Buffer.from(await res.arrayBuffer());
 if(bytes.length>150*1024*1024)throw Error("Download too large: "+url);
 const json=JSON.parse((gzip?gunzipSync(bytes,{maxOutputLength:512*1024*1024}):bytes).toString("utf8"));
 return {json,sha256:sha(bytes),url};
}
async function loadKB(){
 const meta=await download(API+"meta.json");
 if(meta.json.game!=="World of Warcraft: Forever")throw Error("Unexpected KB game");
 const [items,quests,sources]=await Promise.all(["items.json","quests.json","item_sources.json"].map(s=>download(API+s)));
 const endMeta=await download(API+"meta.json");
 if(meta.sha256!==endMeta.sha256)throw Error("KB changed during download; retry on next run");
 for(const [key,x] of [["items",items],["quests",quests],["item_sources",sources]])if(!Array.isArray(x.json)||x.json.length!==meta.json.counts?.[key])throw Error("KB count mismatch: "+key);
 return {items:items.json,quests:quests.json,sources:sources.json,metadata:{build:meta.json.client_build,generated:meta.json.generated_utc,sha256:[meta,items,quests,sources].map(x=>({url:x.url,sha256:x.sha256}))}};
}
async function loadDB(){
 const data=await download(DB,true);
 if(Number(data.json.meta?.schema)!==1||!data.json.item||!data.json.quest||!data.json.rew)throw Error("Unexpected ForeverDB schema");
 return {db:data.json,metadata:{build:data.json.meta.build,sha256:data.sha256,url:data.url}};
}
await mkdir(ROOT,{recursive:true});
const owned=await readOwnedCache(),audit={},catalog=buildOwnedCatalog({...owned,sourceEvidence:null},audit),errors={};
const [kb,forever]=await Promise.all([loadKB().catch(e=>{errors.knowledgeBase=String(e.message);return null}),loadDB().catch(e=>{errors.foreverDB=String(e.message);return null})]);
const scannedAt=new Date().toISOString();
if(!kb&&!forever){
 await atomic("last-attempt.json",{scannedAt,errors,success:false});
 throw Error("Both external feeds failed; no previous report was overwritten");
}
const report=verifyBulk({raw:owned.raw,catalog,reviewed:owned.reviewed,direct:owned.direct.records,kb,db:forever?.db,reject:r=>playerRecordReason(r)||(!randomGreenAllowed({id:r.itemId,quality:Number(r.tooltipHtml?.match(/<b class="q(\d)">/)?.[1]),tooltip:r.tooltipHtml})?"random-green-not-in-class-guide":null)});
const summary={...report.summary,randomGreenExcluded:audit.randomGreenExcluded||0,scannedAt,localCommit:process.env.GITHUB_SHA||null,sourceVersions:{wowheadCache:owned.manifest.upstream,knowledgeBase:kb?.metadata||null,foreverDB:forever?.metadata||null},errors,completeSources:!!kb&&!!forever,lastCompleteWowheadScan:owned.direct.lastCompleteScan||null};
await atomic("last-attempt.json",{scannedAt,errors,success:!!kb&&!!forever});
if(!kb||!forever){
 await atomic("partial-report.json",{summary,rows:report.rows});
 console.warn(JSON.stringify(summary));
 throw Error("One source failed; retained last successful report");
}
await atomic("report.json",{summary,rows:report.rows});
await atomic("summary.json",summary);
const snapshot=makeSourceSnapshot(catalog,report,{db:forever.db,kb});
await atomic("source-evidence.json",snapshot);
console.log("Source evidence: "+JSON.stringify({items:Object.keys(snapshot.items).length,observed:Object.values(snapshot.items).filter(x=>x.status==="observed").length,corroborated:Object.values(snapshot.items).filter(x=>x.status==="corroborated").length,promotable:Object.values(snapshot.items).filter(x=>x.route).length}));
console.log(JSON.stringify(summary));
