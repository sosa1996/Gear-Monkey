import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { gunzipSync, gzipSync } from "node:zlib";
import { wowSimsRelease } from "../simulation-release.mjs";
import { simAdvancedData,talentClasses } from "./wowsims-advanced-data.mjs";
import { comparisonProtos } from "./wowsims-apl-schema.mjs";
import { enchantDataModule,plannerEnchantData,simEnchantData } from "./wowsims-enchant-data.mjs";

const assets = new URL("../assets/wowsims/", import.meta.url);
const sourceFile = new URL("../simulation-release.mjs", import.meta.url);
const verifyOnly = process.argv.includes("--verify-upstream");
const raw = "https://raw.githubusercontent.com/";
const api = "https://api.github.com/repos/";
const commitPattern = /^[a-f0-9]{40}$/;
const tagPattern = /^v\d+\.\d+\.\d+$/;
const itemFields = [
 "id","name","type","armorType","weaponType","handType","rangedWeaponType","qualityModifier",
 "weaponSpeed","setName","setId","scalingOptions","itemEffects","limitCategory","unique","pseudoStats",
 "classAllowlist","spellSchool"
];

async function request(url) {
 const response = await fetch(url, {
  headers:{"User-Agent":"Gear-Monkey WoWSims sync"},
  signal:AbortSignal.timeout(30000)
 });
 if(!response.ok)throw new Error(url+" returned HTTP "+response.status);
 return response;
}
const json = async url => (await request(url)).json();
const bytes = async url => Buffer.from(await (await request(url)).arrayBuffer());

