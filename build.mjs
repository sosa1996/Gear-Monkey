import {mergeReviewedDiscoveries} from "./catalog.mjs";
import {copyFile,mkdir,readFile,writeFile,readdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import {gunzipSync} from "node:zlib";
import {publishEquipmentIcons,reviewedIconIndex} from "./scripts/publish-equipment-icons.mjs";
import {readOwnedCache,buildOwnedCatalog} from "./item cache/load.mjs";
import {catalogAuditReport} from "./scripts/catalog-audit.mjs";
const names=["index.html","app.mjs","engine.mjs","catalog.mjs","ui.mjs","guide-data.mjs","rogue-procs.mjs","sets.mjs","hunter-talents.mjs","performance.mjs","optimizer-worker.mjs","armor-effects.mjs","weight-presets.mjs"];
const sources=Object.fromEntries(await Promise.all(names.map(async name=>[name,await readFile(name,"utf8")])));
const iconDir="item cache/icons";
const iconFiles=(await readdir(iconDir,{withFileTypes:true})).filter(entry=>entry.isFile()&&/^(?:[a-z0-9_]+|item-\d+)\.jpg$|^missing\.svg$/.test(entry.name)).map(entry=>entry.name).sort();
if(!iconFiles.includes("missing.svg"))throw Error("Missing local item icon placeholder");
await mkdir("dist/assets/item-icons",{recursive:true});
for(const file of iconFiles)await copyFile(iconDir+"/"+file,"dist/assets/item-icons/"+file);
const snapshot=mergeReviewedDiscoveries(JSON.parse(gunzipSync(await readFile("guide-snapshot.json.gz"))));
const owned=await readOwnedCache();
const audit={};
const fullCatalog=buildOwnedCatalog(owned,audit);
const report=catalogAuditReport(owned,fullCatalog,audit);
console.log("Full catalog audit: "+JSON.stringify(report.summary));
await mkdir("dist",{recursive:true});
await writeFile("dist/catalog-audit.json",JSON.stringify(report));
await copyFile("catalog-audit.html","dist/catalog-audit.html");
const imported=await publishEquipmentIcons(iconDir,"dist/assets/item-icons",[...owned.raw,...owned.reviewed,...owned.direct.records,...snapshot],new Set(iconFiles));
iconFiles.push(...imported);
iconFiles.sort();
const availableIcons=new Set(iconFiles),reviewedIcons=reviewedIconIndex(owned.reviewed,availableIcons);
sources["app.mjs"]=sources["app.mjs"].replace("/* ITEM_ICON_CACHE */[]",JSON.stringify(iconFiles)).replace("/* REVIEWED_ICON_CACHE */{}",JSON.stringify(reviewedIcons));
const uncovered=owned.reviewed.filter(i=>!availableIcons.has("item-"+i.id+".jpg")&&!reviewedIcons[i.id]);
console.log("Reviewed item artwork: "+(owned.reviewed.length-uncovered.length)+"/"+owned.reviewed.length+" available locally");
if(uncovered.length)console.warn("Reviewed items without local artwork: "+uncovered.map(i=>i.id+" "+i.name).join("; "));
const version=createHash("sha256").update(JSON.stringify(sources)).digest("hex").slice(0,12);
const rewrite=source=>source.replace(/(["'])\.\/(app|engine|catalog|ui|guide-data|rogue-procs|sets|hunter-talents|performance|optimizer-worker|armor-effects|weight-presets)\.mjs\1/g,(_,quote,name)=>quote+"./"+name+"."+version+".mjs"+quote);
await mkdir("dist",{recursive:true});
await copyFile("favicon.ico","dist/favicon.ico");
await copyFile("tier-one-wowsims.csv","dist/tier-one-wowsims.csv");
await mkdir("dist/assets/horde",{recursive:true});
for(const asset of ["theme.css","frame.webp","original-monkey.png"]){
 await copyFile("assets/horde/"+asset,"dist/assets/horde/"+asset);
}
await writeFile("dist/guide-snapshot.json",JSON.stringify(fullCatalog));
for(const name of names){
 const content=rewrite(sources[name]);
 await writeFile("dist/"+name,content);
 if(name.endsWith(".mjs"))await writeFile("dist/"+name.replace(".mjs","."+version+".mjs"),content);
}
