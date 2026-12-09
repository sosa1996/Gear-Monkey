import {SOURCE,normalizeAll} from "../catalog.mjs";
import {PROFILES} from "../engine.mjs";
export default async function handler(req,res){
 if(req.method!=="GET")return res.status(405).json({error:"Method not allowed"});
 try{
  const response=await fetch(SOURCE,{signal:AbortSignal.timeout(25000),headers:{Accept:"application/json"}});
  if(!response.ok)throw new Error("Upstream returned "+response.status);
  const raw=await response.json();
  if(!Array.isArray(raw))throw new Error("Invalid upstream");
  const profile=PROFILES[req.query?.profile]||PROFILES["paladin-ret"];
  const items=normalizeAll(raw).filter(i=>i.classes.includes(profile.className)&&profile.slots.includes(i.slot)&&(!i.armor||profile.armor.includes(i.armor))&&(i.slot!=="Two-Hand"||profile.weapons.includes(i.weapon)));
  if(!items.length)throw new Error("No gear records returned");
  const latestUpstreamAt=items.map(i=>i.updatedAt).filter(Boolean).sort().at(-1)||null;
  res.setHeader("Cache-Control",req.query?.refresh?"no-store":"public, s-maxage=21600, stale-while-revalidate=60");
  res.status(200).json({version:"Forever",checkedAt:new Date().toISOString(),latestUpstreamAt,rawCount:raw.length,eligibleSourceCount:items.filter(i=>i.approved).length,items});
 }catch(err){console.error("Catalog refresh",err);res.setHeader("Cache-Control","no-store");res.status(503).json({error:"Forever data refresh unavailable. Try refreshing again."})}
}