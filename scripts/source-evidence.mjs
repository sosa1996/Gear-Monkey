import {questRouteReview,knownNonRaidZone} from "./quest-route-review.mjs";
// Compact derived acquisition evidence from a successful bulk scan.
// Keep source observation separate from complete optimizer eligibility.
const routeTypes={drop:"Drop",object:"Drop",container:"Drop",vendor:"Vendor",quest:"Quest",crafted:"Crafted"};
const norm=s=>String(s||"").trim().normalize("NFKC").replace(/[’‘]/g,"'").toLowerCase();
const same=(a,b)=>norm(a)===norm(b);
const signature=i=>[i.name,i.requiredLevel??null,i.itemLevel??null,i.quality??null,i.slot,i.weapon??null,i.armor??null,i.faction??null,(i.classes||[]).slice().sort().join(","),i.rank??null,i.rep??null,!!i.raidHints,!!i.tier05,!!i.tier05Required,i.tooltip||""];
const simpleDungeonNames=new Set(["Ragefire Chasm","Wailing Caverns","The Deadmines","Deadmines","Shadowfang Keep","Blackfathom Deeps","The Stockade","Stockades","Gnomeregan","Razorfen Kraul","Razorfen Downs","Scarlet Monastery","Scarlet Monastery - Graveyard","Scarlet Monastery - Library","Scarlet Monastery - Armory","Scarlet Monastery - Cathedral","Uldaman","Zul'Farrak","Maraudon","Temple of Atal'Hakkar","The Temple of Atal'Hakkar","Sunken Temple","Blackrock Depths","Blackrock Spire","Lower Blackrock Spire","Upper Blackrock Spire","Dire Maul","Dire Maul East","Dire Maul West","Dire Maul North","Scholomance","Stratholme"]);
const summon=/Theldren|Lord Valthalak|Mor Grayhoof|Isalien|Kormok|Jarien|Sothos|Executor Asharell/i;
const restrictedText=/\bRequires\s+(?!Level\b)[^\n]+|Classes:|Races:|Alliance Only|Horde Only/i;
const cleanSource=s=>({kind:s.kind,id:Number(s.id),name:s.name||"",areas:s.areas||[],url:s.url,observed:!!s.observed,corroborated:!!s.corroborated,minLevel:s.minLevel??null});
const knownRaids=new Set(["The Barrow Deeps","Hyjal Summit","Onyxia's Lair"]);
const supportedScope=i=>["in-scope","exception","quest-level"].includes(i.levelScope);
const pendingAcquisition=i=>["Acquisition source or its restrictions require verification.","Quest minimum level or prerequisite chain needs verification."].includes(i.acquisitionNote);
const itemConstraints=(i,row)=>{
 const x=row.restrictions||{};
 // Profession/reputation use restrictions are not inferred from a source.
 if(Number(x.foreverDBSkill)>0||Number(x.foreverDBSkillRank)>0||Number(x.foreverDBMinFaction)>0&&!i.rep||Number(x.foreverDBMinReputation)>0&&!i.rep)return false;
 const race=Number(x.foreverDBRaceMask);
 if(x.foreverDBRaceMask!=null&&![0,-1,4294967295].includes(race))return false;
 return !/\bRequires\s+(?!Level\b)[^\n]+|Races:|Alliance Only|Horde Only/i.test(i.tooltip||"");
};
function candidateRoute(i,row,lead){
 if(i.approved||!pendingAcquisition(i)||row.conflicts.length||row.rejected||!itemConstraints(i,row)||!supportedScope(i)||!lead.observed||lead.event||!lead.name)return null;
 if(!["drop","vendor"].includes(lead.kind))return null;
 const areas=[...new Set(lead.areas||[])],raids=areas.filter(a=>knownRaids.has(a));
 if(areas.some(a=>!knownRaids.has(a)&&!simpleDungeonNames.has(a)&&!knownNonRaidZone(a)))return null;
 if(i.raidHints&&!raids.length)return null;
 const base={rank:i.rank||0,rep:i.rep||0,faction:i.faction||"Both",raidDependencies:raids,verified:true,evidence:lead.url,confidence:"foreverdb-observed",tier05Boss:summon.test(lead.name)||!!i.tier05Required,tier05QuestReward:!!i.tier05};
 if(lead.kind==="drop"){
  if(!areas.length)return null;
  const dungeons=areas.filter(a=>simpleDungeonNames.has(a));
  if(raids.length&&raids.length!==areas.length||dungeons.length&&dungeons.length!==areas.length)return null;
  const type=raids.length?"Raid":dungeons.length?"Dungeon":"Drop";
  return {...base,type,label:lead.name+" – "+areas[0],boeWorldEpic:type==="Drop"&&i.quality===4&&/Binds when equipped/i.test(i.tooltip||"")};
 }
 // An observed ordinary gold sale is independent evidence. Currency,
 // reputation, conditional or unavailable listings must be reviewed.
 const sale=lead.listing;
 if(!sale||sale.u===false||!Number.isFinite(sale.p)||sale.p<=0||sale.c?.length||sale.r?.length||!["A","H","AH"].includes(lead.side)||i.rank||i.rep||i.tier05||i.tier05Required)return null;
 const faction=lead.side==="A"?"Alliance":lead.side==="H"?"Horde":"Both";
 if(i.faction!=="Both"&&faction!=="Both"&&i.faction!==faction)return null;
 if(!areas.length||raids.length||areas.some(a=>simpleDungeonNames.has(a)))return null;
 return {...base,type:"Vendor",faction:i.faction!=="Both"?i.faction:faction,label:lead.name};
}
export function makeSourceSnapshot(catalog,report,{db=null,kb=null}={}){
 const questMap=new Map((kb?.quests||[]).map(q=>[Number(q.id),q]));
 const byId=new Map(catalog.map(i=>[i.id,i])),items={};
 for(const row of report.rows){
  const i=byId.get(row.id);
  if(!i||row.rejected||row.status==="excluded")continue;
  const sources=row.leads.filter(s=>s.source==="forever-db"&&(s.observed||s.corroborated)&&Number.isSafeInteger(Number(s.id))&&Number(s.id)>0);
  if(!sources.length)continue;
  const reviewable=!i.approved&&!row.rejected&&!row.conflicts.length&&pendingAcquisition(i);
  const questReviews=reviewable&&db?sources.filter(s=>s.kind==="quest").map(s=>({id:s.id,...questRouteReview(db,questMap,s)})):[];
  const routes=questReviews.map(x=>x.route).filter(Boolean).filter(r=>{
   if(i.rank||!itemConstraints(i,row)||i.raidHints&&!r.raidDependencies.length)return false;
   r.rep=Math.max(r.rep,i.rep||0);
   r.tier05QuestReward||=!!i.tier05;
   r.tier05Boss||=!!i.tier05Required;
   if(i.faction!=="Both"&&r.faction!==i.faction)return false;
   if(r.classNames&&!r.classNames.some(n=>i.classes.includes(n)))return false;
   return ["in-scope","exception","quest-level"].includes(i.levelScope)||i.levelScope==="quest-level-unverified"&&r.prerequisiteMinLevel>=40;
  });
  routes.push(...sources.map(s=>candidateRoute(i,row,s)).filter(Boolean));
  const route=routes[0]||null;
  items[row.id]={name:i.name,status:sources.some(s=>s.observed)?"observed":"corroborated",sources:sources.map(cleanSource),route,routes,questReview:questReviews.filter(x=>x.reason).map(x=>({id:x.id,reason:x.reason})), ...(route?{signature:signature(i)}:{})};
 }
 return {version:"Forever",source:"https://github.com/foreverfraddons/forever-db",items};
}
export function attachSourceEvidence(catalog,snapshot){
 if(snapshot?.version!=="Forever"||!snapshot.items)return catalog;
 return catalog.map(i=>{
  const row=snapshot.items[i.id];
  if(!row||!same(i.name,row.name)||!Array.isArray(row.sources)||!["observed","corroborated"].includes(row.status))return i;
  const sources=row.sources.filter(s=>routeTypes[s.kind]&&Number.isSafeInteger(s.id)&&s.id>0&&(s.observed||s.corroborated));
  if(!sources.length)return i;
  const labels=[...new Set(sources.map(s=>[s.name||routeTypes[s.kind]+" #"+s.id,...s.areas].filter(Boolean).join(" – ")))];
  const next={...i,sourceVerification:{status:row.status,sources},sourceLead:true,sourceLabels:[...new Set([...(i.sourceLabels||[]),...labels])],sourceTypes:[...new Set([...(i.sourceTypes||[]),...sources.map(s=>s.kind==="drop"&&s.areas.length?"Dungeon":routeTypes[s.kind])])]};
  const routes=(row.routes||[row.route]).filter(r=>r?.verified===true&&Number.isInteger(r.rank)&&r.rank>=0&&r.rank<=14&&Number.isInteger(r.rep)&&r.rep>=0&&r.rep<=5&&["Both","Alliance","Horde"].includes(r.faction)&&Array.isArray(r.raidDependencies)&&r.raidDependencies.every(x=>knownRaids.has(x))&&(["Dungeon","Vendor","Drop"].includes(r.type)&&!r.raidDependencies.length||r.type==="Raid"&&r.raidDependencies.length>0||r.type==="Quest"&&r.questVerified===true&&Number.isInteger(r.questMinLevel)&&Number.isInteger(r.prerequisiteMinLevel)));
  if(!i.approved&&routes.length&&JSON.stringify(row.signature)===JSON.stringify(signature(i))){
   return {...next,approved:true,routes:[...i.routes,...routes],levelScope:i.levelScope==="quest-level-unverified"?"quest-level":i.levelScope,acquisitionNote:""};
  }
  if(row.questReview?.length&&!i.approved)next.acquisitionNote=row.questReview.map(x=>x.reason).filter((x,j,a)=>a.indexOf(x)===j).join("; ");
  return next;
 });
}
