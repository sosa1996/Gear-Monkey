// Verify quest acquisition, not item stats. The ForeverDB JSON master uses
// zero-based JS offsets for the documented one-based Lua qx fields.
import {foreverOnly} from "./bulk-verification-core.mjs";

const arr=x=>Array.isArray(x)?x:[];
const validId=x=>Number.isSafeInteger(Number(x))&&Number(x)>0;
const validLevel=x=>Number.isInteger(x)&&x>=1&&x<=60;
const norm=s=>String(s||"").trim().normalize("NFKC").replace(/[’‘]/g,"'").toLowerCase();
const classes={Warrior:1,Paladin:2,Hunter:4,Rogue:8,Priest:16,Shaman:64,Mage:128,Warlock:256,Druid:1024};
const raceBits={Human:1,Orc:2,Dwarf:4,"Night Elf":8,Undead:16,Tauren:32,Gnome:64,Troll:128,"High Order Skyborne":4294967296,"Windshaper Skyborne":8589934592};
const professionNames={129:"First Aid",164:"Blacksmithing",165:"Leatherworking",171:"Alchemy",182:"Herbalism",185:"Cooking",186:"Mining",197:"Tailoring",202:"Engineering",333:"Enchanting",356:"Fishing",393:"Skinning"};
const allClass=Object.values(classes).reduce((a,b)=>a|b,0);
const commonZones=new Set("Azshara|Ashenvale|Alterac Mountains|Arathi Highlands|Badlands|Blackrock Mountain|Blasted Lands|Burning Steppes|Darkshore|Desolace|Dun Morogh|Durotar|Duskwood|Dustwallow Marsh|Eastern Plaguelands|Elwynn Forest|Felwood|Feralas|Hillsbrad Foothills|Ironforge|Loch Modan|Moonglade|Mulgore|Orgrimmar|Redridge Mountains|Searing Gorge|Silithus|Silverpine Forest|Stonetalon Mountains|Stormwind City|Stormwind|Stranglethorn Vale|Swamp of Sorrows|Tanaris|Teldrassil|The Barrens|The Hinterlands|Thousand Needles|Thunder Bluff|Tirisfal Glades|Un'Goro Crater|Undercity|Western Plaguelands|Westfall|Wetlands|Winterspring|Riverglades|Zephras Isle|Mount Hyjal|Darnassus|Ragefire Chasm|Wailing Caverns|The Deadmines|Deadmines|Shadowfang Keep|Blackfathom Deeps|The Stockade|Gnomeregan|Razorfen Kraul|Razorfen Downs|Scarlet Monastery|Scarlet Monastery - Graveyard|Scarlet Monastery - Library|Scarlet Monastery - Armory|Scarlet Monastery - Cathedral|Uldaman|Zul'Farrak|Maraudon|Blackmaw Hold|The Drowned City|Krol'dok Stronghold|Alcaz Prison|The Shaper's Terrace|City of Dalaran|Ruins of Lordaeron|Excavation Site: Wetlands|The Hall of Thanes|Manor Mistmantle|Temple of Atal'Hakkar|The Temple of Atal'Hakkar|Sunken Temple|Blackrock Depths|Blackrock Spire|Dire Maul|Scholomance|Stratholme".split("|").map(norm));
export const knownNonRaidZone=s=>commonZones.has(norm(s));
const raidPatterns=[[/\b(?:the )?barrow deeps\b/i,"The Barrow Deeps"],[/\bhyjal summit\b/i,"Hyjal Summit"],[/\bonyxia(?:'s lair)?\b/i,"Onyxia's Lair"]];
const ambiguousRaid=/molten core|blackwing lair|ahn.qiraj|naxxramas|zul.gurub|\braid\b|justice battlegear|malleable essence/i;
const tierQuest=/Falrin.s Vendetta|An Earnest Proposition|Just Compensation|Anthion.s Parting Words|Saving the Best for Last|Tier 0\.5|Dungeon Set 2/i;
const summon=/Theldren|Lord Valthalak|Mor Grayhoof|Isalien|Kormok|Jarien|Sothos|Executor Asharell/i;
const blockedTitle=/\b(?:battleground|honor rank|pvp|arena)\b/i;
// Exact item and object IDs checked on the Forever quest and object pages.
const reviewedQuestObjects=new Map([
 ["5063:12734",175966], // Enchanted Scarlet Thread, Stratholme.
 ["5067:12736",175965], // Frostwhisper's Embalming Fluid, Scholomance.
]);
// These specific collection objectives and their locations are described
// on the linked Wowhead Forever quest pages. Preserve the full chain checks.
const reviewedQuestObjectives=new Map([
 ["97490:278091",[269213,"drop","Winterspring"]],
 ["92011:250775",[571603,"object","Mount Hyjal"]],
 ["92011:269244",[572028,"object","Mount Hyjal"]],
 ["92011:269246",[572022,"object","Mount Hyjal"]],
 ["93407:263227",[617435,"object","Mount Hyjal"]],
 ["93444:274162",[264867,"drop","Mount Hyjal"]],
 ["93444:274151",[249493,"drop","Mount Hyjal"]],
 ["92533:273828",[264570,"drop","Mount Hyjal"]],
 ["92533:273832",[249551,"drop","Mount Hyjal"]],
 ["92317:272973",[249226,"drop","Mount Hyjal"]],
 ["92335:253239",[650227,"object","Mount Hyjal"]],
 ["92500:272974",[650219,"object","Mount Hyjal"]],
 ["95380:273008",[243509,"drop","Mount Hyjal"]],
 ["95317:274396",[260422,"drop","Mount Hyjal"]],
 ["96262:273304",[651048,"object","Mount Hyjal"]],
 ["95378:273290",[260818,"drop","Mount Hyjal"]],
 ["95378:273291",[260444,"drop","Mount Hyjal"]],
 ["95378:273292",[260443,"drop","Mount Hyjal"]],
 ["95319:268990",[652442,"object","Mount Hyjal"]],
 ["95319:274412",[637622,"object","Mount Hyjal"]],
 ["97404:278097",[269275,"drop","Winterspring"]],
 ["97404:278098",[269276,"drop","Winterspring"]],
 ["4503:11830",[9163,"drop","Un'Goro Crater"]],
 ["4503:11831",[9166,"drop","Un'Goro Crater"]],
 ["5242:13207",[9517,"drop","Felwood"]],
 ["5157:12907",[176184,"object","Felwood"]],
 ["5247:16973",[178224,"object","Dire Maul"]],
 ["5246:13313",[176356,"object","Azshara"]],
 ["5245:12896",[175888,"object","Winterspring"]],
 ["5245:12897",[175891,"object","Winterspring"]],
 ["5245:12898",[175892,"object","Winterspring"]],
 ["5245:12899",[175893,"object","Winterspring"]],
 ["5466:13626",[10508,"drop","Scholomance"]],
 ["5461:13585",[176630,"object","Arathi Highlands"]],
 ["5515:13725",[10503,"drop","Scholomance"]],
 ["7703:18336",[179545,"object","Dire Maul"]],
 ["91548:246780",[247015,"drop","Blasted Lands"]],
 ["91923:282028",[249051,"drop","Mount Hyjal"]],
 ["92069:249696",[247198,"drop","Blackmaw Hold"]],
 ["92069:249697",[247195,"drop","Blackmaw Hold"]],
 ["92702:274617",[653120,"object","Mount Hyjal"]],
 ["96992:276087",[656809,"object","Mount Hyjal"]],
 ["96992:276088",[656812,"object","Mount Hyjal"]],
 ["92014:274586",[249474,"drop","Mount Hyjal"]],
 ["3510:10598",[6140,"drop","Azshara"]],
 ["3510:10599",[6140,"drop","Azshara"]],
 ["3510:10600",[6140,"drop","Azshara"]],
 ["2623:8463",[950,"drop","Swamp of Sorrows"]],
 ["4507:11835",[10041,"drop","Un'Goro Crater"]],
 ["4496:11018",[157936,"object","Un'Goro Crater"]],
 ["4496:11837",[6552,"drop","Un'Goro Crater"]],
 ["718:4629",[2867,"object","Badlands"]],
 ["732:4640",[2944,"drop","Badlands"]],
 ["782:4640",[2944,"drop","Badlands"]],
 ["717:4615",[2757,"drop","Badlands"]],
 ["717:4645",[2759,"drop","Badlands"]],
 ["717:4843",[2858,"object","Badlands"]],
 ["717:4844",[2848,"object","Badlands"]],
 ["717:4845",[2842,"object","Badlands"]],
 ["793:4615",[2757,"drop","Badlands"]],
 ["793:4645",[2759,"drop","Badlands"]],
 ["793:4843",[2858,"object","Badlands"]],
 ["793:4844",[2848,"object","Badlands"]],
 ["793:4845",[2842,"object","Badlands"]],
 ["4061:11266",[7032,"drop","Burning Steppes"]],
 ["4063:11268",[8983,"drop","Blackrock Depths"]],
 ["4063:11269",[8905,"drop","Blackrock Depths"]],
 ["4903:12562",[175785,"object","Blackrock Spire"]],
 ["5001:12345",[175334,"object","Blackrock Spire"]],
 ["97378:277972",[269057,"drop","Feralas"]],
 ["1205:5945",[4841,"drop","Dustwallow Marsh"]],
 ["3123:9594",[2927,"drop","The Hinterlands","quest capture"]],
 ["3124:9595",[5300,"drop","Feralas","quest capture"]],
 ["3125:9596",[5276,"drop","Feralas","quest capture"]],
 ["3126:9593",[7584,"drop","Feralas","quest capture"]],
 ["3127:9597",[5357,"drop","Feralas","quest capture"]],
 ["3128:9589",[5357,"drop","Feralas"]],
 ["3128:9590",[7584,"drop","Feralas"]],
 ["3128:9591",[5300,"drop","Feralas"]],
 ["3128:9592",[5300,"drop","Feralas"]],
 ["3442:10509",[5852,"drop","Searing Gorge"]],
 ["3442:10511",[5854,"drop","Searing Gorge"]],
 ["3443:10551",[5846,"drop","Searing Gorge"]],
 ["3452:10552",[5860,"drop","Searing Gorge"]],
 ["3372:10442",[148506,"object","Searing Gorge"]],
 ["3566:10446",[8400,"drop","Searing Gorge"]],
 ["3566:10447",[8391,"drop","Searing Gorge"]],
 ["4136:11313",[9543,"drop","Blackrock Depths"]],
 ["501:3496",[2384,"drop","Hillsbrad Foothills"]],
 ["2937:9324",[2707,"drop","The Hinterlands"]],
 ["3527:10660",[7272,"drop","Zul'Farrak"]],
 ["3527:10661",[7795,"drop","Zul'Farrak"]],
 ["4787:12402",[175889,"object","The Hinterlands"]],
 ["3528:10663",[8443,"drop","The Temple of Atal'Hakkar"]],
 ["8412:20610",[1822,"drop","Western Plaguelands"]],
 ["8412:20611",[1815,"drop","Western Plaguelands"]],
 ["8413:20606",[5713,"drop","The Temple of Atal'Hakkar"]],
 ["8413:20607",[5715,"drop","The Temple of Atal'Hakkar"]],
 ["8413:20608",[5712,"drop","The Temple of Atal'Hakkar"]],
 ["7850:19071",[179922,"object","The Hinterlands"]],
 ["7849:19069",[179915,"object","The Hinterlands"]],
 ["7849:19070",[179914,"object","The Hinterlands"]],
 ["3161:8443",[140971,"object","Tanaris"]],
 ["7840:19034",[14748,"drop","The Hinterlands"]],
 ["3822:11058",[8977,"drop","Burning Steppes"]],
]);
const continentNames=new Set(["eastern kingdoms","kalimdor","azeroth","world"]);
const seasonal=/Darkmoon Faire|Feast of Winter Veil|Hallow.s End|Lunar Festival|Midsummer Fire Festival|Love is in the Air|Children.s Week|Brewfest/i;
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
// Area IDs identify zones; coordinates use a separate instance map ID.
export function questLocationIndex(db){
 const maps=new Map([[249,new Set(["Onyxia's Lair"])]]);
 const canonical=new Map();
 for(const [id,[name,map,parent]] of Object.entries(db.area||{})){
  if(!parent&&map>1&&name){
   const match=maps.get(map)||new Set();
   match.add(name);maps.set(map,match);
   if(norm(db.dng?.[id]?.[0])===norm(name))canonical.set(map,name);
  }
 }
 return key=>{
  const explicit=arr(db.ind?.[key]).map(id=>areaName(db,id)||"Unknown instance");
  const coordinates=arr(db.spwz?.[key]).map(row=>row[0]).filter(Number.isInteger);
  const instances=[...new Set(coordinates.filter(id=>id>1))].map(id=>{
   const names=maps.get(id);
   return canonical.get(id)||(names?.size===1?[...names][0]:"Unknown instance");
  });
  const outdoor=[...Object.keys(db.spm?.[key]||{}),...Object.keys(db.spz?.[key]||{})]
   .map(id=>db.umap?.[id]?.[0]).filter(name=>name&&!continentNames.has(norm(name)));
  return [...new Set([...explicit,...instances,...outdoor])];
 };
}

function objectiveProof(db,locations,market,completed,qid,id){
 if(!validId(id)||db.nyi?.["i"+id]||!db.item?.[id]?.[0])return null;
 if(market.has(Number(id)))return {id:Number(id),method:"auction-listing",raids:[]};
 for(const pre of completed){
  if(arr(db.qinfo?.[pre]?.rw).includes(Number(id)))return {id:Number(id),method:"prerequisite-reward",sourceId:pre,raids:[]};
 }
 const name=db.item[id][0],recorded=db.qtext?.[qid];
 const recordedObjective=recorded?.rec&&norm(recorded.o).includes(norm(name));
 const candidates=[];
 const confirmed=reviewedQuestObjectives.get(qid+":"+id);
 for(const [table,entity,prefix] of [["drop","npc","c"],["odrop","obj","o"]]){
  for(const [sourceId,chance] of arr(db[table]?.[id])){
   const key=prefix+sourceId,sourceName=db[entity]?.[sourceId]?.[0];
   const questReviewed=confirmed&&sourceId===confirmed[0]&&confirmed[1]===(prefix==="c"?"drop":"object");
   const reviewed=questReviewed||prefix==="o"&&reviewedQuestObjects.get(qid+":"+id)===sourceId&&chance>0;
   if(!sourceName||prefix==="c"&&db.nevent?.[sourceId]||
      prefix==="o"&&!reviewed&&(db.glock?.[sourceId]||db.oskill?.[sourceId]||db.chestLock?.[sourceId]))continue;
   const sample=db.seen?.[key]?.[id];
   const observed=sample?.[0]>0&&sample?.[1]>0;
   const foreverLoot=chance>0&&foreverOnly(db,"item",id)&&foreverOnly(db,entity,sourceId);
   const recordedTarget=recordedObjective&&chance>0&&norm(recorded.o).includes(norm(sourceName));
   if(!observed&&!foreverLoot&&!recordedTarget&&!reviewed)continue;
   const reported=locations(key),areas=questReviewed&&!reported.length?[confirmed[2]]:reported,raids=new Set();
   if(!areas.length||!areas.every(area=>classify(area,raids,true))||!classify(sourceName,raids))continue;
   candidates.push({id:Number(id),method:(questReviewed&&confirmed[3])||(prefix==="c"?"drop":"object"),sourceId,...(questReviewed?{evidence:"https://www.wowhead.com/forever/quest="+qid}:reviewed?{evidence:"https://www.wowhead.com/forever/object="+sourceId}:{}),raids:[...raids],summon:tierQuest.test(sourceName)||summon.test(sourceName)});
  }
 }
 return candidates.sort((a,b)=>a.raids.length-b.raids.length||Number(a.summon)-Number(b.summon))[0]||null;
}
export function questRouteReview(db,kb,lead,{locations=db?questLocationIndex(db):null,market=new Set()}={}){
 const map=kb instanceof Map?kb:new Map((kb?.quests||[]).map(q=>[Number(q.id),q]));
 let raids=new Set(),chain=[],visiting=new Set(),done=new Set(),skills=new Map(),reputation=new Map(),items=new Map();
 let faction="Both",classNames=null,raceNames=null,maxLevel=0,tier05QuestReward=false,tier05Boss=false,rep=0,alternativesChecked=0;
 const checkpoint=()=>({
  raids:new Set(raids),chain:[...chain],visiting:new Set(visiting),done:new Set(done),
  skills:new Map(skills),reputation:new Map(reputation),items:new Map(items),
  faction,classNames,raceNames,maxLevel,tier05QuestReward,tier05Boss,rep,
 });
 function restore(state){
  ({raids,chain,visiting,done,skills,reputation,items,faction,classNames,raceNames,maxLevel,tier05QuestReward,tier05Boss,rep}=state);
 }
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
  if(blockedTitle.test(q[0]))return "PvP requirement needs review";
  if(seasonal.test(q[0]))return "Seasonal source requires review";
  const r=restrictions(x,k,flags);if(!r)return "Quest class or race restrictions unresolved";
  if(r.faction!=="Both"){if(faction!=="Both"&&faction!==r.faction)return "Conflicting faction restrictions in chain";faction=r.faction;}
  classNames=overlap(classNames,r.classNames);raceNames=overlap(raceNames,r.raceNames);
  if(classNames&&!classNames.length||raceNames&&!raceNames.length)return "Incompatible class or race prerequisites";
  const declared=[k?.zone,areaName(db,x[10])].filter(Boolean);
  if(declared.some(s=>!classify(s,raids))||!classify(q[0],raids))return "Quest location or raid dependency unresolved";
  const places=[k?.start_where,k?.end_where].filter(Boolean);
  if(places.some(s=>!classify(s,raids)))return "Quest giver raid dependency unresolved";
  const givers=arr(db.qg?.[qid]),knownPlace=[...declared,...places].some(s=>classify(s,raids,true));
  if(!knownPlace&&(!givers.length||!givers.every(key=>locations(key).some(s=>classify(s,raids,true)))))return "Quest location or raid dependency unresolved";
  const entities=[...givers,...arr(db.qe?.[qid]),...arr(x[7]).map(n=>"c"+n),...arr(x[8]).map(n=>"o"+n),...arr(x[22])];
  if(!arr(db.qg?.[qid]).length)return "Quest giver unresolved";
  for(const key of entities){
   if(typeof key!=="string"||! /^[co]\d+$/.test(key))return "Quest objective or giver unresolved";
   const entity=(key[0]==="c"?db.npc:db.obj)?.[key.slice(1)]?.[0];
   if(!entity)return "Quest objective name unresolved";
   if(!classify(entity,raids))return "Quest objective raid dependency unresolved";
   if(summon.test(entity))tier05Boss=true;
   if(key[0]==="c"&&arr(db.nevent?.[key.slice(1)]).length)return "Seasonal source requires review";
   const objectiveAreas=locations(key);
   for(const area of objectiveAreas)if(!classify(area,raids,true))return "Quest objective location unresolved";
  }
  if(tierQuest.test(q[0]))tier05QuestReward=true;
  // Questie requires every group prerequisite and at least one single option.
  const single=[...new Set(arr(x[2]))],group=[...new Set(arr(x[3]))];
  if([...single,...group].some(v=>!validId(v)))return "Active or unavailable quest prerequisites require review";
  const required=[...new Set([...group,...(validId(x[16])?[Number(x[16])]:[]),...(single.length===1?single:[])])];
  for(const p of required){const reason=walk(Number(p));if(reason)return reason;}
  if(single.length>1&&!single.some(p=>done.has(Number(p)))){
   let verified=false;
   for(const pre of single){
    if(++alternativesChecked>64)return "Excessive alternative quest prerequisites";
    const state=checkpoint();
    if(!walk(Number(pre))){verified=true;break;}
    restore(state);
   }
   if(!verified)return "Alternative quest prerequisites require review";
  }
  for(const id of new Set([...arr(x[9]),...arr(x[20])])){
   // The quest-provided Egg of Hakkar becomes a Filled Egg once the
   // Avatar's Essence is collected. The essence still needs its own proof.
   const filledEgg=qid===3528&&id===10662&&arr(x[20]).includes(10663)&&db.item?.[10662]?.[0]==="Filled Egg of Hakkar";
   const filledWaterskin=qid===93830&&id===263030&&db.item?.[id]?.[0]==="Filled Hyjal Waterskin";
   const proof=filledEgg||filledWaterskin?{id,method:"quest-provided-item",sourceId:qid,raids:[],
    evidence:"https://www.wowhead.com/forever/quest="+qid}:objectiveProof(db,locations,market,done,qid,id);
   if(!proof)return arr(x[20]).includes(id)?"Required quest source items need review":"Quest item objective dependencies require review";
   for(const raid of proof.raids)raids.add(raid);
   tier05Boss||=!!proof.summon;
   items.set(proof.id,proof);
  }
  maxLevel=Math.max(maxLevel,level);chain.push(qid);visiting.delete(qid);done.add(qid);
  return null;
 }
 const reason=walk(Number(lead.id));if(reason)return fail(reason);
 const q=db.quest[lead.id],k=map.get(Number(lead.id));
 const zone=[k?.zone,areaName(db,db.qx[lead.id][10]),k?.start_where,k?.end_where].find(s=>s&&classify(s,new Set(),true));
 const access=Number(lead.id)===7703?" · Requires Gordok Tribute":"";
 return {reason:null,route:{type:"Quest",label:q[0]+(zone?" – "+zone:"")+access+(skills.size?" (requires "+[...skills].map(([id,level])=>(db.skill?.[id]?.[0]||professionNames[id]||"profession #"+id)+" "+level).join(", ")+")":""),verified:true,questVerified:true,rank:0,rep,faction,...(classNames?{classNames}:{}),...(raceNames?{raceNames}:{}),raidDependencies:[...raids].sort(),evidence:"https://www.wowhead.com/forever/quest="+lead.id,confidence:lead.observed?"foreverdb-observed-quest":"forever-quest-corroborated",questMinLevel:Number(q[2]),prerequisiteMinLevel:maxLevel,prerequisiteQuestIds:chain.filter(id=>id!==Number(lead.id)),tier05QuestReward,tier05Boss,requiredSkills:[...skills].map(([id,level])=>({id,level})),requiredReputation:[...reputation].map(([id,value])=>({id,value})),requiredItems:[...items.values()]}};
}
