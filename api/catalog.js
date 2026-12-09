import {SOURCE,APPROVALS,normalize} from "../catalog.mjs";
export default async function handler(req,res){
 if(req.method!=="GET")return res.status(405).json({error:"Method not allowed"});
 try{
  const response=await fetch(SOURCE,{signal:AbortSignal.timeout(20000),headers:{Accept:"application/json"}});
  if(!response.ok)throw new Error("Upstream returned "+response.status);
  const raw=await response.json();
  if(!Array.isArray(raw))throw new Error("Invalid upstream");
  const items=normalize(raw,APPROVALS);
  if(!items.length)throw new Error("No approved records returned");
  const latestUpstreamAt=items.map(i=>i.updatedAt).filter(Boolean).sort().at(-1)||null;
  res.setHeader("Cache-Control","public, s-maxage=21600, stale-while-revalidate=60");
  res.status(200).json({version:"Forever",checkedAt:new Date().toISOString(),latestUpstreamAt,items});
 }catch{res.setHeader("Cache-Control","no-store");res.status(503).json({error:"Forever data refresh unavailable. No unreviewed items returned."})}
}