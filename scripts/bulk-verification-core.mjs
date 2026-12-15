// Read-only bulk audit. Never use mixed-source data to grant equip eligibility.
const validId=x=>Number.isSafeInteger(Number(x))&&Number(x)>0;
const idOf=x=>Number(x);
const text=x=>typeof x==="string"?x.trim().normalize("NFKC").replace(/[‘’]/g,"'").toLowerCase():"";
const num=x=>x!==null&&x!==undefined&&x!==""&&Number.isFinite(Number(x))?Number(x):null;
const arr=x=>Array.isArray(x)?x:[];
// The master JSON has nested pairs; the addon Lua slice flattens them.
const dropPairs=x=>{const a=arr(x);return a.every(Array.isArray)?a.filter(p=>p.length>=2&&validId(p[0])):Array.from({length:Math.floor(a.length/2)},(_,i)=>[a[i*2],a[i*2+1]]).filter(p=>validId(p[0]));};
const sameAreaName=(a,b)=>typeof a==="string"&&text(a)===text(b);
const positiveObservation=x=>Array.isArray(x)&&Number(x[0])>0&&Number(x[1])>0;
const entitySources=(db,table,id)=>{const mask=num(db.src?.[table]?.[id]);return mask==null?[]:Object.entries(db.src?._names||{}).filter(([bit])=>Math.floor(mask/2**Number(bit))%2===1).map(([,name])=>name);};
export const foreverOnly=(db,table,id)=>{
 const sources=entitySources(db,table,id);
 return sources.some(s=>["client","questie","att"].includes(s))&&sources.every(s=>["client","clientloc","spells","questie","att"].includes(s));
};
const equipSlots=new Set(["head","neck","shoulder","chest","waist","legs","feet","wrist","hands","finger","trinket","one-hand","two-hand","main hand","off hand","held in off-hand","shield","ranged","thrown","back","cloak","robe","relic","libram","totem","idol"]);
const invTypes=new Set([1,2,3,5,6,7,8,9,10,11,12,13,14,15,16,17,20,21,22,23,25,26,28]);
const suspicious=n=>/^(?:\s*\[(?:tmp|ph|unused|dnt|test|ny[i]?|debug)\]|\s*\d+\s+(?:epic|rare|green|blue|purple|white|orange)\b|\s*(?:gm|test|debug|placeholder)\b)/i.test(n||"");
const pairs=(rows,key)=>{const out=new Map();for(const x of rows){if(!validId(x[key]))throw Error("Invalid "+key);const id=idOf(x[key]);if(out.has(id))throw Error("Duplicate "+key+" "+id);out.set(id,x)}return out};
const group=(rows,key)=>{const out=new Map();for(const x of rows){if(!validId(x[key]))throw Error("Invalid "+key);const id=idOf(x[key]);if(!out.has(id))out.set(id,[]);out.get(id).push(x)}return out};
const fields={str:"strength",agi:"agility",sta:"stamina",int:"intellect",spirit:"spirit",armor:"armor"};
// The KB sometimes reports the base armor alone or no robe armor. These
// exact totals are corroborated by the Forever vendor tooltips.
// https://wowhandbook.com/pvp/vendors/
const reviewedArmor=new Map([
 [71,[9649]],
 [85,[272800,272548,272459,273448,272564,272722,272634,272816]],
 [100,[272805,273424,272752,272560,272500,273435]],
 [110,[272699,272589]],
 [121,[272802,272559]],
 [140,[272821,272576]],
 [146,[272704,272608]],
 [163,[272520,272757]],
 [167,[272733,272471]],
 [176,[272523,272755]],
 [177,[272670,273387]],
 [188,[272516,272758]],
 [210,[272760,272515]],
 [218,[273407,273392]],
 [669,[272787,272507]],
 [2076,[274418]],
].flatMap(([armor,ids])=>ids.map(id=>[id,armor])));
// The Forever tooltips give the displayed weapon DPS.
const reviewedWeaponDps=new Map([[10826,27.58],[272681,31.55],[272857,31.55],[274420,36.88]]);
// Zone references checked on the corresponding Forever creature pages.
const reviewedCreatureAreas=new Map([
 [10382,["Mangled Cadaver","Stratholme"]],
 [10390,["Skeletal Guardian","Stratholme"]],
 [10391,["Skeletal Berserker","Stratholme"]],
 [10405,["Plague Ghoul","Stratholme"]],
 [10439,["Ramstein the Gorger","Stratholme"]],
 [9097,["Scarshield Legionnaire","Blackrock Spire"]],
 [10447,["Chromatic Dragonspawn","Blackrock Spire"]],
 [8319,["Nightmare Whelp","The Temple of Atal'Hakkar"]],
 [11120,["Crimson Hammersmith","Stratholme"]],
 [261752,["Devilsaur","The Shaper's Terrace"]],
 [261771,["Diemetradon","The Shaper's Terrace"]],
 [261784,["Spiked Stegodon","The Shaper's Terrace"]],
 [262197,["Quickpetal Flayer","The Shaper's Terrace"]],
 [272317,["Stone Guardian","The Shaper's Terrace"]],
 [257885,["Krol'dok Centurion","Krol'dok Stronghold"]],
 [257888,["Krol'dok Shaman","Krol'dok Stronghold"]],
 [262065,["Riding Wolf","Krol'dok Stronghold"]],
]);

