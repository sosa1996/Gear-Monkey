import {isCatalogGear,randomGreenAllowed} from "../catalog.mjs";
import {readOwnedCache,buildOwnedCatalog} from "../item cache/load.mjs";
import {PROFILES,gearSlot,catalogProfileId} from "../engine.mjs";
import {catalogLifetime as ttl,plannerCatalogSchema} from "../performance.mjs";
// Reuse normalized data across profiles in a warm function instance.
let cache=null,inFlight=null;
async function normalizedCatalog(force=false){
 if(!force&&cache&&Date.now()-cache.loadedAt<ttl)return cache;
 if(inFlight)return inFlight;
 inFlight=(async()=>{
  const owned=await readOwnedCache(),audit={};
  const normalized=buildOwnedCatalog(owned,audit);
  cache=createCatalogData(owned,normalized,audit);
  return cache;
 })();
 try{return await inFlight;}finally{inFlight=null;}
}
export function createCatalogData(owned,normalized,audit){
 if(!normalized.some(i=>i.approved))throw new Error("No eligible gear records returned");
 return {normalized,audit,profiles:new Map(),rawCount:owned.raw.length,loadedAt:Date.now(),upstreamUpdatedAt:owned.manifest.upstream.updatedAt,lastWowheadScan:owned.direct.lastCompleteScan};
}
function plannerItem(i){
 const {evidence,wowheadUrl,sourceVerification,guideSources,routes,updatedAt,levelScope,iconEvidence,iconFileDataIdEvidence,...item}=i;
 if(sourceVerification)item.sourceVerification={status:sourceVerification.status};
 if(guideSources?.length)item.guideSources=guideSources.slice(0,1);
 item.routes=routes.map(({evidence,repEvidence,recipeEvidence,...route})=>route);
 return item;
}
function profileCatalog(data,pid,compact){
 const key=catalogProfileId(pid)+":"+compact;
 if(data.profiles.has(key))return data.profiles.get(key);
 const p=PROFILES[pid];
 const normalized=data.normalized.filter(i=>randomGreenAllowed(i,p.className)&&i.classes.includes(p.className)&&!!gearSlot(i,p)&&(!i.armor||p.armor.includes(i.armor)));
 const items=normalized.filter(isCatalogGear);
 const eligibleSourceCount=items.filter(i=>i.approved).length;
 if(!eligibleSourceCount)throw new Error("No eligible gear records returned");
 const latestUpstreamAt=items.reduce((latest,i)=>i.updatedAt&&(!latest||i.updatedAt>latest)?i.updatedAt:latest,null);
 const result={latestUpstreamAt,eligibleSourceCount,researchCount:items.length-eligibleSourceCount,
  withheldSourceCount:normalized.length-items.length,items:compact?items.map(plannerItem):items};
 data.profiles.set(key,result);
 return result;
}
export function catalogPayload(data,pid,compact){
 const catalog=profileCatalog(data,pid,compact);
 return {version:"Forever",checkedAt:new Date(data.loadedAt).toISOString(),rawCount:data.rawCount,
  dataOrigin:"repository-owned-cache",upstreamUpdatedAt:data.upstreamUpdatedAt,lastWowheadScan:data.lastWowheadScan,
  ...(compact?{}:{audit:data.audit}),...catalog};
}
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="GET"){
  res.setHeader("Allow","GET");
  return res.status(405).json({error:"Method not allowed"});
 }
 const pid=req.query?.profile??"paladin-ret";
 if(typeof pid!=="string"||!Object.hasOwn(PROFILES,pid))return res.status(400).json({error:"Unknown gear profile"});
 try{
  const data=await normalizedCatalog(!!req.query?.refresh);
  const compact=req.query?.schema===String(plannerCatalogSchema);
  const catalog=catalogPayload(data,pid,compact);
  // The CDN only gets the remaining lifetime of this in-memory catalog.
  const remaining=Math.max(0,Math.floor((ttl-(Date.now()-data.loadedAt))/1000));
  res.setHeader("Cache-Control",req.query?.refresh?"no-store":`public, max-age=0, s-maxage=${remaining}`);
  res.status(200).json(catalog);
 }catch(err){console.error("Catalog refresh",err);res.setHeader("Cache-Control","no-store");res.status(503).json({error:"Forever data refresh unavailable. Try refreshing again."})}
}
