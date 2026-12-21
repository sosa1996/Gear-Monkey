import {mergeReviewedDiscoveries} from "./catalog.mjs";
import {copyFile,cp,mkdir,readFile,writeFile,readdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import {gunzipSync} from "node:zlib";
import {publishEquipmentIcons,reviewedIconIndex} from "./scripts/publish-equipment-icons.mjs";
import {readOwnedCache,buildOwnedCatalog} from "./item cache/load.mjs";
import {catalogAuditReport} from "./scripts/catalog-audit.mjs";
import {catalogPayload,createCatalogData} from "./api/catalog.js";
import {PROFILES,catalogProfileId} from "./engine.mjs";
import {plannerCatalogSchema} from "./performance.mjs";
import {wowSimsRelease} from "./simulation-release.mjs";
const pages=process.argv.includes("--pages");
const output=pages?"dist-pages":"dist";
const names=["index.html","app.mjs","engine.mjs","enchants.mjs","enchant-effects.mjs","enchant-reference.mjs","assets/wowsims/enchant-data.mjs","catalog.mjs","ui.mjs","guide-data.mjs","rogue-procs.mjs","trinket-effects.mjs","trinket-reference.mjs","sets.mjs","hunter-talents.mjs","performance.mjs","optimizer-worker.mjs","armor-effects.mjs","weight-presets.mjs","simulation.mjs","simulation-worker.mjs","simulation-precision.mjs","simulation-cache.mjs","simulation-config.mjs","simulation-details.mjs","simulation-advanced.mjs","simulation-editor-controls.mjs","simulation-talent-editor.mjs","simulation-consumables-editor.mjs","simulation-consumable-order.mjs","simulation-aura-editor.mjs","simulation-rotation-editor.mjs","simulation-tooltip-text.mjs","simulation-link.mjs","simulation-release.mjs"];
const sources=Object.fromEntries(await Promise.all(names.map(async name=>[name,await readFile(name,"utf8")])));
const downrankingDigest=createHash("sha256");
const downrankingFiles=(await readdir("downranking",{recursive:true,withFileTypes:true}))
 .filter(entry=>entry.isFile()).map(({parentPath,name})=>(parentPath+"/"+name).replaceAll("\\","/")).sort();
for(const file of downrankingFiles)downrankingDigest.update(file).update(await readFile(file));
const downrankingFolder="downranking/"+downrankingDigest.digest("hex").slice(0,12);
sources["app.mjs"]=sources["app.mjs"].replace('/* DOWNRANKING_PATH */"./downranking/"',JSON.stringify("./"+downrankingFolder+"/"));
const simulatorDigest=createHash("sha256");
for(const [name,source] of Object.entries(sources))if(name.startsWith("simulation")||name==="enchants.mjs"||name==="assets/wowsims/enchant-data.mjs")simulatorDigest.update(source);
for(const file of ["sim-presets.json.gz","sim-data-"+wowSimsRelease.version+".json.gz","sim-advanced-"+wowSimsRelease.version+".json.gz",
 "engine-"+wowSimsRelease.version+".wasm.gz","wasm_exec-"+wowSimsRelease.version+".js"]){
 simulatorDigest.update(await readFile("assets/wowsims/"+file));
}
sources["simulation.mjs"]=sources["simulation.mjs"].replace("/* SIMULATION_CACHE_BUILD */null",JSON.stringify(simulatorDigest.digest("hex")));
const iconDir="item cache/icons";
const iconFiles=(await readdir(iconDir,{withFileTypes:true})).filter(entry=>entry.isFile()&&/^(?:[a-z0-9_]+|item-\d+)\.jpg$|^missing\.svg$/.test(entry.name)).map(entry=>entry.name).sort();
if(!iconFiles.includes("missing.svg"))throw Error("Missing local item icon placeholder");
await mkdir(output+"/assets/item-icons",{recursive:true});
for(const file of iconFiles)await copyFile(iconDir+"/"+file,output+"/assets/item-icons/"+file);
const snapshot=mergeReviewedDiscoveries(JSON.parse(gunzipSync(await readFile("guide-snapshot.json.gz"))));
const owned=await readOwnedCache();
const audit={};
const fullCatalog=buildOwnedCatalog(owned,audit);
const report=catalogAuditReport(owned,fullCatalog,audit);
console.log("Full catalog audit: "+JSON.stringify(report.summary));
await writeFile(output+"/catalog-audit.json",JSON.stringify(report));
await copyFile("catalog-audit.html",output+"/catalog-audit.html");
const imported=await publishEquipmentIcons(iconDir,output+"/assets/item-icons",[...owned.raw,...owned.reviewed,...owned.direct.records,...snapshot],new Set(iconFiles));
iconFiles.push(...imported);
iconFiles.sort();
const availableIcons=new Set(iconFiles),reviewedIcons=reviewedIconIndex(owned.reviewed,availableIcons);
sources["app.mjs"]=sources["app.mjs"].replace("/* ITEM_ICON_CACHE */[]",JSON.stringify(iconFiles)).replace("/* REVIEWED_ICON_CACHE */{}",JSON.stringify(reviewedIcons));
sources["simulation-editor-controls.mjs"]=sources["simulation-editor-controls.mjs"].replace("/* SIM_ICON_CACHE */[]",JSON.stringify(iconFiles));
if(pages){
 sources["app.mjs"]=sources["app.mjs"].replace("/* STATIC_CATALOG */false","true");
 sources["index.html"]=sources["index.html"].replace("</head>",
  '<meta name="google-site-verification" content="S5UuyQfOUSpF76O3tasFbkBHgf-wW0H_GyLSEpdJPNI">\n</head>');
 for(const file of ["robots.txt","sitemap.txt","sitemap.xml"])await copyFile(file,output+"/"+file);
 const catalogs=output+"/catalog/"+plannerCatalogSchema;
 const data=createCatalogData(owned,fullCatalog,audit);
 await mkdir(catalogs,{recursive:true});
 for(const id of new Set(Object.keys(PROFILES).map(catalogProfileId))){
  const {checkedAt,...payload}=catalogPayload(data,id,true);
  await writeFile(catalogs+"/"+id+".json",JSON.stringify(payload));
 }
 await writeFile(output+"/.nojekyll","");
}
const uncovered=owned.reviewed.filter(i=>!availableIcons.has("item-"+i.id+".jpg")&&!reviewedIcons[i.id]);
console.log("Reviewed item artwork: "+(owned.reviewed.length-uncovered.length)+"/"+owned.reviewed.length+" available locally");
if(uncovered.length)console.warn("Reviewed items without local artwork: "+uncovered.map(i=>i.id+" "+i.name).join("; "));
const version=createHash("sha256").update(JSON.stringify(sources)).digest("hex").slice(0,12);
const entryFiles=new Set(names);
const rewrite=source=>source.replace(/(["'])\.\/((?:assets\/wowsims\/)?[a-z-]+)\.mjs\1/g,(original,quote,name)=>
 entryFiles.has(name+".mjs")?quote+"./"+name+"."+version+".mjs"+quote:original);
for(const file of ["favicon.ico","favicon-96.png"])await copyFile(file,output+"/"+file);
await cp("downranking",output+"/downranking",{recursive:true});
await cp("downranking",output+"/"+downrankingFolder,{recursive:true});
await copyFile("tier-one-wowsims.csv",output+"/tier-one-wowsims.csv");
await mkdir(output+"/assets/horde",{recursive:true});
for(const asset of ["theme.css","frame.webp","original-monkey.png"]){
 await copyFile("assets/horde/"+asset,output+"/assets/horde/"+asset);
}
await mkdir(output+"/assets/wowsims",{recursive:true});
for(const asset of await readdir("assets/wowsims")){
 if(!entryFiles.has("assets/wowsims/"+asset))await copyFile("assets/wowsims/"+asset,output+"/assets/wowsims/"+asset);
}
await writeFile(output+"/guide-snapshot.json",JSON.stringify(fullCatalog));
for(const name of names){
 const content=rewrite(sources[name]);
 await writeFile(output+"/"+name,content);
 if(name.endsWith(".mjs"))await writeFile(output+"/"+name.replace(".mjs","."+version+".mjs"),content);
}