function engineGoVersion(engine) {
 const text = engine.toString("latin1");
 const versions = new Set([...text.matchAll(/hostedtoolcache\/go\/(\d+\.\d+\.\d+)\//g)].map(match=>match[1]));
 assert.equal(versions.size,1,"Expected one Go toolchain version in the WoWSims engine.");
 return "go"+versions.values().next().value;
}

function simDatabase(core, leftovers) {
 for(const key of ["items","randomSuffixes","itemEffectRandPropPoints","consumables","spellEffects"]){
  assert.ok(Array.isArray(core[key])&&core[key].length,"Missing WoWSims database field "+key);
 }
 assert.ok(Array.isArray(leftovers.items),"Missing WoWSims leftover items.");
 const records = new Map();
 for(const item of [...leftovers.items,...core.items]){
  if(Number.isInteger(item.id)&&item.scalingOptions&&Object.keys(item.scalingOptions).length){
   records.set(item.id,Object.fromEntries(itemFields.filter(key=>item[key]!==undefined).map(key=>[key,item[key]])));
  }
 }
 return {
  items:[...records.values()].sort((a,b)=>a.id-b.id),randomSuffixes:core.randomSuffixes,
  enchants:simEnchantData(core),
  itemEffectRandPropPoints:core.itemEffectRandPropPoints,consumables:core.consumables,spellEffects:core.spellEffects
 };
}

async function verifyEngine(runtime, engine, database) {
 const [{ PROFILES }, { simulationRequest, simulationSummary }, fixtures, presetsZip] = await Promise.all([
  import("../engine.mjs"),import("../simulation.mjs"),
  readFile(new URL("./wowsims-reference-gear.json",import.meta.url),"utf8"),
  readFile(new URL("sim-presets.json.gz",assets))
 ]);
 const sets = JSON.parse(fixtures);
 const presets = JSON.parse(gunzipSync(presetsZip));
 const variants={"rogue-sub":"rogue-daggers","warrior-fury-2h":"warrior-fury"};
 const profiles = [...Object.keys(PROFILES).filter(id=>id!=="druid-resto"),...Object.keys(variants)];
 assert.deepEqual(Object.keys(presets).sort(),[...profiles].sort(),"WoWSims preset coverage changed.");

 await import("data:text/javascript;base64,"+runtime.toString("base64"));
 const go = new globalThis.Go();
 const ready = Promise.withResolvers();
 const timer = setTimeout(()=>ready.reject(new Error("WoWSims did not start.")),10000);
 globalThis.wasmready = ready.resolve;
 try {
  const {instance} = await WebAssembly.instantiate(engine,go.importObject);
  go.run(instance).then(()=>ready.reject(new Error("WoWSims stopped.")),ready.reject);
  await ready.promise;
 } finally {
  clearTimeout(timer);
 }

 for(const id of profiles){
  const role = PROFILES[variants[id]??id].role;
  const {race,items} = sets[id==="warrior-fury-2h"?"warrior-arms":id];
  const request = simulationRequest({preset:id,role,race,items,names:{}},presets,database,12);
  const rawResult = globalThis.raidSimJson(JSON.stringify(request));
  try {
   const summary = simulationSummary(rawResult?JSON.parse(rawResult):null,request,role);
   assert.ok(summary.metrics[0][1]>0,"Expected a positive "+summary.metrics[0][0]+" result.");
  } catch(error) {
   throw new Error("WoWSims rejected "+id+": "+error.message,{cause:error});
  }
 }
 console.log("Verified "+profiles.length+" WoWSims presets with damage, tank and healing simulations.");
}

const live = await json("https://www.wowsims.com/forever/version.json");
assert.match(live.commit,commitPattern,"WoWSims did not return a valid deployed source commit.");
if(live.commit===wowSimsRelease.sourceCommit&&!verifyOnly){
 console.log("Gear Monkey already has the live WoWSims build "+wowSimsRelease.version+".");
 process.exit(0);
}

const pages = await json(api+"wowsims/pages-deploy/git/ref/heads/main");
const pagesCommit = pages.object?.sha;
assert.match(pagesCommit,commitPattern,"WoWSims Pages did not return a valid build commit.");
const published = raw+"wowsims/pages-deploy/"+pagesCommit+"/forever/";
const pinned = await json(published+"version.json");
if(pinned.commit!==live.commit){
 throw new Error("The live WoWSims site and its published artifacts are between deployments. The next check can retry.");
}

const [engineZip,core,leftovers,release,mit] = await Promise.all([
 bytes(published+"lib.wasm.gz"),json(published+"assets/database/db.json"),
 json(published+"assets/database/leftover_db.json"),json(api+"wowsims/forever/releases/latest"),
 bytes(raw+"wowsims/forever/"+live.commit+"/LICENSE")
]);
const engine = gunzipSync(engineZip,{maxOutputLength:96*1024*1024});
const goVersion = engineGoVersion(engine);
const goSource = raw+"golang/go/"+goVersion+"/";
const [runtime,goLicense] = await Promise.all([bytes(goSource+"lib/wasm/wasm_exec.js"),bytes(goSource+"LICENSE")]);
const stable = tagPattern.test(release.tag_name)&&
 (release.target_commitish===live.commit||
  !commitPattern.test(release.target_commitish)&&(await json(api+"wowsims/forever/commits/"+release.tag_name)).sha===live.commit);
const version = stable?release.tag_name:"web-"+live.commit.slice(0,12);
const candidate = {
 version,sourceCommit:live.commit,pagesCommit,goVersion,
 engineSha256:createHash("sha256").update(engineZip).digest("hex")
};
const database = simDatabase(core,leftovers);
const trees = Object.fromEntries(await Promise.all(talentClasses.map(async className=>
 [className,await json(raw+"wowsims/forever/"+live.commit+"/ui/sim/talents/trees/"+className+".json")])));
const protos = await Promise.all(comparisonProtos.map(async file=>(await request(raw+"wowsims/forever/"+live.commit+"/proto/"+file+".proto")).text()));
const [tooltips,extraTooltips,auraSource,enchantDescriptions] = await Promise.all([
 json(published+"assets/database/tooltips.json"),json(published+"assets/database/tooltips_extra.json"),
 request(raw+"wowsims/forever/"+live.commit+"/ui/features/settings/model/buffs_debuffs_auto_gen.ts").then(response=>response.text()),
 json(raw+"wowsims/forever/"+live.commit+"/assets/enchants/descriptions.json")
]);
const advanced = simAdvancedData(core,trees,protos,leftovers.items,tooltips,extraTooltips,auraSource);
await verifyEngine(runtime,engine,database);
console.log("Checked WoWSims "+version+" from "+live.commit+".");
if(verifyOnly)process.exit(0);

await Promise.all([
 writeFile(new URL("engine-"+version+".wasm.gz",assets),engineZip),
 writeFile(new URL("sim-data-"+version+".json.gz",assets),gzipSync(JSON.stringify(database),{level:9})),
 writeFile(new URL("sim-advanced-"+version+".json.gz",assets),gzipSync(JSON.stringify(advanced),{level:9})),
 writeFile(new URL("enchant-data.mjs",assets),enchantDataModule(plannerEnchantData(core,enchantDescriptions,tooltips,extraTooltips),version)),
 writeFile(new URL("wasm_exec-"+version+".js",assets),runtime),
 writeFile(new URL("LICENSE-WoWSims.txt",assets),mit),
 writeFile(new URL("LICENSE-Go.txt",assets),goLicense)
]);
await writeFile(sourceFile,"export const wowSimsRelease = "+JSON.stringify(candidate,null,1)+";\n");

if(version!==wowSimsRelease.version){
 await Promise.all([
  unlink(new URL("engine-"+wowSimsRelease.version+".wasm.gz",assets)),
  unlink(new URL("sim-data-"+wowSimsRelease.version+".json.gz",assets)),
  unlink(new URL("sim-advanced-"+wowSimsRelease.version+".json.gz",assets)),
  unlink(new URL("wasm_exec-"+wowSimsRelease.version+".js",assets))
 ]);
}
