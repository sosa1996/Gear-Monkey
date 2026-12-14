import {SOURCE,SOURCE_REGISTRY,withGuideSupplements,normalizeAll,isPublishedGear,mergeReviewedDiscoveries} from "../catalog.mjs";
import {PROFILES,gearSlot} from "../engine.mjs";
// Reuse normalized data across profiles in a warm function instance.
const ttl=60*60*1000;
let cache=null,inFlight=null;
async function normalizedCatalog(force=false){
 if(!force&&cache&&Date.now()-cache.loadedAt<ttl)return cache;
 if(inFlight)return inFlight;
 inFlight=(async()=>{
  const get=async url=>{const response=await fetch(url,{signal:AbortSignal.timeout(25000),headers:{Accept:"application/json"}});if(!response.ok)throw new Error("Upstream returned "+response.status);return response.json();};
  const [raw,registry]=await Promise.all([get(SOURCE),get(SOURCE_REGISTRY)]);
  if(!Array.isArray(raw)||!Array.isArray(registry)||!registry.length)throw new Error("Invalid upstream");
  const audit={},normalized=mergeReviewedDiscoveries(normalizeAll(withGuideSupplements(raw),registry,audit));
  if(!normalized.some(i=>i.approved))throw new Error("No eligible gear records returned");
  cache={normalized,audit,rawCount:raw.length,loadedAt:Date.now()};
  return cache;
 })();
 try{return await inFlight;}finally{inFlight=null;}
}
export default async function handler(req,res){
 if(req.method!=="GET")return res.status(405).json({error:"Method not allowed"});
 try{
  const data=await normalizedCatalog(!!req.query?.refresh);
  const profile=PROFILES[req.query?.profile]||PROFILES["paladin-ret"];
  const normalized=data.normalized.filter(i=>i.classes.includes(profile.className)&&!!gearSlot(i,profile)&&(!i.armor||profile.armor.includes(i.armor)));
  const items=normalized.filter(isPublishedGear);
  if(!items.some(i=>i.approved))throw new Error("No eligible gear records returned");
  const latestUpstreamAt=items.map(i=>i.updatedAt).filter(Boolean).sort().at(-1)||null;
  // Do not give an already-aged in-memory catalog a fresh hour at the CDN.
  const remaining=Math.max(0,Math.floor((ttl-(Date.now()-data.loadedAt))/1000));
  res.setHeader("Cache-Control",req.query?.refresh?"no-store":`public, max-age=0, s-maxage=${remaining}`);
  res.status(200).json({version:"Forever",checkedAt:new Date(data.loadedAt).toISOString(),latestUpstreamAt,rawCount:data.rawCount,eligibleSourceCount:items.filter(i=>i.approved).length,researchCount:items.filter(i=>!i.approved).length,withheldSourceCount:normalized.length-items.length,dataOrigin:"wowhead-forever-cache",audit:data.audit,items});
 }catch(err){console.error("Catalog refresh",err);res.setHeader("Cache-Control","no-store");res.status(503).json({error:"Forever data refresh unavailable. Try refreshing again."})}
}
