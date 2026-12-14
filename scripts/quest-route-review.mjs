// Verify quest acquisition, not item stats. The ForeverDB JSON master uses
// zero-based JS offsets for the documented one-based Lua qx fields.
const arr=x=>Array.isArray(x)?x:[];
const validId=x=>Number.isSafeInteger(Number(x))&&Number(x)>0;
const validLevel=x=>Number.isInteger(x)&&x>=1&&x<=60;
const norm=s=>String(s||"").trim().normalize("NFKC").replace(/[’‘]/g,"'").toLowerCase();
const classes={Warrior:1,Paladin:2,Hunter:4,Rogue:8,Priest:16,Shaman:64,Mage:128,Warlock:256,Druid:1024};
const raceBits={Human:1,Orc:2,Dwarf:4,"Night Elf":8,Undead:16,Tauren:32,Gnome:64,Troll:128,"High Order Skyborne":4294967296,"Windshaper Skyborne":8589934592};
const allClass=Object.values(classes).reduce((a,b)=>a|b,0);
const commonZones=new Set("Azshara|Ashenvale|Alterac Mountains|Arathi Highlands|Badlands|Blackrock Mountain|Blasted Lands|Burning Steppes|Darkshore|Desolace|Dun Morogh|Durotar|Duskwood|Dustwallow Marsh|Eastern Plaguelands|Elwynn Forest|Felwood|Feralas|Hillsbrad Foothills|Ironforge|Loch Modan|Moonglade|Mulgore|Orgrimmar|Redridge Mountains|Searing Gorge|Silithus|Silverpine Forest|Stonetalon Mountains|Stormwind City|Stormwind|Stranglethorn Vale|Swamp of Sorrows|Tanaris|Teldrassil|The Barrens|The Hinterlands|Thousand Needles|Thunder Bluff|Tirisfal Glades|Un'Goro Crater|Undercity|Western Plaguelands|Westfall|Wetlands|Winterspring|Riverglades|Zephras Isle|Darnassus|Ragefire Chasm|Wailing Caverns|The Deadmines|Deadmines|Shadowfang Keep|Blackfathom Deeps|The Stockade|Gnomeregan|Razorfen Kraul|Razorfen Downs|Scarlet Monastery|Uldaman|Zul'Farrak|Maraudon|Temple of Atal'Hakkar|The Temple of Atal'Hakkar|Sunken Temple|Blackrock Depths|Blackrock Spire|Dire Maul|Scholomance|Stratholme".split("|").map(norm));
export const knownNonRaidZone=s=>commonZones.has(norm(s));
const raidPatterns=[[/\b(?:the )?barrow deeps\b/i,"The Barrow Deeps"],[/\bhyjal summit\b/i,"Hyjal Summit"],[/\bonyxia(?:'s lair)?\b/i,"Onyxia's Lair"]];
const ambiguousRaid=/molten core|blackwing lair|ahn.qiraj|naxxramas|zul.gurub|\braid\b|mount hyjal|justice battlegear|malleable essence/i;
const tierQuest=/Falrin.s Vendetta|An Earnest Proposition|Just Compensation|Anthion.s Parting Words|Saving the Best for Last|Tier 0\.5|Dungeon Set 2/i;
const summon=/Theldren|Lord Valthalak|Mor Grayhoof|Isalien|Kormok|Jarien|Sothos|Executor Asharell/i;
const blockedTitle=/\b(?:battleground|honor rank|pvp|arena)\b/i;
const overlap=(a,b)=>!a?b:!b?a:a.filter(x=>b.includes(x));
const sourceNames=(db,qid)=>{const mask=Number(db.src?.quest?.[qid]||0);return Object.entries(db.src?._names||{}).filter(([bit])=>Math.floor(mask/2**Number(bit))%2===1).map(([,s])=>s);};
const current=(db,qid)=>!!db.qinfo?.[qid]||!!db.qtext?.[qid]?.rec||sourceNames(db,qid).some(s=>["questie","att","client"].includes(s));
const areaName=(db,id)=>db.dng?.[id]?.[0]||db.area?.[id]?.[0]||"";
function classify(s,raids,requireKnown=false){
 if(!s)return !requireKnown;
 for(const [rx,name] of raidPatterns)if(rx.test(s)){raids.add(name);return true;}
 if(ambiguousRaid.test(s))return false;
 return !requireKnown||commonZones.has(norm(s));
}
function restrictions(x,k,flags){
 let faction=k?.faction||"Both",classNames=null,raceNames=null;
 if(!["Both","Alliance","Horde"].includes(faction))return null;
 for(const [flag,side] of [["A","Alliance"],["H","Horde"]])if(flags.includes(flag)){if(faction!=="Both"&&faction!==side)return null;faction=side;}
 const m=Number(x[0]||0),cm=Number(x[1]||0);
 const allowedMask=Object.values(raceBits).reduce((a,b)=>a|BigInt(b),0n);
 if(!Number.isSafeInteger(m)||m< -1||!Number.isSafeInteger(cm)||cm< -1)return null;
 if(![0,-1,4294967295].includes(m)){
  const bits=BigInt(m);
  if((bits&allowedMask)===0n)return null;
  raceNames=Object.keys(raceBits).filter(n=>(bits&BigInt(raceBits[n]))!==0n);
  const a=(bits&4294967373n)!==0n,h=(bits&8589934770n)!==0n,side=a&&!h?"Alliance":h&&!a?"Horde":"Both";
  if(side!=="Both"){if(faction!=="Both"&&faction!==side)return null;faction=side;}
  if((bits&allowedMask)===allowedMask)raceNames=null;
 }
 if(![0,-1,4294967295].includes(cm)&&(cm&allClass)!==allClass){
  classNames=Object.keys(classes).filter(n=>cm&classes[n]);if(!classNames.length)return null;
 }
 if(k?.classes){const names=String(k.classes).split(",").map(s=>s.trim());if(names.some(n=>!Object.hasOwn(classes,n)))return null;classNames=overlap(classNames,names);}
 // ForeverDB marks any positive class mask as "c", including the all-class mask.
 if(classNames&&!classNames.length||flags.includes("c")&&!classNames&&!cm)return null;
 return {faction,classNames,raceNames};
}
export function questRouteReview(db,kb,lead){
 const map=kb instanceof Map?kb:new Map((kb?.quests||[]).map(q=>[Number(q.id),q]));
 const raids=new Set(),chain=[],visiting=new Set(),done=new Set();
 let faction="Both",classNames=null,raceNames=null,maxLevel=0,tier05QuestReward=false,tier05Boss=false,rep=0;
 const skills=new Map(),reputation=new Map();
 const fail=reason=>({reason,route:null});
 if(!db||lead?.kind!=="quest"||!(lead.observed||lead.corroborated)||!validId(lead.id))return fail("Quest reward not confirmed");
 function walk(qid){
  if(done.has(qid))return null;
  if(visiting.has(qid)||done.size+visiting.size>=64)return "Quest prerequisite cycle or excessive chain";
  visiting.add(qid);
  const q=db.quest?.[qid],x=db.qx?.[qid],k=map.get(qid),flags=String(db.qflag?.[qid]||"");
  if(!q||!q[0]||!Array.isArray(x)||!current(db,qid)||db.qgone?.[qid]||db.qreplaced?.[qid]||db.nyi?.["q"+qid]||/[une]/.test(flags))return "Quest availability or prerequisite details unresolved";
  const level=Number(q[2]||0);
  if(!validLevel(level)||k?.required_level!=null&&Number(k.required_level)!==level)return "Quest minimum level unresolved or conflicting";
  const skill=arr(x[13]),minRep=arr(x[18]);
  if(skill.some(Number)){if(skill.length!==2||!validId(skill[0])||!Number.isInteger(skill[1])||skill[1]<0||skill[1]>300)return "Quest profession requirement unresolved";skills.set(skill[0],Math.max(skills.get(skill[0])||0,skill[1]));}
  if(minRep.some(Number)){
   if(minRep.length!==2||!validId(minRep[0])||!Number.isFinite(minRep[1])||minRep[1]>42999)return "Quest reputation requirement unresolved";
   const value=minRep[1],rank=value>=42000?5:value>=21000?4:value>=9000?3:value>=3000?2:value>=0?1:0;
   rep=Math.max(rep,rank);reputation.set(minRep[0],Math.max(reputation.get(minRep[0])??-42000,value));
  }
  if(arr(x[20]).some(Number))return "Required quest source items need review";
  if(blockedTitle.test(q[0]))return "PvP requirement needs review";
  const r=restrictions(x,k,flags);if(!r)return "Quest class or race restrictions unresolved";
  if(r.faction!=="Both"){if(faction!=="Both"&&faction!==r.faction)return "Conflicting faction restrictions in chain";faction=r.faction;}
  classNames=overlap(classNames,r.classNames);raceNames=overlap(raceNames,r.raceNames);
  if(classNames&&!classNames.length||raceNames&&!raceNames.length)return "Incompatible class or race prerequisites";
  let zone=k?.zone||areaName(db,x[10]);
  if(!classify(zone,raids,true)||!classify(q[0],raids))return "Quest location or raid dependency unresolved";
  for(const s of [k?.start_where,k?.end_where])if(!classify(s,raids))return "Quest giver raid dependency unresolved";
  const entities=[...arr(db.qg?.[qid]),...arr(db.qe?.[qid]),...arr(x[7]).map(n=>"c"+n),...arr(x[8]).map(n=>"o"+n),...arr(x[22])];
  if(!arr(db.qg?.[qid]).length)return "Quest giver unresolved";
  for(const key of entities){
   if(typeof key!=="string"||! /^[co]\d+$/.test(key))return "Quest objective or giver unresolved";
   const entity=(key[0]==="c"?db.npc:db.obj)?.[key.slice(1)]?.[0];
   if(!entity)return "Quest objective name unresolved";
   if(!classify(entity,raids))return "Quest objective raid dependency unresolved";
   if(summon.test(entity))tier05Boss=true;
   if(key[0]==="c"&&arr(db.nevent?.[key.slice(1)]).length)return "Seasonal source requires review";
   for(const area of arr(db.ind?.[key]))if(!classify(areaName(db,area),raids,true))return "Quest objective location unresolved";
  }
  // Item objectives may depend on boss drops, crafting or reputation;
  // without an explicit acquisition chain leave those for review.
  if(arr(x[9]).length)return "Quest item objective dependencies require review";
  if(tierQuest.test(q[0]))tier05QuestReward=true;
  const pre=[...new Set([...arr(x[2]),...(validId(x[16])?[Number(x[16])]:[])])],group=arr(x[3]);
  if(group.length||arr(x[2]).length>1||pre.some(v=>!validId(v)))return "Alternative or grouped quest prerequisites require review";
  for(const p of pre){const reason=walk(Number(p));if(reason)return reason;}
  maxLevel=Math.max(maxLevel,level);chain.push(qid);visiting.delete(qid);done.add(qid);
  return null;
 }
 const reason=walk(Number(lead.id));if(reason)return fail(reason);
 const q=db.quest[lead.id],k=map.get(Number(lead.id)),zone=k?.zone||areaName(db,db.qx[lead.id][10]);
 return {reason:null,route:{type:"Quest",label:q[0]+(zone?" – "+zone:"")+(skills.size?" (requires "+[...skills].map(([id,level])=>(db.skill?.[id]?.[0]||"profession #"+id)+" "+level).join(", ")+")":""),verified:true,questVerified:true,rank:0,rep,faction,...(classNames?{classNames}:{}),...(raceNames?{raceNames}:{}),raidDependencies:[...raids].sort(),evidence:"https://www.wowhead.com/forever/quest="+lead.id,confidence:lead.observed?"foreverdb-observed-quest":"forever-quest-corroborated",questMinLevel:Number(q[2]),prerequisiteMinLevel:maxLevel,prerequisiteQuestIds:chain.filter(id=>id!==Number(lead.id)),tier05QuestReward,tier05Boss,requiredSkills:[...skills].map(([id,level])=>({id,level})),requiredReputation:[...reputation].map(([id,value])=>({id,value}))}};
}