const classBits={Warrior:1,Paladin:2,Hunter:4,Rogue:8,Priest:16,Shaman:64,Mage:128,Warlock:256,Druid:1024};
const allClasses=Object.values(classBits).reduce((mask,bit)=>mask|bit,0);
// Relic slot eligibility follows the armor subtype even when the client
// AllowableClass field is unrestricted.
const relicClasses={7:classBits.Paladin,8:classBits.Druid,9:classBits.Shaman};
const slotName=s=>({"main-hand":"main hand","off-hand":"off hand","one hand":"one-hand","two hand":"two-hand",robe:"chest",cloak:"back",shield:"off hand","held in off-hand":"off hand",thrown:"ranged",libram:"relic",totem:"relic",idol:"relic"}[text(s)]||text(s));
function compare(list,field,a,b,source,tolerance=0){
 if(a==null||b==null)return;
 if(typeof a==="number"&&typeof b==="number"?Math.abs(a-b)>tolerance:text(a)!==text(b))list.push({field,catalog:a,external:b,source});
}
export function verifyBulk({raw,catalog,reviewed=[],direct=[],kb,db,reject=()=>null}){
 if(!Array.isArray(raw)||!Array.isArray(catalog))throw Error("Invalid local catalog");
 const rawMap=pairs(raw,"itemId"),cat=pairs(catalog,"id"),review=pairs(reviewed,"id"),directMap=pairs(direct,"itemId");
 const kitems=kb?pairs(kb.items,"id"):new Map(),quests=kb?pairs(kb.quests,"id"):new Map(),ksrc=kb?group(kb.sources,"item_id"):new Map();
 if(kb&&(!kitems.size||!quests.size||!ksrc.size))throw Error("Empty KB feed");
 const recordedLoot=new Map();
 for(const [key,items] of Object.entries(db?.seen||{})){
  const parsed=/^([coi])(\d+)$/.exec(key);
  if(!parsed||!validId(parsed[2]))continue;
  const [,prefix,sourceId]=parsed;
  for(const [id,sample] of Object.entries(items)){
   if(!validId(id)||!positiveObservation(sample))continue;
   const itemId=Number(id);
   const byKind=recordedLoot.get(itemId)||{};
   (byKind[prefix]??=[]).push(Number(sourceId));
   recordedLoot.set(itemId,byKind);
  }
 }
 const recordedRewards=new Map();
 if(db)for(const [qid,q] of Object.entries(db.qinfo||{})){
  if(!validId(qid))continue;
  for(const id of new Set([...arr(q.ch),...arr(q.rw)].map(Number).filter(validId))){
   if(!recordedRewards.has(id))recordedRewards.set(id,[]);
   recordedRewards.get(id).push(Number(qid));
  }
 }
 // spwz stores a world map ID before the coordinates; ind uses area IDs.
 // Match only root areas, and retain ambiguous or unknown maps as blockers.
 const instanceAreas=new Map();
 if(db)for(const [id,[name,map,root]] of Object.entries(db.area||{})){
  if(root!==0||map<=1||!name)continue;
  const names=instanceAreas.get(map)||{all:new Set(),dungeons:new Set()};
  names.all.add(name);
  if(sameAreaName(db.dng?.[id]?.[0],name))names.dungeons.add(name);
  instanceAreas.set(map,names);
 }
 const ditems=db?new Map(Object.entries(db.item).filter(([id])=>validId(id)).map(([id,v])=>[Number(id),v])):new Map();
 if(db&&(!ditems.size||!db.quest||!db.rew||Number(db.meta?.schema)!==1))throw Error("Unsupported ForeverDB schema");
 const ids=new Set([...rawMap.keys(),...directMap.keys(),...cat.keys(),...kitems.keys(),...ditems.keys()]);
 const rows=[];
 for(const id of ids){
  const local=cat.get(id),original=rawMap.get(id),directRow=directMap.get(id),k=kitems.get(id),d=ditems.get(id),manual=review.get(id);
  const name=local?.name||directRow?.name||original?.name||k?.name||d?.[0]||"";
  const known=!!(local||original||directRow),estimated=!!Number(k?.estimated),kequip=equipSlots.has(text(k?.slot)),dequip=invTypes.has(Number(d?.[6]));
  if(!known&&!kequip&&!dequip)continue;
  const evidence=[],conflicts=[],leads=[];
  if(directRow)evidence.push({source:"wowhead-direct",url:directRow.itemUrl,updated:directRow.lastUpdatedAt});
  if(original)evidence.push({source:"wowhead-cache",url:original.itemUrl,updated:original.lastUpdatedAt});
  if(local?.routes?.length)evidence.push({source:"catalog-routes",routes:local.routes.map(x=>({type:x.type,label:x.label,evidence:x.evidence,faction:x.faction,classNames:x.classNames,rank:x.rank,rep:x.rep,raidDependencies:x.raidDependencies,questVerified:x.questVerified}))});
  if(manual)evidence.push({source:"reviewed-cache",routes:manual.routes?.map(x=>({type:x.type,evidence:x.evidence}))});
  if(k){
   evidence.push({source:"knowledge-base",estimated,identity:estimated?"classic-fallback":"client-derived",url:"https://gblaku.github.io/wow-forever-kb/ai/item/"+id+".md"});
   if(!estimated&&(local||original||directRow)){
    compare(conflicts,"name",name,k.name,"knowledge-base");
    if(local){
     compare(conflicts,"itemLevel",num(local.itemLevel),num(k.item_level),"knowledge-base");
     compare(conflicts,"requiredLevel",num(local.requiredLevel)??0,num(k.required_level),"knowledge-base");
     compare(conflicts,"quality",num(local.quality),num(k.quality),"knowledge-base");
     if(kequip)compare(conflicts,"slot",slotName(local.slot),slotName(k.slot),"knowledge-base");
     const mask=num(k.class_mask);
     if(mask>0&&local.classes?.length){
      const actual=local.classes.reduce((n,x)=>n|(classBits[x]||0),0);
      const dbMask=mask&allClasses;
      const relicMask=local.slot==="Relic"&&d?.[4]===4&&d[6]===28&&relicClasses[d[5]];
      compare(conflicts,"classMask",actual,dbMask===allClasses&&relicMask?relicMask:dbMask,"knowledge-base");
     }
     if(!Number(k.dps_approx)&&num(k.dps)>0)compare(conflicts,"weaponDPS",num(local.stats?.dps),reviewedWeaponDps.get(id)??num(k.dps),"knowledge-base",0.15);
     for(const [field,external] of Object.entries(fields)){
      const expected=field==="armor"?reviewedArmor.get(id)??num(k[external]):num(k[external]);
      compare(conflicts,field,num(local.stats?.[field])??0,expected,"knowledge-base");
     }
     if(!Number(k.dps_approx)&&num(k.speed)>0)compare(conflicts,"speed",num(local.speed)||null,num(k.speed),"knowledge-base",0.02);
    }
   }
   for(const s of ksrc.get(id)||[]){
    const q=s.kind==="quest"?quests.get(Number(s.source_id)):null;
    leads.push({source:"knowledge-base",provenance:"mixed Questie/Classic/client; not proof of availability",kind:s.kind,id:s.source_id,minLevel:s.kind==="quest"?num(q?.min_level??q?.required_level??s.min_level):null,faction:q?.faction??null,url:s.wowhead});
   }
  }
  if(d){
   // Instance IDs take precedence. For ordinary observed world sources,
   // require explicit zone evidence rather than assuming an absent instance is outdoors.
   const worldAreas=(prefix,sid,kind)=>{
    const key=prefix+sid,ids=arr(db.ind?.[key]);
    const coordinates=arr(db.spwz?.[key]).map(row=>row[0]).filter(Number.isInteger);
    const instances=coordinates.filter(map=>map>1);
    if(ids.length||instances.length){
     const names=ids.map(a=>db.dng?.[a]?.[0]||db.area?.[a]?.[0]||"Unknown instance");
     for(const map of new Set(instances)){
      const candidate=instanceAreas.get(map),matches=candidate?.dungeons.size?candidate.dungeons:candidate?.all;
      if(map===249)names.push("Onyxia's Lair");
      else if(matches?.size===1)names.push(...matches);
      else if(!ids.length)names.push("Unknown instance");
     }
     if(coordinates.some(map=>map===0||map===1))names.push("Mixed world and instance locations");
     return [...new Set(names)];
    }
    const maps=[...new Set([...Object.keys(db.spm?.[key]||{}),...Object.keys(db.spz?.[key]||{})])].map(a=>db.umap?.[a]?.[0]).filter(x=>typeof x==="string"&&x);
    const named=(ksrc.get(id)||[]).filter(s=>s.kind===kind&&Number(s.source_id)===Number(sid)).map(s=>s.zone).filter(Boolean);
    const areas=[...new Set([...maps,...named])];
    const precise=areas.filter(name=>!/^(?:world|azeroth|kalimdor|eastern kingdoms)$/i.test(name));
    const reviewed=prefix==="c"?reviewedCreatureAreas.get(sid):null;
    if(!precise.length&&reviewed&&db.npc?.[sid]?.[0]===reviewed[0])return [reviewed[1]];
    return precise.length?precise:areas;
   };
   // The merged ForeverDB array has client-first fields but may contain Classic fallbacks.
   evidence.push({source:"forever-db",identity:"mixed-client-and-classic",url:"https://github.com/foreverfraddons/forever-db/releases/latest"});
   if(local||original||directRow){
    compare(conflicts,"name",name,d[0],"forever-db");
    if(local){
     compare(conflicts,"quality",num(local.quality),num(d[1]),"forever-db");
     const requiredLevel=id===287074&&d[2]===1?0:num(d[2]); // Wowhead shows no item-level requirement on Lard's Lunch Slicer.
     compare(conflicts,"requiredLevel",num(local.requiredLevel)??0,requiredLevel,"forever-db");
     // ForeverDB's merged table retained the old level for this revealed
     // Onyxia drop. Its Forever item page and the direct tooltip agree on 65.
     const currentDrape=id===17078&&directRow?.origin==="wowhead-direct"&&directRow.dataEnv===16&&
      local.itemLevel===65&&d[3]===72&&positiveObservation(db.seen?.c10184?.[id]);
     if(!currentDrape)compare(conflicts,"itemLevel",num(local.itemLevel),num(d[3]),"forever-db");
    }
   }
   for(const qid of new Set([...arr(db.rew[id]).map(Number),...(recordedRewards.get(id)||[])])){
    const q=db.quest[qid],flags=db.qflag?.[qid]||"",x=db.qx?.[qid];
    const questSources=entitySources(db,"quest",qid),corroborated=(ksrc.get(id)||[]).some(s=>s.kind==="quest"&&Number(s.source_id)===Number(qid));
    const foreverQuest=questSources.some(s=>["questie","att","client"].includes(s));
    const foreverReward=foreverOnly(db,"quest",qid)&&foreverOnly(db,"item",id);
    const observed=(recordedRewards.get(id)||[]).includes(qid)&&!String(flags).includes("u")&&!db.qgone?.[qid]&&!db.nyi?.["q"+qid]&&!db.qreplaced?.[qid];
    leads.push({source:"forever-db",provenance:observed?"quest reward recorded in Forever; chain review required":foreverReward?"Forever-only quest and reward":"mixed; quest chain review required",kind:"quest",id:qid,name:q?.[0],minLevel:num(q?.[2]),observed,flags,prerequisites:x?.[2]??null,groupPrerequisites:x?.[3]??null,questSources,corroborated:(foreverQuest&&corroborated||foreverReward)&&!/[une]/.test(flags)&&!db.qgone?.[qid]&&!db.qreplaced?.[qid]&&!db.nyi?.["q"+qid],url:"https://www.wowhead.com/forever/quest="+qid});
   }
   for(const [table,kind] of [["drop","drop"],["odrop","object"],["idrop","container"]]){
    const prefix=table==="drop"?"c":table==="odrop"?"o":"i";
    const candidates=new Map(dropPairs(db[table]?.[id]).map(([sid,chance])=>[Number(sid),chance]));
    for(const sid of recordedLoot.get(id)?.[prefix]||[])if(!candidates.has(sid))candidates.set(sid,0);
    for(const [sid,chance] of candidates){
     const sample=db.seen?.[prefix+sid]?.[id],observed=positiveObservation(sample),entity=prefix==="c"?db.npc:prefix==="o"?db.obj:db.item;
     const areas=worldAreas(prefix,sid,kind);
     const currentDrop=prefix!=="i"&&foreverOnly(db,"item",id)&&foreverOnly(db,prefix==="c"?"npc":"obj",sid)&&chance>0;
     leads.push({source:"forever-db",provenance:observed?"player observation; requirements not validated":currentDrop?"Forever-only loot source":"mixed; could be Classic",kind,id:sid,name:entity?.[sid]?.[0],areas,event:prefix==="c"&&!!db.nevent?.[sid],observed,corroborated:currentDrop,restricted:prefix==="o"&&!!(db.oskill?.[sid]||db.chestLock?.[sid]||db.glock?.[sid]),sample:observed?sample:undefined,chance,url:"https://www.wowhead.com/forever/"+(prefix==="c"?"npc":prefix==="o"?"object":"item")+"="+sid});
    }
   }
   for(const sid of arr(db.vend?.[id])){const observed=Object.hasOwn(db.vendx?.[sid]||{},id),listing=db.vendx?.[sid]?.[id];leads.push({source:"forever-db",listing,side:db.nfac?.[sid],areas:worldAreas("c",sid,"vendor"),event:!!db.nevent?.[sid],provenance:observed?"recorded vendor listing; requirements not validated":"mixed; requirements not validated",kind:"vendor",id:sid,name:db.npc?.[sid]?.[0],observed,url:"https://www.wowhead.com/forever/npc="+sid});}
   for(const sid of arr(db.rmade?.[id]))leads.push({source:"forever-db",provenance:"mixed; requirements not validated",kind:"crafted",id:sid,url:"https://www.wowhead.com/forever/spell="+sid});
  }
  const qlevels=leads.filter(s=>s.kind==="quest"&&!String(s.flags||"").includes("u")&&s.minLevel!==null).map(s=>s.minLevel);
  const req=num(local?.requiredLevel??k?.required_level??d?.[2]),ilvl=num(local?.itemLevel??k?.item_level??d?.[3]);
  const exception=text(k?.slot)==="trinket"||["relic","libram","totem","idol"].includes(text(k?.slot))||[12,28].includes(d?.[6]);
  const scope=local?.levelScope||(req>60?"above-level-cap":exception?"exception":req>=40||ilvl>=45?"in-scope":(!req&&qlevels.some(x=>x>=40&&x<=60))?"quest-level-lead":(!req&&leads.some(s=>s.kind==="quest"))?"quest-level-unverified":req==null&&ilvl==null?"level-unverified":"below-level-floor");
  const rejected=directRow?reject(directRow):original?reject(original):null;
  const observed=leads.some(s=>s.observed);
  const sourceStatus=observed?"observed":leads.some(s=>s.corroborated)?"corroborated":local?.approved?"catalog-supported":leads.length?"lead":"unknown";
  const explicitLevel=!!local||!!(k&&!estimated);
  const scopeExcluded=explicitLevel&&(scope==="above-level-cap"||scope==="below-level-floor");
  let status;
  if(rejected&&!local||suspicious(name)||scopeExcluded||db?.nyi?.["i"+id]&&!observed)status="excluded";
  else if(conflicts.length)status="conflict";
  else if(!local&&(kequip||dequip)&&((!estimated&&k&&kequip)||observed))status="missing-candidate";
  else if(!local&&(kequip||dequip))status="unverified";
  else if(local&&local.approved&&manual&&manual.routes?.some(r=>r.verified&&r.evidence)&&evidence.some(e=>e.source==="knowledge-base"&&!e.estimated))status="reviewed-corroborated";
  else if(local&&(local.approved||leads.length||k&&!estimated))status="partial";
  else status="unverified";
  rows.push({id,name,status,sourceStatus,scope,catalog:!!local,approved:!!local?.approved,requiredLevel:req,itemLevel:ilvl,rejected,estimated,conflicts,evidence,leads,restrictions:{catalogClasses:local?.classes,catalogFaction:local?.faction,kbClassMask:k?.class_mask,foreverDBClassMask:d?.[8],foreverDBSkill:d?.[9],foreverDBSkillRank:d?.[10],foreverDBRaceMask:d?.[11],foreverDBMinFaction:d?.[12],foreverDBMinReputation:d?.[13]},wowhead:"https://www.wowhead.com/forever/item="+id});
 }
 rows.sort((a,b)=>a.id-b.id);
 const counts={},sourceStatuses={};for(const row of rows){counts[row.status]=(counts[row.status]||0)+1;sourceStatuses[row.sourceStatus]=(sourceStatuses[row.sourceStatus]||0)+1;}
 return {summary:{raw:rawMap.size,direct:directMap.size,catalog:cat.size,externalItems:{knowledgeBase:kitems.size,foreverDB:ditems.size},scanned:rows.length,statuses:counts,sourceStatuses,coverageComplete:false},rows};
}
