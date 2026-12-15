import {isCatalogGear,randomGreenAllowed} from "../catalog.mjs";
import {readOwnedCache,buildOwnedCatalog} from "../item cache/load.mjs";
import {PROFILES,gearSlot} from "../engine.mjs";
import {catalogLifetime as ttl} from "../performance.mjs";
// Reuse normalized data across profiles in a warm function instance.
let cache=null,inFlight=null;
async function normalizedCatalog(force=false){
 if(!force&&cache&&Date.now()-cache.loadedAt<ttl)return cache;
 if(inFlight)return inFlight;
 inFlight=(async()=>{
  const owned=await readOwnedCache(),audit={};
  const normalized=buildOwnedCatalog(owned,audit);
  if(!normalized.some(i=>i.approved))throw new Error("No eligible gear records returned");
  cache={normalized,audit,rawCount:owned.raw.length,loadedAt:Date.now(),upstreamUpdatedAt:owned.manifest.upstream.updatedAt,lastWowheadScan:owned.direct.lastCompleteScan};
  return cache;
 })();
 try{return await inFlight;}finally{inFlight=null;}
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
  const profile=PROFILES[pid];
  const normalized=data.normalized.filter(i=>randomGreenAllowed(i,profile.className)&&i.classes.includes(profile.className)&&!!gearSlot(i,profile)&&(!i.armor||profile.armor.includes(i.armor)));
  const items=normalized.filter(isCatalogGear);
  if(!items.some(i=>i.approved))throw new Error("No eligible gear records returned");
  const latestUpstreamAt=items.map(i=>i.updatedAt).filter(Boolean).sort().at(-1)||null;
  // The CDN only gets the remaining lifetime of this in-memory catalog.
  const remaining=Math.max(0,Math.floor((ttl-(Date.now()-data.loadedAt))/1000));
  res.setHeader("Cache-Control",req.query?.refresh?"no-store":`public, max-age=0, s-maxage=${remaining}`);
  res.status(200).json({version:"Forever",checkedAt:new Date(data.loadedAt).toISOString(),latestUpstreamAt,rawCount:data.rawCount,eligibleSourceCount:items.filter(i=>i.approved).length,researchCount:items.filter(i=>!i.approved).length,withheldSourceCount:normalized.length-items.length,dataOrigin:"repository-owned-cache",upstreamUpdatedAt:data.upstreamUpdatedAt,lastWowheadScan:data.lastWowheadScan,audit:data.audit,items});
 }catch(err){console.error("Catalog refresh",err);res.setHeader("Cache-Control","no-store");res.status(503).json({error:"Forever data refresh unavailable. Try refreshing again."})}
}
