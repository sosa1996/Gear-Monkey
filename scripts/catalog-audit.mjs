import {playerRecordReason,isCatalogGear} from "../catalog.mjs";
// Full all-class inventory is separate from profile filtering and optimizer eligibility.
export function catalogAuditReport(owned,catalog,audit={}){
 const items=catalog.filter(isCatalogGear).map(i=>({
  id:i.id,name:i.name,slot:i.slot,quality:i.quality,armor:i.armor,weapon:i.weapon,
  classes:i.classes,faction:i.faction,requiredLevel:i.requiredLevel??null,itemLevel:i.itemLevel??null,
  scope:i.levelScope||"reviewed",state:i.approved?"supported":i.sourceVerification?.status==="unavailable"?"unavailable":"pending",note:i.acquisitionNote||"",sourceVerification:i.sourceVerification||null,
  sources:i.approved?i.routes.map(r=>r.label):i.sourceLabels||[],
  icon:i.icon,stats:i.stats,link:"https://www.wowhead.com/forever/item="+i.id
 })).sort((a,b)=>a.name.localeCompare(b.name)||a.id-b.id);
 const ids=new Set(items.map(i=>i.id));
 const omitted=owned.raw.filter(r=>!ids.has(r.itemId));
 const rejected=omitted.reduce((out,r)=>{
  const reason=playerRecordReason(r)||"outside-scope-or-not-equipment";
  out[reason]=(out[reason]||0)+1;return out;
 },{});
 const summary={upstreamRecords:owned.raw.length,reviewedAdditions:owned.reviewed.length,directRecords:owned.direct.records.length,
  equipment:items.length,supported:items.filter(i=>i.state==="supported").length,pending:items.filter(i=>i.state==="pending").length,
  unavailable:items.filter(i=>i.state==="unavailable").length,
  sourceObserved:items.filter(i=>i.sourceVerification?.status==="observed").length,sourceCorroborated:items.filter(i=>i.sourceVerification?.status==="corroborated").length,sourceObservedPending:items.filter(i=>i.sourceVerification?.status==="observed"&&i.state==="pending").length,
  missingQuestLevel:items.filter(i=>i.scope==="quest-level-unverified").length,upstreamOmitted:omitted.length,
  rejected,scopeCounts:audit.scopeCounts||{},upstreamUpdatedAt:owned.manifest.upstream.updatedAt,
  lastCompleteWowheadScan:owned.direct.lastCompleteScan||null,lastWowheadError:owned.direct.lastError||null};
 return {version:"Forever",summary,items};
}
