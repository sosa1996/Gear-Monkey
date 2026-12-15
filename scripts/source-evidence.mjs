import {questRouteReview,knownNonRaidZone,questLocationIndex} from "./quest-route-review.mjs";
import {craftRestrictions} from "../guide-data.mjs";
import {premierPvpSource} from "./bulk-verification-pvp.mjs";
import {reputationVendorIndex} from "./bulk-verification-reputation.mjs";
import {reviewedVendorSource} from "./bulk-verification-reviewed-vendors.mjs";
import {dungeonSetQuestSources} from "./bulk-verification-dungeon-sets.mjs";
// Compact derived acquisition evidence from a successful bulk scan.
// Keep source observation separate from complete optimizer eligibility.
const routeTypes={drop:"Drop",object:"Drop",container:"Drop",vendor:"Vendor",quest:"Quest",crafted:"Crafted",pvp:"PvP",reputation:"Reputation"};
const norm=s=>String(s||"").trim().normalize("NFKC").replace(/[’‘]/g,"'").toLowerCase();
const same=(a,b)=>norm(a)===norm(b);
const signature=i=>[i.name,i.requiredLevel??null,i.itemLevel??null,i.quality??null,i.slot,i.weapon??null,i.armor??null,i.faction??null,(i.classes||[]).slice().sort().join(","),i.rank??null,i.rep??null,!!i.raidHints,!!i.tier05,!!i.tier05Required,i.tooltip||""];
const simpleDungeonNames=new Set(["Ragefire Chasm","Wailing Caverns","The Deadmines","Deadmines","Shadowfang Keep","Blackfathom Deeps","The Stockade","Stockades","Gnomeregan","Razorfen Kraul","Razorfen Downs","Scarlet Monastery","Scarlet Monastery - Graveyard","Scarlet Monastery - Library","Scarlet Monastery - Armory","Scarlet Monastery - Cathedral","Uldaman","Zul'Farrak","Maraudon","Blackmaw Hold","The Drowned City","Krol'dok Stronghold","Alcaz Prison","The Shaper's Terrace","City of Dalaran","Ruins of Lordaeron","Excavation Site: Wetlands","The Hall of Thanes","Manor Mistmantle","Temple of Atal'Hakkar","The Temple of Atal'Hakkar","Sunken Temple","Blackrock Depths","Blackrock Spire","Lower Blackrock Spire","Upper Blackrock Spire","Dire Maul","Dire Maul East","Dire Maul West","Dire Maul North","Scholomance","Stratholme"]);
const summon=/Theldren|Lord Valthalak|Mor Grayhoof|Isalien|Kormok|Jarien|Sothos|Executor Asharell/i;
const restrictedText=/\bRequires\s+(?!Level\b)[^\n]+|Classes:|Races:|Alliance Only|Horde Only/i;
const cleanSource=s=>({kind:s.kind,id:Number(s.id),name:s.name||"",areas:s.areas||[],url:s.url,observed:!!s.observed,corroborated:!!s.corroborated,minLevel:s.minLevel??null});
// Item-specific observations published on ForeverDB's item and creature pages.
// These sightings are separate from the public bulk feed's current coverage.
const reviewedDrops=new Map([
 [4080,[2925,"Silvermane Howler","The Hinterlands","https://foreverdb.net/npc/2925-silvermane-howler"]],
 [5079,[690,"Cold Eye Basilisk","Stranglethorn Vale","https://foreverdb.net/item/5079-cold-basilisk-eye"]],
 [14665,[7269,"Scarab","Zul'Farrak","https://foreverdb.net/npc/7269-scarab"]],
 [14661,[12206,"Primordial Behemoth","Maraudon","https://foreverdb.net/item/14661-keepers-cord"]],
 [14782,[7247,"Sandfury Soul Eater","Zul'Farrak","https://foreverdb.net/item/14782-khans-gloves"]],
 [4090,[7269,"Scarab","Zul'Farrak","https://foreverdb.net/npc/7269-scarab"]],
]);
function reviewedDrop(item,db){
 const record=reviewedDrops.get(item.id);
 if(!record||!same(db.item?.[item.id]?.[0],item.name)||db.nyi?.["i"+item.id])return null;
 const [id,name,area,url]=record;
 if(!same(db.npc?.[id]?.[0],name)||db.nevent?.[id])return null;
 return {kind:"drop",id,name,areas:[area],url,observed:true};
}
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
 if(i.approved||!pendingAcquisition(i)||row.conflicts.length||row.rejected||!itemConstraints(i,row)||!supportedScope(i)||!lead.observed&&lead.provenance!=="Forever-only loot source"||lead.event||lead.restricted||!lead.name)return null;
 if(!["drop","object","vendor"].includes(lead.kind))return null;
 const areas=[...new Set(lead.areas||[])],raids=areas.filter(a=>knownRaids.has(a));
 if(areas.some(a=>!knownRaids.has(a)&&!simpleDungeonNames.has(a)&&!knownNonRaidZone(a)))return null;
 if(i.raidHints&&!raids.length)return null;
 const base={rank:i.rank||0,rep:i.rep||0,faction:i.faction||"Both",raidDependencies:raids,verified:true,evidence:lead.url,confidence:lead.observed?"foreverdb-observed":"foreverdb-current-loot",tier05Boss:summon.test(lead.name)||!!i.tier05Required,tier05QuestReward:!!i.tier05};
 if(lead.kind==="drop"||lead.kind==="object"){
  if(!areas.length)return null;
  const dungeons=areas.filter(a=>simpleDungeonNames.has(a));
  if(raids.length&&raids.length!==areas.length||dungeons.length&&dungeons.length!==areas.length)return null;
  const type=raids.length?"Raid":dungeons.length?"Dungeon":"Drop";
  const summonLabel=lead.id===11120?" (summoned with the Blacksmithing Plans)":"";
  return {...base,type,label:lead.name+" – "+areas[0]+summonLabel,boeWorldEpic:type==="Drop"&&i.quality===4&&/Binds when equipped/i.test(i.tooltip||"")};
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
const professions={164:"Blacksmithing",165:"Leatherworking",171:"Alchemy",197:"Tailoring",202:"Engineering",333:"Enchanting"};
// Exact crafting spells with a Taught by tab on Wowhead Forever.
const verifiedTrainerSpells=new Set([
 9931, // Mithril Plate Pants
 10548,10558, // Nightscape Pants and Boots
 12067,12070, // Dreamweave Gloves and Vest
 12069,12088, // Cindercloth Robe and Boots
 12072,12073,12074, // Black Mageweave Headband, Boots, and Shoulders
]);
function tradeableCrafts(db){
 const listings=new Set();
 const newestDate=Date.parse(db?.meta?.build);
 if(!Number.isFinite(newestDate))return listings;
 const oldestDate=newestDate-7*24*60*60*1000;
 for(const market of Object.values(db.ahprice||{})){
  for(const [id,[date,,,count]] of Object.entries(market)){
   if(count>0&&Date.parse(date)>=oldestDate&&Date.parse(date)<=newestDate)listings.add(Number(id));
  }
 }
 return listings;
}
function craftedRoute(i,row,db,listings){
 if(!supportedScope(i)||i.raidHints||i.tier05||i.tier05Required||i.rank||i.rep||
    Object.hasOwn(craftRestrictions,i.id)||!listings.has(i.id)||!/Binds when equipped/i.test(i.tooltip||"")||
    !i.sourceTypes?.length||i.sourceTypes.some(type=>type!=="Crafted")||!itemConstraints(i,row)||db.nyi?.["i"+i.id])return null;
 for(const lead of row.leads){
  if(lead.source!=="forever-db"||lead.kind!=="crafted")continue;
  const spell=Number(lead.id),recipe=db.recipe?.[spell],profession=professions[recipe?.s];
  if(!Number.isSafeInteger(spell)||spell<=0||!profession||recipe.m!==i.id||!Number.isInteger(recipe.l)||recipe.l<1||recipe.l>300||
     db.slagone?.[spell]||db.slaold?.[spell]||!db.sla?.[spell]?.some(entry=>entry[0]===recipe.s&&entry[4]!==3)||
     !row.leads.some(other=>other.source==="knowledge-base"&&other.kind==="crafted"&&Number(other.id)===spell))continue;
  const materials=Object.entries(recipe.re||{});
  if(!materials.length||materials.some(([id,count])=>!Number.isInteger(count)||count<=0||!db.item?.[id]?.[0]||db.nyi?.["i"+id]))continue;
  // A current listed scroll or an explicitly reviewed Forever trainer proves
  // the recipe can be learned independently of legacy source tables.
  const trainer=verifiedTrainerSpells.has(spell);
  const craftable=materials.every(([id])=>listings.has(Number(id)))&&
   (trainer||recipe.i?.some(id=>listings.has(id)&&!db.nyi?.["i"+id]));
  return {type:"Crafted",label:craftable?profession+" "+(trainer?"trainer":recipe.l)+" – "+i.name:profession+" gear – Auction House (recent listing)",
   verified:true,rank:0,rep:0,faction:i.faction||"Both",raidDependencies:[],
   evidence:craftable?lead.url:"https://foreverdb.net/item/"+i.id,
   confidence:craftable?(trainer?"wowhead-forever-trainer":"foreverdb-market-corroborated"):"foreverdb-crafted-auction-listing",
   tier05Boss:false,tier05QuestReward:false,boeWorldEpic:false,
   spell};
 }
 return null;
}
export function makeSourceSnapshot(catalog,report,{db=null,kb=null}={}){
 const questMap=new Map((kb?.quests||[]).map(q=>[Number(q.id),q]));
 const listings=tradeableCrafts(db),questLocations=db?questLocationIndex(db):null;
 const reputation=db?reputationVendorIndex(db):null;
 const byId=new Map(catalog.map(i=>[i.id,i])),items={};
 for(const row of report.rows){
  const i=byId.get(row.id);
  if(!i||row.rejected)continue;
  if(row.status==="excluded"){
   if(!i.approved&&db?.nyi?.["i"+row.id]&&same(db.item?.[row.id]?.[0],i.name)){
    const url="https://github.com/foreverfraddons/forever-db/releases/latest";
    items[row.id]={name:i.name,status:"unavailable",sources:[{kind:"availability",id:row.id,name:"ForeverDB release",url}],route:null,routes:[],questReview:[]};
   }
   continue;
  }
  const sources=row.leads.filter(s=>s.source==="forever-db"&&(s.observed||s.corroborated)&&Number.isSafeInteger(Number(s.id))&&Number(s.id)>0);
  const reviewable=!i.approved&&!row.rejected&&!row.conflicts.length&&pendingAcquisition(i);
  const craft=reviewable&&db?craftedRoute(i,row,db,listings):null;
  if(craft)sources.push({kind:"crafted",id:craft.spell,name:craft.label,url:craft.evidence,corroborated:true});
  const vendor=reviewable&&db&&supportedScope(i)&&!i.raidHints&&!i.tier05&&!i.tier05Required
   ?premierPvpSource(i,db)||reputation(i)||reviewedVendorSource(i,db)
   :null;
  if(vendor)sources.push(vendor.lead);
  const drop=reviewable&&db?reviewedDrop(i,db):null;
  if(drop&&!sources.some(s=>s.kind==="drop"&&s.id===drop.id&&s.observed))sources.push(drop);
  const tier=reviewable&&db&&supportedScope(i)?dungeonSetQuestSources(i,db):[];
  if(!sources.length&&!db)continue;
  const questReviews=reviewable&&db?sources.filter(s=>s.kind==="quest").map(s=>({id:s.id,...questRouteReview(db,questMap,s,{locations:questLocations,market:listings})})):[];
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
  if(craft){const {spell,...route}=craft;routes.push(route);}
  if(vendor)routes.push(vendor.route);
  for(const {lead,route} of tier){
   if(!sources.some(s=>s.kind==="quest"&&s.id===lead.id))sources.push(lead);
   if(!routes.some(r=>r.evidence===route.evidence))routes.push(route);
  }
  // ForeverDB recorded this exact equipment drop from a quest reward container.
  // The container inherits the quest's faction, level and prerequisite checks.
  const basket=sources.find(s=>s.kind==="container"&&s.id===19035&&s.observed);
  if(reviewable&&db&&basket&&supportedScope(i)&&itemConstraints(i,row)&&!i.rank&&!i.raidHints&&
     db.qinfo?.[7840]?.rw?.includes(basket.id)&&db.quest?.[7840]?.[0]==="Lard Lost His Lunch"){
   const {route}=questRouteReview(db,questMap,{kind:"quest",id:7840,observed:true},{locations:questLocations,market:listings});
   if(route&&(i.faction==="Both"||i.faction===route.faction)){
    routes.push({...route,label:"Lard's Special Picnic Basket – "+route.label,containerId:basket.id});
   }
  }
  const route=routes[0]||null;
  const status=sources.some(s=>s.observed)?"observed":sources.length?"corroborated":"lead";
  // Preserve named leads from the same ForeverDB feed for research. One per
  // method keeps long world-drop tables out of the gear planner response.
  if(db&&!i.approved&&!row.conflicts.length&&!db.nyi?.["i"+i.id]&&same(db.item?.[i.id]?.[0],i.name)){
   const present=new Set(sources.map(s=>s.kind));
   for(const s of row.leads){
    if(s.source!=="forever-db"||!routeTypes[s.kind]||present.has(s.kind)||!s.name||
       !Number.isSafeInteger(Number(s.id))||Number(s.id)<=0||s.event)continue;
    if(s.kind==="quest"&&(db.qgone?.[s.id]||db.nyi?.["q"+s.id]||db.qreplaced?.[s.id]))continue;
    present.add(s.kind);
    sources.push(s);
   }
  }
  if(!sources.length)continue;
  items[row.id]={name:i.name,status,sources:sources.map(cleanSource),route,routes,questReview:questReviews.flatMap(({id,reason,route})=>{
   if(reason)return [{id,reason}];
   if(i.levelScope==="quest-level-unverified"&&route?.prerequisiteMinLevel<40){
    return [{id,reason:"Verified quest chain requires level "+route.prerequisiteMinLevel+", below the planner's level 40 threshold."}];
   }
   return [];
  }), ...(route?{signature:signature(i)}:{})};
 }
 return {version:"Forever",source:"https://github.com/foreverfraddons/forever-db",items};
}
export function attachSourceEvidence(catalog,snapshot){
 if(snapshot?.version!=="Forever"||!snapshot.items)return catalog;
 return catalog.map(i=>{
  const row=snapshot.items[i.id];
  if(!row||!same(i.name,row.name)||!Array.isArray(row.sources))return i;
  if(row.status==="unavailable"&&!i.approved)return {...i,sourceVerification:{status:row.status,sources:row.sources},acquisitionNote:"Marked unavailable in the current ForeverDB release."};
  if(!["observed","corroborated","lead"].includes(row.status))return i;
  const sources=row.sources.filter(s=>routeTypes[s.kind]&&Number.isSafeInteger(s.id)&&s.id>0);
  if(!sources.length)return i;
  const labels=[...new Set(sources.map(s=>[s.name||routeTypes[s.kind]+" #"+s.id,...s.areas].filter(Boolean).join(" – ")))];
  const next={...i,sourceVerification:{status:row.status,sources},sourceLead:true,sourceLabels:[...new Set([...(i.sourceLabels||[]),...labels])],sourceTypes:[...new Set([...(i.sourceTypes||[]),...sources.map(s=>s.kind==="drop"&&s.areas.some(a=>knownRaids.has(a))?"Raid":s.kind==="drop"&&s.areas.some(a=>simpleDungeonNames.has(a))?"Dungeon":routeTypes[s.kind])])]};
  const routes=(row.routes||[row.route]).filter(r=>r?.verified===true&&Number.isInteger(r.rank)&&r.rank>=0&&r.rank<=14&&Number.isInteger(r.rep)&&r.rep>=0&&r.rep<=5&&["Both","Alliance","Horde"].includes(r.faction)&&Array.isArray(r.raidDependencies)&&r.raidDependencies.every(x=>knownRaids.has(x))&&((["Dungeon","Vendor","Drop","PvP","Reputation"].includes(r.type)||r.type==="Crafted"&&!Object.hasOwn(craftRestrictions,i.id))&&!r.raidDependencies.length||r.type==="Raid"&&r.raidDependencies.length>0||r.type==="Quest"&&r.questVerified===true&&Number.isInteger(r.questMinLevel)&&Number.isInteger(r.prerequisiteMinLevel)));
  if(!i.approved&&row.status!=="lead"&&routes.length&&JSON.stringify(row.signature)===JSON.stringify(signature(i))){
   return {...next,approved:true,routes:[...i.routes,...routes],levelScope:i.levelScope==="quest-level-unverified"?"quest-level":i.levelScope,acquisitionNote:""};
  }
  if(row.questReview?.length&&!i.approved)next.acquisitionNote=row.questReview.map(x=>x.reason).filter((x,j,a)=>a.indexOf(x)===j).join("; ");
  return next;
 });
}
