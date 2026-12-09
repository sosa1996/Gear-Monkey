import {SOURCE,SOURCE_REGISTRY,normalizeAll,isPublishedGear} from "../catalog.mjs";
import {PROFILES} from "../engine.mjs";
export default async function handler(req,res){
 if(req.method!=="GET")return res.status(405).json({error:"Method not allowed"});
 try{
  const get=async url=>{const response=await fetch(url,{signal:AbortSignal.timeout(25000),headers:{Accept:"application/json"}});if(!response.ok)throw new Error("Upstream returned "+response.status);return response.json();};
  const [raw,registry]=await Promise.all([get(SOURCE),get(SOURCE_REGISTRY)]);
  if(!Array.isArray(raw)||!Array.isArray(registry)||!registry.length)throw new Error("Invalid upstream");
  const audit={};
  const profile=PROFILES[req.query?.profile]||PROFILES["paladin-ret"];
  const normalized=normalizeAll(raw,registry,audit).filter(i=>i.classes.includes(profile.className)&&profile.slots.includes(i.slot)&&(!i.armor||profile.armor.includes(i.armor))&&(i.slot!=="Two-Hand"||profile.weapons.includes(i.weapon)));
  const items=normalized.filter(isPublishedGear);
  if(!items.some(i=>i.approved))throw new Error("No eligible gear records returned");
  const latestUpstreamAt=items.map(i=>i.updatedAt).filter(Boolean).sort().at(-1)||null;
  res.setHeader("Cache-Control",req.query?.refresh?"no-store":"public, s-maxage=21600, stale-while-revalidate=60");
  res.status(200).json({version:"Forever",checkedAt:new Date().toISOString(),latestUpstreamAt,rawCount:raw.length,eligibleSourceCount:items.filter(i=>i.approved).length,researchCount:items.filter(i=>!i.approved).length,withheldSourceCount:normalized.length-items.length,dataOrigin:"wowhead-forever-cache",audit,items});
 }catch(err){console.error("Catalog refresh",err);res.setHeader("Cache-Control","no-store");res.status(503).json({error:"Forever data refresh unavailable. Try refreshing again."})}
}