import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {attachSourceEvidence} from "../scripts/source-evidence.mjs";
import {playerRecordReason,normalizeAll,withGuideSupplements,mergeReviewedDiscoveries,isPublishedGear,raidGatedItem,realItemIcon,retainItemIcon} from "../catalog.mjs";
const root=new URL("./",import.meta.url);
export const readCacheJson=async(file)=>JSON.parse(await readFile(new URL(file,root),"utf8"));
export async function readOwnedCache(){
 const manifest=await readCacheJson("manifest.json");
 if(manifest.version!=="Forever"||!Array.isArray(manifest.upstream?.shards)||!manifest.upstream.shards.length)throw Error("Invalid Forever cache manifest");
 const chunks=await Promise.all(manifest.upstream.shards.map(async (part)=>{
  if(!/^upstream\/forever-\d+\.json$/.test(part.file))throw Error("Invalid cache shard name");
  const bytes=await readFile(new URL(part.file,root));
  const sha=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
  if(sha!==part.sha)throw Error("Cache shard integrity mismatch: "+part.file);
  const rows=JSON.parse(bytes);
  if(!Array.isArray(rows)||rows.length!==part.count)throw Error("Cache shard count mismatch");
  return rows;
 }));
 const raw=chunks.flat(),registry=await readCacheJson("itemDatabaseSources.json"),reviewed=await readCacheJson("reviewed-discoveries.json"),direct=await readCacheJson("wowhead-direct.json");
 if(raw.length!==manifest.upstream.originalCount||new Set(raw.map(r=>r.itemId)).size!==raw.length||!Array.isArray(registry)||registry.length!==manifest.upstream.registryCount||!Array.isArray(reviewed)||reviewed.length!==manifest.reviewed.count||direct.version!=="Forever"||!Array.isArray(direct.records))throw Error("Incomplete Forever cache");
 const sourceEvidence=await readCacheJson("source-evidence.json").catch(e=>{if(e.code==="ENOENT")return null;throw e;});
 return {manifest,raw,registry,reviewed,direct,sourceEvidence};
}
// A tooltip confirms identity and stats, not where or whether an item drops.
// Preserve the independently reviewed acquisition routes for existing IDs.
export function mergeDirectRecords(raw,direct){
 const items=new Map(raw.map(i=>[i.itemId,i]));
 for(const row of direct){
  if(playerRecordReason(row))continue;
  const old=items.get(row.itemId);
  if(old&&old.name!==row.name)continue;
  items.set(row.itemId,old?{...old,tooltipHtml:row.tooltipHtml,iconName:realItemIcon(row.iconName)?row.iconName:old.iconName,lastUpdatedAt:row.lastUpdatedAt}:{
   ...row,sourceKeys:[],sourceLabels:[],sourceTypes:[],sourcePhases:[],bossNames:[]
  });
 }
 return [...items.values()];
}
export function buildOwnedCatalog({raw,registry,reviewed,direct,sourceEvidence},audit={}){
 const fresh=direct.records.filter(r=>!playerRecordReason(r));
 const merged=mergeDirectRecords(raw,fresh);
 const parsed=normalizeAll(withGuideSupplements(merged),registry,audit);
 const byId=new Map(mergeReviewedDiscoveries(parsed).map(i=>[i.id,i]));
 // The repository's reviewed cache records are authoritative for raid routes.
 for(const review of reviewed){
  const old=byId.get(review.id);
  if(review.raidHints||!old?.approved)byId.set(review.id,raidGatedItem(retainItemIcon(review,old)));
  else byId.set(review.id,retainItemIcon(old,review));
 }
 const directIds=new Set(fresh.map(r=>r.itemId));
 for(const item of parsed){
  if(!directIds.has(item.id))continue;
  const old=byId.get(item.id);
  if(!old?.approved||old.name!==item.name||old.slot!==item.slot||old.weapon!==item.weapon||old.armor!==item.armor)continue;
  byId.set(item.id,raidGatedItem({...old,stats:item.stats,tooltip:item.tooltip,quality:item.quality,icon:realItemIcon(item.icon)?item.icon:old.icon,itemLevel:item.itemLevel,requiredLevel:item.requiredLevel,speed:item.speed,classes:item.classes,uniqueGroup:item.uniqueGroup||old.uniqueGroup,updatedAt:item.updatedAt}));
 }
 // Prefer the actual cached Wowhead tooltip over a compact reviewed summary
 // when the identity, equipment type and all scored stats agree.
 for(const item of parsed){
  const old=byId.get(item.id);
  if(!old||old.name!==item.name||old.slot!==item.slot||old.weapon!==item.weapon||old.armor!==item.armor)continue;
  const rows=String(old.tooltip||"").split("\n");
  if(!/^Item Level \d+$/.test(rows[1]||"")||!(rows[2]?.includes(" · ")||rows[2]===old.slot))continue;
  if(!Object.keys(old.stats||{}).every(k=>Math.abs((old.stats[k]||0)-(item.stats?.[k]||0))<0.001))continue;
  if(!Object.keys(item.stats||{}).every(k=>Math.abs((old.stats?.[k]||0)-(item.stats[k]||0))<0.001))continue;
  if(!/\b(?:Binds when|Soulbound|Equip:|Use:|Durability|Chance on hit:)\b/i.test(item.tooltip||""))continue;
  byId.set(item.id,{...old,tooltip:item.tooltip,tooltipSetId:item.tooltipSetId||old.tooltipSetId,setMembers:item.setMembers||old.setMembers});
 }
 // Icon metadata can be used independently of acquisition approval and stat parsing.
 for(const row of merged){
  const item=byId.get(row.itemId);
  if(item)byId.set(row.itemId,retainItemIcon(item,{name:row.name,icon:row.iconName}));
 }
 const normalized=attachSourceEvidence([...byId.values()],sourceEvidence);
 audit.pendingReview=fresh.filter(r=>!byId.get(r.itemId)?.approved).length;
 audit.directRecords=fresh.length;
 audit.catalogCount=normalized.length;
 audit.approvedCount=normalized.filter(i=>i.approved).length;
 audit.pendingCount=normalized.length-audit.approvedCount;
 return normalized;
}
