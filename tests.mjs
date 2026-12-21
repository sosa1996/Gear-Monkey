import {createNode,bindGearSlots,formatItemStats,weaponSpeed,itemTooltip,formatTooltipStats,equippedSetBonuses,stepWeight} from "./ui.mjs";
import test from "node:test";
import {hunterPreset,validHunterRanks,spentRanks} from "./hunter-talents.mjs";
import {pendingAfterEdit,setLibrary,buildLink,readSharedBuild,wowSimsExport,wowSimsLink} from "./sets.mjs";
import {runSetSimulation,simPresetId,simulationInput,simulationRequest,simulationSummary,simulationVersion} from "./simulation.mjs";
import {comparisonSettings,encodeSimSettings,simulationComparisonLink} from "./simulation-link.mjs";
import {runPrecisionBlocks,simulationBlock} from "./simulation-precision.mjs";
import {simulationResultCache} from "./simulation-cache.mjs";
import {defaultSimConfig,simTalentIssue,checkSimRotation,simConsumeFields,simConsumeOptions} from "./simulation-config.mjs";
import {tooltipText} from "./simulation-tooltip-text.mjs";
import {orderSimConsumables} from "./simulation-consumable-order.mjs";
import {enchantLabel,enchantOptions,savedEnchants,selectedEnchant} from "./enchants.mjs";
import {plannerEnchantData,simEnchantData} from "./scripts/wowsims-enchant-data.mjs";
import {rotationSchemaIssue} from "./simulation-rotation-editor.mjs";
import {simTimeline} from "./simulation-details.mjs";
import {importWeightPreset,exportWeightPreset} from "./weight-presets.mjs";
import {hitModeCap,referenceDamage,bonusSpellHit,spellGearCap} from "./engine.mjs";
import {previewSetEffects,tierOneAbilityWeights,bearArmor,tankEffectiveHealth,healerMetrics,rankEnchantOptions,defenseGearTarget} from "./engine.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync,inflateSync} from "node:zlib";
import {guideItems,pixXizzixRoutes} from "./guide-data.mjs";
import {PROFILES,savedSourceFilters,defaults,RAIDS,eligibility,hitCap,optimize,score,hitValue,canBrowse,canPlanItem,rankingPreferenceEnabled,rankingPreference,rawStatsOnly,compareCandidates,weaponSetChange,equipmentGroup,normalizeEquipped,planEquip,toggleSlotSelection,characterChoices,selectCharacter,resetGearFilters,lockedItemAllowed,defaultStatWeights,effectiveStatWeights,sanitizeWeightOverrides,MAX_STAT_WEIGHT,gearSlot,slotFits,meleeHitTarget,furyHitDetails,offhandTalentHit,bonusHit,defenseTotal,avoidanceBreakdown,expertiseValue,tankPreset} from "./engine.mjs";
import {SEED,FURY_SEED,normalizeAll,playerRecordReason,auditCacheRecords,isResearchCandidate,isPublishedGear,raidGatedItem,AQ40,expandRandomAffixes,mergeReviewedDiscoveries,mergeCatalogReview,generalUseItem,parseStats} from "./catalog.mjs";
const p=PROFILES["paladin-ret"],f=defaults(),future=Date.parse("2027-01-01");
const item=id=>SEED.find(i=>i.id===id);
test("two-hander sets, shared world drops and both Shaper's Terrace quest routes",()=>{
 const rows=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 const byId=new Map(rows.map(i=>[i.id,i])),axe=byId.get(1263),polearm=byId.get(279910),cleaver=byId.get(279908),orb=byId.get(279912);
 for(const p of Object.values(PROFILES)){
  const f=defaults(p),enabled=["paladin-ret","paladin-shock","warrior-arms","shaman-enh"].includes(f.profile);
  assert.equal(!!f.twoHandMode,enabled);
  if(!enabled)continue;
  assert.equal(planEquip(axe,p,f,[],null,future).status,"equip");
  assert.ok(!eligibility(cleaver,p,f,future));assert.ok(!eligibility(orb,p,f,future));
  const modeOff={...f,twoHandMode:false};
  assert.ok(eligibility(cleaver,p,modeOff,future));assert.ok(eligibility(orb,p,modeOff,future));
  assert.ok(!resetGearFilters(modeOff).twoHandMode);
  const gear=[axe,cleaver,orb],main=p.slots.indexOf("Main Hand"),off=p.slots.indexOf("Off Hand");
  const result=optimize(gear,p,f,future);
  assert.equal(result.picks[main].id,1263);assert.equal(result.picks[off],null);
  const fixed=p.slots.map(()=>null);fixed[off]=orb;
  const mixed=optimize(gear,p,modeOff,future,fixed);
  assert.equal(mixed.picks[main].id,279908);assert.equal(mixed.picks[off].id,279912);
 }
 for(const p of [PROFILES["hunter-bm"],PROFILES["hunter-mm"]]){
  for(const race of Object.keys(p.races)){
   const f={...defaults(p),race};
   assert.equal(planEquip(polearm,p,f,[],null,future).status,"equip");
   assert.ok(eligibility(polearm,p,f,future));
   assert.ok(!eligibility(polearm,p,{...f,types:f.types.filter(t=>t!=="Quest")},future));
   const wrongFaction=polearm.routes.filter(r=>r.faction!==p.races[race].faction);
   assert.ok(!eligibility({...polearm,routes:wrongFaction},p,f,future));
  }
 }
});
test("both Hunter specs and Fury can switch Auto-fill to two-handed weapons",()=>{
 const rows=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 const byId=new Map(rows.map(i=>[i.id,i]));
 const twoHand=byId.get(279910),ranged=byId.get(18323);
 const first={...byId.get(279908),stats:{ap:300,dps:100}};
 const second={...byId.get(12797),stats:{ap:300,dps:100}};
 const pool=[twoHand,ranged,first,second];
 for(const id of ["hunter-bm","hunter-mm","warrior-fury"]){
  const p=PROFILES[id],f={...defaults(p),extraHit:8},mode={...f,twoHandMode:true};
  const main=p.slots.indexOf("Main Hand"),off=p.slots.indexOf("Off Hand"),range=p.slots.indexOf("Ranged");
  assert.equal(f.twoHandMode,false,id);
  assert.ok(eligibility(first,p,f,future),id);
  assert.ok(!eligibility(first,p,mode,future),id);
  assert.ok(canBrowse(twoHand,p,mode),id);
  if(id==="warrior-fury"){
   assert.ok(!canBrowse(twoHand,p,f));
   assert.ok(!eligibility(twoHand,p,f,future));
   assert.equal(planEquip(twoHand,p,f,[],main,future).status,"unavailable");
   assert.equal(optimize([twoHand,ranged],p,f,future).picks[main],null);
   const old=p.slots.map((_,index)=>index===main?twoHand:null);
   assert.equal(normalizeEquipped(old,p,f,future,[main],true)[main],null);
  }
  const original=optimize(pool,p,f,future).picks;
  assert.ok(original[main]&&original[off],id);
  const twoHandResult=optimize(pool,p,mode,future).picks;
  assert.equal(twoHandResult[main]?.id,twoHand.id,id);
  assert.equal(twoHandResult[off],null,id);
  assert.equal(twoHandResult[range]?.id,ranged.id,id);
  assert.ok(resetGearFilters(mode).twoHandMode,id);
  assert.equal(planEquip(twoHand,p,mode,[],main,future).picks[main].id,twoHand.id,id);
  if(p.dualWield){
   const details=furyHitDetails(p,mode,score(p,mode,twoHandResult).stats,twoHandResult);
   assert.equal(details.mainAuto,details.ability);
  }
 }
});
test("all specs of a class can browse and equip the same verified items with the same filters",()=>{
 const rows=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 for(const name of new Set(Object.values(PROFILES).map(p=>p.className))){
  const profiles=Object.values(PROFILES).filter(p=>p.className===name);
  for(const race of Object.keys(profiles[0].races)){
   const inventories=profiles.map(p=>{
    const f={...defaults(p),race,twoHandMode:false};
    return rows.filter(i=>(name!=="Warrior"||i.slot!=="Two-Hand")&&eligibility(i,p,f,future)).map(i=>i.id);
   });
   for(const ids of inventories.slice(1))assert.deepEqual(ids,inventories[0],name+" / "+race);
  }
 }
 const byId=new Map(rows.map(i=>[i.id,i])),ret=PROFILES["paladin-ret"],f={...defaults(ret),twoHandMode:false};
 const sword=byId.get(12797),shield=rows.find(i=>i.weapon==="Shield"&&eligibility(i,ret,f,future));
 const withSword=planEquip(sword,ret,f,[],null,future);
 assert.equal(withSword.status,"equip");
 const withShield=planEquip(shield,ret,f,withSword.picks,null,future);
 assert.equal(withShield.status,"equip");
 const twoHand=rows.find(i=>i.slot==="Two-Hand"&&eligibility(i,ret,f,future));
 assert.equal(planEquip(twoHand,ret,f,withShield.picks,null,future,[ret.slots.indexOf("Off Hand")]).status,"blocked");
 assert.equal(planEquip(twoHand,ret,f,withShield.picks,null,future).picks[ret.slots.indexOf("Off Hand")],null);
 const daggerRogue=PROFILES["rogue-daggers"],rf=defaults(daggerRogue);
 assert.equal(planEquip(sword,daggerRogue,rf,[],null,future).status,"equip");
 assert.ok(optimize([sword,byId.get(12590)],daggerRogue,rf,future).picks.filter(Boolean).every(i=>i.weapon==="Dagger"));
 assert.ok(!eligibility(byId.get(20512),daggerRogue,rf,future));
 assert.ok(!eligibility(sword,ret,{...f,craftedMode:"avoidAll"},future));
});
test("reviewed weapons appear for each compatible spec with matching acquisition filters",()=>{
 const rows=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 const byId=new Map(rows.map(i=>[i.id,i]));
 const examples=[
  [17705,["Paladin","Warrior","Rogue","Hunter","Warlock","Mage"]],
  [2099,["Warrior","Rogue","Hunter"]],
  [18673,["Paladin","Warrior","Shaman"]],
  [20556,["Shaman"],{faction:"Horde"}],
  [271936,["Paladin","Warrior","Rogue","Shaman","Druid","Priest"],{faction:"Alliance",rep:4}],
  [272856,["Warrior","Rogue","Shaman","Hunter","Druid","Priest","Warlock","Mage"],{faction:"Alliance",rank:14}],
  [272432,["Shaman"]],
  [17068,["Paladin","Warrior","Rogue","Shaman","Hunter"],{raid:"Onyxia's Lair"}],
  [278219,["Warrior","Rogue","Hunter"],{raid:"Hyjal Summit"}],
  [278666,["Warrior","Rogue","Hunter"],{raid:"The Barrow Deeps"}]
 ];
 for(const [id,classes,{faction,rep=0,rank=0,raid}={}] of examples){
  const weapon=byId.get(id);
  assert.ok(weapon?.approved,"Missing verified weapon "+id);
  for(const profile of Object.values(PROFILES))for(const [race,{faction:side}] of Object.entries(profile.races)){
   const f={...defaults(profile),race,twoHandMode:false,rank,rep,raidsEnabled:!!raid,raids:raid?[raid]:[]};
   const expected=classes.includes(profile.className)&&(!faction||faction===side);
   const label=weapon.name+" / "+profile.className+" "+profile.name+" / "+race;
   assert.equal(eligibility(weapon,profile,f,future),expected,label);
   if(expected){
    assert.equal(planEquip(weapon,profile,f,[],null,future).status,"equip",label);
    if(raid)assert.ok(!eligibility(weapon,profile,{...f,raidsEnabled:false},future),label);
    if(rep)assert.ok(!eligibility(weapon,profile,{...f,rep:rep-1},future),label);
    if(rank)assert.ok(!eligibility(weapon,profile,{...f,rank:rank-1},future),label);
   }
  }
 }
});
test("Hunter and Shaman trinket lists and Auto-fill follow guide tiers by default",()=>{
 const rows=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 const byId=new Map(rows.map(i=>[i.id,i]));
 const pickedIds=result=>result.picks.filter(Boolean).map(i=>i.id).sort((a,b)=>a-b);
 for(const [profile,first,second] of [
  ["hunter-bm",13965,22321],["hunter-mm",13965,22321],
  ["shaman-ele",272438,18471],["shaman-enh",13965,22321]
 ]){
  const p=PROFILES[profile],f=defaults(p),guide=byId.get(first),other=byId.get(second);
  const raw=[990061,990062].map(id=>({...guide,id,uniqueGroup:String(id),stats:{agi:200,ap:200,sp:200}}));
  const pool=[guide,other,...raw],settings={...f,trinketRawStats:true};
  assert.ok(compareCandidates({i:guide,value:0},{i:raw[0],value:200},p,f,false,"Trinket")<0,profile);
  assert.ok(compareCandidates({i:guide,value:0},{i:raw[0],value:200},p,settings,false,"Trinket")>0,profile);
  assert.deepEqual(pickedIds(optimize(pool,p,f,future)),[first,second].sort((a,b)=>a-b),profile);
  assert.deepEqual(pickedIds(optimize(pool,p,settings,future)),raw.map(i=>i.id),profile);
  const hit={...raw[0],stats:{hit:17}};
  assert.deepEqual(pickedIds(optimize([guide,other,hit],p,f,future)),[first,second].sort((a,b)=>a-b),profile+" guide priority");
  assert.ok(!pickedIds(optimize(pool,p,f,future,[],[first])).includes(first),profile+" blacklist");
 }
 const p=PROFILES["shaman-ele"],f=defaults(p),crafted=byId.get(249469);
 assert.ok(eligibility(crafted,p,f,future));
 assert.ok(!eligibility(crafted,p,{...f,avoidT05Bosses:true},future));
 assert.equal(byId.get(18471).stats.sp,18);
 assert.equal(byId.get(13968).stats.spellCrit,1);
 assert.ok(!eligibility(byId.get(260205),PROFILES["hunter-bm"],{...defaults(PROFILES["hunter-bm"]),race:"Orc"},future));
});
test("Trinket effects change the best legal pair and account for shared cooldowns and expertise",()=>{
 const rows=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 const byId=new Map(rows.map(i=>[i.id,i]));
 const p=PROFILES["warrior-fury"],f={...defaults(p),trinketFightSeconds:15},raw={...f,trinketRawStats:true};
 const [breadth,molten,heart,justice,expertise,emblem]=[13965,249470,22321,11815,272437,22268].map(id=>byId.get(id));
 const ep=(items,settings=f)=>score(p,settings,items).trinketEP;
 assert.ok(ep([heart])>0);
 assert.equal(ep([heart],raw),0);
 assert.ok(ep([breadth,molten])<ep([breadth])+ep([molten]));
 assert.ok(Math.abs(ep([breadth,molten],{...f,trinketFightSeconds:180})-ep([breadth],{...f,trinketFightSeconds:180})-
  ep([molten],{...f,trinketFightSeconds:180}))<1e-8);
 const gear=[breadth,heart,justice,expertise],ids=result=>result.picks.filter(Boolean).map(i=>i.id).sort((a,b)=>a-b);
 assert.deepEqual(ids(optimize(gear,p,f,future)),[breadth.id,heart.id]);
 assert.ok(!ids(optimize(gear,p,raw,future)).includes(heart.id));
 const slot=p.slots.indexOf("Trinket"),existing=p.slots.map((_,index)=>index===slot?breadth:null);
 const plan=planEquip(heart,p,f,existing,null,future,[slot]);
 assert.equal(plan.trinketDelta,ep([heart]));
 assert.deepEqual(ids(optimize(gear,p,f,future,existing,[heart.id])),ids(optimize(gear.filter(i=>i!==heart),p,f,future,existing)));
 const owned=p.slots.map((_,index)=>index===slot?emblem:null);
 assert.equal(planEquip(emblem,p,f,owned,slot+1,future,[slot]).status,"blocked");
 assert.deepEqual(ids(optimize([emblem],p,f,future)),[emblem.id]);
 const expertiseGear={...expertise,slot:"Finger",stats:{exp:p.expertiseBehind}};
 assert.equal(score(p,raw,[expertiseGear,expertise]).score,score(p,raw,[expertiseGear]).score);
});
test("Shaman equipment, spell damage and hit talents follow the selected specialization",()=>{
 const rows=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 for(const id of ["shaman-ele","shaman-enh"]){
  const p=PROFILES[id],f={...defaults(p),race:"Orc"};
  assert.deepEqual(Object.keys(p.races),["Dwarf","Orc","Tauren","Troll","Windshaper Skyborne"]);
  assert.equal(gearSlot({slot:"One-Hand",weapon:"Sword"},p),null);
  assert.ok(!slotFits({slot:"One-Hand",weapon:"Axe"},"Off Hand",p));
  assert.ok(slotFits({slot:"Two-Hand",weapon:"Staff"},"Main Hand",p));
  const pool=rows.filter(i=>i.classes.includes("Shaman")&&gearSlot(i,p));
  assert.ok(pool.some(i=>i.weapon==="Held In Off-hand"));
  assert.ok(pool.some(i=>i.id===22395&&i.stats.shockDamage===2));
  for(const mode of ["raid","world"]){
   const opts={...f,hitMode:mode},target=mode==="world"?5:p.spellCaster?17:8;
   assert.equal(hitModeCap(opts),target);
   const r=optimize(pool,p,opts,future),s=score(p,opts,r.picks);
   assert.ok(r.picks.at(-1));assert.ok(r.picks.at(-3));assert.ok(r.picks.at(-3).slot!=="Two-Hand"||!r.picks.at(-2));
   assert.ok(Math.abs(r.score-s.score)<1e-6);assert.ok(Number.isFinite(referenceDamage(p,opts,r.picks)));
  }
  if(p.spellCaster){
   assert.equal(hitCap(p,f),12);assert.equal(hitCap(p,{...f,talent:1}),16);
   const impact=stats=>referenceDamage(p,f,[{stats}])-referenceDamage(p,f,[]);
   assert.ok(impact({naturePower:10})>0);assert.equal(impact({naturePower:10}),impact({sp:10}));
   assert.equal(impact({dps:40,ap:100,firePower:10}),0);
   assert.ok(Number.isFinite(score(p,{...f,customWeights:{sp:2}},[{stats:{sp:20}}]).score));
  }else{
   assert.equal(bonusHit(p,{...f,talent:0,maelstromRank:5}),0);
   assert.equal(hitValue(p,f,4),hitValue(p,f,3));
   assert.ok(hitValue(p,{...f,maelstromRank:0},4)>hitValue(p,f,3));
  }
 }
});
test("Hunter PvE presets, tier gates and the 51-point budget",()=>{
 for(const key of ["bm","mm"]){
  const ranks=hunterPreset(key);
  assert.equal(spentRanks(ranks),51);assert.ok(validHunterRanks(ranks));
  assert.ok(!validHunterRanks({...ranks,improvedRevivePet:1}));
 }
 assert.ok(validHunterRanks({}));
 assert.ok(!validHunterRanks({bestialWrath:1}));
 assert.ok(!validHunterRanks({unknownTalent:1}));
 assert.ok(!validHunterRanks({deadlyAspects:5.5}));
});
test("Hunter ranged scoring, hand occupancy, saved talents and both combat modes",()=>{
 const rows=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 for(const key of ["bm","mm"]){
  const p=PROFILES["hunter-"+key],f=defaults(p);
  const main=p.slots.indexOf("Main Hand"),off=p.slots.indexOf("Off Hand"),ranged=p.slots.indexOf("Ranged");
  const melee=rows.find(i=>i.slot==="One-Hand"&&slotFits(i,"Off Hand",p)&&eligibility(i,p,f,future));
  const staff=rows.find(i=>i.slot==="Two-Hand"&&slotFits(i,"Main Hand",p)&&eligibility(i,p,f,future));
  const gear=p.slots.map(()=>null);gear[off]=melee;
  assert.equal(planEquip(staff,p,f,gear,main,future,[off]).status,"blocked");
  const swap=planEquip(staff,p,f,gear,main,future).picks;
  assert.equal(swap[off],null);assert.equal(swap[main].id,staff.id);
  assert.equal(planEquip(melee,p,f,swap,off,future,[main]).status,"blocked");
  assert.equal(planEquip(melee,p,f,swap,off,future).picks[main],null);
  assert.equal(gearSlot({slot:"Ranged",weapon:"Thrown"},p),"Ranged");
  const points={deflection:5,survivalist:5,surefooted:3};
  assert.ok(validHunterRanks(points));assert.equal(bonusHit(p,{...f,hunterTalents:points}),3);
  const intItem=p.slots.map((_,j)=>j===0?{stats:{int:10}}:null);
  assert.equal(score(p,f,intItem).score-score(p,{...f,hunterTalents:{}},intItem).score,10);
  for(const hitMode of ["raid","world"]){
   const opts={...f,hitMode};const fixed=p.slots.map(()=>null);fixed[main]=staff;
   const result=optimize(rows,p,opts,future,fixed);
   assert.equal(result.picks[main].id,staff.id);assert.equal(result.picks[off],null);
   assert.ok(result.picks[ranged]);
   assert.ok(Number.isFinite(referenceDamage(p,opts,result.picks)));
   const modified=result.picks.slice();modified[main]={...staff,stats:{...staff.stats,dps:99999}};
   assert.equal(score(p,opts,modified).score,score(p,opts,result.picks).score);
   const bow=modified[ranged];modified[ranged]={...bow,stats:{...bow.stats,dps:bow.stats.dps+1}};
   assert.ok(score(p,opts,modified).score>score(p,opts,result.picks).score);
  }
 }
});
test("Pawn v1 imports Forever percentage weights and combined weapon channels",()=>{
 const fury=PROFILES["warrior-fury"];
 const pawn='( Pawn: v1: "Fury EP": Class=Warrior, Spec=Fury, Strength=1.2, HitRating=25, CritRating=14, HasteRating=3.5, ExpertiseRating=9, Dps=1, MeleeDps=3, OffHandDps=-2, MasteryRating=2, IsShield=X )';
 const imported=importWeightPreset(pawn,fury,defaults(fury));
 assert.equal(imported.name,"Fury EP");
 assert.deepEqual(imported.mapped,{str:1.2,hit:25,crit:14,haste:3.5,exp:9,dps:4,offhandDps:2});
 assert.equal(imported.weights.ap,0);
 assert.deepEqual(imported.skipped,["MasteryRating","IsShield"]);
 const moonkin=PROFILES["druid-balance"],settings=defaults(moonkin);
 const spell=importWeightPreset('( Pawn: v1: "Moonkin": SpellDamage=1, SpellHitRating=11, SpellCritRating=8, SpellHasteRating=5, CritRating=0 )',moonkin,settings);
 assert.deepEqual(spell.mapped,{sp:1,hit:11,crit:8,spellCrit:8,haste:5});
 assert.throws(()=>importWeightPreset('( Pawn: v1: "Wrong": MasteryRating=2 )',fury,defaults(fury)),/No weights/);
 assert.throws(()=>importWeightPreset('( Pawn: v1: "Invalid": Strength:1 )',fury,defaults(fury)),/invalid stat line/);
});

test("Sixty Upgrades imports EP links and lets each points profile use its own values",()=>{
 const tank=PROFILES["paladin-prot"],settings=defaults(tank);
 const linked=importWeightPreset("https://sixtyupgrades.com/forever/ep/import?name=Tank+EP&spellDamage=1.3&hit=15&crit=10&expertise=15&armor=0.9",tank,settings);
 assert.equal(linked.name,"Tank EP");
 assert.deepEqual(linked.mapped,{sp:1.3,armor:.9,exp:15,hit:15,crit:10});
 const backup=JSON.stringify({name:"Gear set",items:[{id:7}],stats:{stamina:900},
  points:[{name:"Threat",stats:{stamina:1,spellDamage:3,hit:15}},{name:"Survival",stats:{stamina:3,armor:1,defense:2}}]});
 const imported=importWeightPreset(backup,tank,settings,1);
 assert.deepEqual(imported.choices,["Threat","Survival"]);
 assert.equal(imported.name,"Survival");
 assert.deepEqual(imported.mapped,{sta:3,armor:1,def:2});
 assert.equal(imported.weights.sp,0);
 const armorWeight=score(tank,{...settings,customWeights:imported.weights},[{stats:{armor:10}}]);
 assert.equal(armorWeight.score,10);
 const holy=importWeightPreset("https://sixtyupgrades.com/forever/ep/import?spellDamage=2&holyDamage=3",tank,settings);
 assert.equal(score(tank,{...settings,customWeights:holy.weights},[{stats:{holyPower:10,sp:5}}]).score,40);
 assert.throws(()=>importWeightPreset('{"items":[],"stats":{"stamina":900},"points":[]}',tank,settings),/no weight profile/);
 assert.throws(()=>importWeightPreset("https://example.com/forever/ep/import?strength=2",tank,settings),/Sixty Upgrades/);
});

test("Gear Monkey weights round-trip and named presets are isolated by specialization",()=>{
 const rows=new Map(),storage={getItem:key=>rows.get(key),setItem:(key,value)=>rows.set(key,value)};
 const library=setLibrary(storage),profile="paladin-ret";
 const values={name:"Raid",tankPreset:null,weights:{str:3,sp:0,tier2106p5:48}};
 const first=library.saveWeightPreset(profile,values);
 const second=library.saveWeightPreset(profile,values);
 assert.equal(second.name,"Raid (2)");
 assert.equal(library.weightPresets("paladin-prot").length,0);
 const reloaded=setLibrary(storage);
 assert.deepEqual(reloaded.weightPresets(profile),[first,second]);
 const imported=importWeightPreset(exportWeightPreset(profile,first),p,f);
 assert.deepEqual(imported.weights,values.weights);
 const tank=PROFILES["paladin-prot"];
 assert.throws(()=>importWeightPreset(exportWeightPreset(profile,first),tank,defaults(tank)),/Switch to/);
 reloaded.saveWeightPreset(profile,{...values,weights:{str:7}},first.id);
 assert.equal(library.weightPresets(profile)[0].weights.str,7);
 library.removeWeightPreset(profile,first.id);
 assert.deepEqual(reloaded.weightPresets(profile),[second]);
});

test("wishlist progress belongs to a saved set, independent of planned gear and shared builds",()=>{
 const rows=new Map(),storage={getItem:k=>rows.get(k),setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
 const sets=setLibrary(storage),profile="paladin-ret",build={settings:{profile},picks:[],locks:[]};
 const a=sets.create(build,"Raid"),b=sets.create(build,"Dungeon");
 const item={id:280925,name:"Justice Gauntlets"},variant={...item,id:1234};
 assert.equal(sets.wishlist(a).size,0);
 sets.updateWishlist(profile,a,{add:[item,null,item]});
 const other=setLibrary(storage);
 other.updateWishlist(profile,a,{itemId:item.id,acquired:true});
 sets.put(a,{...build,name:"Renamed"});
 const merged=sets.updateWishlist(profile,a,{add:[item,variant]});
 assert.equal(merged.size,2);
 assert.equal(merged.get(item.id).acquired,true);
 assert.equal(merged.get(variant.id).acquired,false);
 assert.equal(other.wishlist(b).size,0);
 assert.deepEqual(other.get(a),{...build,name:"Renamed"});
 assert.equal(other.updateWishlist(profile,a,{itemId:item.id,acquired:false}).get(item.id).acquired,false);
 assert.equal(sets.updateWishlist(profile,a,{remove:item.id}).size,1);
 sets.remove(profile,a);
 other.updateWishlist(profile,a,{add:[item]});
 assert.equal(rows.has(sets.wishlistKey(a)),false);
});

test("wishlist handles missing storage and rejects malformed saved entries",()=>{
 const build={settings:{profile:"paladin-ret"},picks:[]};
 const lib=setLibrary(null),id=lib.create(build,"Temporary");
 lib.updateWishlist("paladin-ret",id,{add:[{id:42,name:"Ring"}]});
 assert.equal(lib.wishlist(id).size,1);
 assert.equal(lib.hasUnsaved(),true);
 const data=[null,{id:"1",name:"bad"},{id:-1,name:"bad"},{id:7,name:"Hat",acquired:"false"}];
 const restored=setLibrary({getItem:()=>JSON.stringify(data)}).wishlist("example");
 assert.deepEqual([...restored.values()],[{id:7,name:"Hat",acquired:false}]);
});

test("a specialization retains multiple independent sets and shared snapshots round-trip",()=>{
 const records=new Map();
 const storage={getItem:key=>records.get(key),setItem:(key,value)=>records.set(key,value)};
 const sets=setLibrary(storage);
 const raid={settings:{profile:"paladin-ret"},picks:[12640],locked:[0],excludedIds:[123]};
 const first=sets.create(raid,"Ráid #1 & 50%");
 const second=sets.create({...raid,picks:[]},"Dungeon");
 sets.activate("paladin-ret",second);
 const other=sets.create({settings:{profile:"warrior-fury"},picks:[]},"Warrior");
 sets.activate("warrior-fury",other);
 const reload=setLibrary(storage);
 assert.deepEqual(reload.list("paladin-ret"),[first,second]);
 assert.equal(reload.last("paladin-ret"),second);
 assert.equal(reload.profile(),"warrior-fury");
 const link=new URL(buildLink("https://example.org/planner?old=1#old",sets.get(first)));
 const shared=readSharedBuild(link.hash);
 assert.deepEqual(shared,sets.get(first));
 const copy=reload.create(shared,shared.name);
 reload.put(copy,{...shared,picks:[]});
 assert.deepEqual(reload.get(first).picks,[12640]);
 assert.equal(readSharedBuild("#%"),null);
 for(const broken of [{...raid,locks:"invalid"},{...raid,picks:[{}]}]){
  assert.equal(readSharedBuild(new URL(buildLink("https://example.org/",broken)).hash),null);
 }
});
test("deleting a set selects a neighbor and preserves the other builds across tabs and reloads",()=>{
 const rows=new Map(),storage={getItem:k=>rows.get(k),setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
 const sets=setLibrary(storage),otherTab=setLibrary(storage),profile="paladin-ret";
 const build={settings:{profile},picks:[12640],locks:[0]};
 const first=sets.create(build,"First"),middle=sets.create(build,"Middle"),last=sets.create(build,"Last");
 const other=sets.create({settings:{profile:"warrior-fury"},picks:[]},"First");
 sets.activate(profile,middle);
 otherTab.put(middle,build);
 assert.equal(sets.remove(profile,other),undefined);
 assert.equal(sets.remove(profile,middle),last);
 otherTab.put(middle,build);
 const loaded=setLibrary(storage);
 assert.equal(loaded.get(middle),undefined);
 assert.equal(otherTab.get(middle),undefined);
 assert.deepEqual(loaded.list(profile),[first,last]);
 assert.equal(loaded.last(profile),last);
 assert.equal(loaded.remove(profile,last),first);
 assert.deepEqual(loaded.get(first).picks,[12640]);
 assert.deepEqual(loaded.get(first).locks,[0]);
 assert.equal(loaded.remove(profile,first),null);
 assert.equal(loaded.last(profile),null);
 assert.deepEqual(loaded.list(profile),[]);
 assert.deepEqual(loaded.list("warrior-fury"),[other]);
 const memory=setLibrary(null),id=memory.create(build,"Temporary");
 assert.equal(memory.remove(profile,id),null);
 assert.equal(memory.get(id),undefined);
});
test("edits to a partially loaded build preserve unrelated pending IDs",()=>{
 const a={id:10},b={id:20},c={id:30},ids=[10,20,40];
 assert.deepEqual(pendingAfterEdit(ids,[a,b,null],[b,a,null]),[20,10,40]);
 assert.deepEqual(pendingAfterEdit(ids,[a,b,null],[null,b,null]),[null,20,40]);
 assert.deepEqual(pendingAfterEdit(ids,[a,b,null],[a,c,null]),[10,30,40]);
 assert.equal(pendingAfterEdit(ids,[a,b,null],[a,b,c]),null);
 assert.equal(pendingAfterEdit(null,[a],[null]),null);
});
test("failed storage writes keep a snapshot of the latest edit until storage recovers",()=>{
 const records=new Map();
 let full=false;
 const library=setLibrary({getItem:key=>records.get(key),setItem(key,value){
  if(full)throw Error("quota");
  records.set(key,value);
 }});
 const build={settings:{profile:"paladin-ret"},picks:[10]};
 const id=library.create(build,"First");
 full=true;
 library.put(id,build);
 build.picks[0]=20;
 library.put(id,build);
 build.picks[0]=30;
 assert.equal(library.hasUnsaved(),true);
 assert.deepEqual(library.get(id).picks,[20]);
 full=false;
 library.put(id,build);
 assert.equal(library.hasUnsaved(),false);
 assert.deepEqual(library.get(id).picks,[30]);
});
test("weapon skill filters match the per-weapon stats in the catalog",()=>{
 const settings={...f,requiredStat:"weaponSkill"};
 const gear={...item(12640),stats:{"skill:Sword":3}};
 for(const check of [canBrowse,eligibility]){
  assert.equal(check(gear,p,settings,future),true);
  assert.equal(check({...gear,stats:{str:3}},p,settings,future),false);
 }
 assert.equal(optimize([gear],p,settings,future).picks[0]?.id,gear.id);
});
test("Auto-fill scores hit without requiring the cap, and respects locks and exclusions",()=>{
 const settings={...f,talent:0,extraHit:0,race:"Human"};
 const helm=(id,stats)=>({...item(12640),id,stats,priorityRank:0});
 const eight=helm(990201,{hit:8}),five=helm(990202,{hit:5,ap:1000}),zero=helm(990203,{ap:5000});
 const pool=[eight,five,zero],head=p.slots.indexOf("Head");
 for(const hitMode of ["raid","world"]){
  const opts={...settings,hitMode};
  assert.equal(optimize(pool,p,opts,future).picks[head].id,zero.id);
  assert.equal(optimize(pool,p,opts,future,[],[zero.id]).picks[head].id,five.id);
  const fixed=p.slots.map((_,j)=>j===head?eight:null);
  assert.equal(optimize(pool,p,opts,future,fixed).picks[head].id,eight.id);
 }
 const lowerScore=helm(990204,{ap:50});
 assert.equal(optimize([eight,lowerScore],p,settings,future).picks[head].id,eight.id);
});
test("guide-based Rogue, Shaman, and Hunter defaults reflect the recommended priorities",()=>{
 for(const id of ["rogue-swords","rogue-daggers"]){
  const {crit,haste}=defaultStatWeights(PROFILES[id]);
  assert.equal(crit,haste);
 }
 const elemental=defaultStatWeights(PROFILES["shaman-ele"]);
 assert.ok(elemental.pen>elemental.sp);
 const enhancement=defaultStatWeights(PROFILES["shaman-enh"]);
 assert.ok(enhancement.sp>enhancement.pen&&enhancement.pen>enhancement.agi&&enhancement.pen>enhancement.ap);
 for(const id of ["hunter-bm","hunter-mm","shaman-enh"]){
  const {spirit,sta}=defaultStatWeights(PROFILES[id]);
  assert.ok(spirit>sta);
 }
});
test("Arms gives post-cap hit a small value only with two one-handed weapons",()=>{
 const rows=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 const byId=new Map(rows.map(i=>[i.id,i])),p=PROFILES["warrior-arms"],f=defaults(p);
 const dual={...f,twoHandMode:false,customWeights:{weaponSkill:0}};
 const helm={...byId.get(12640),stats:{hit:10}},other={...helm,id:990205,stats:{hit:8,ap:1}};
 const main=p.slots.indexOf("Main Hand"),off=p.slots.indexOf("Off Hand"),head=p.slots.indexOf("Head");
 const fixed=p.slots.map(()=>null);
 fixed[main]=byId.get(279908);fixed[off]=byId.get(12797);
 const result=optimize([helm,other],p,dual,future,fixed);
 assert.equal(result.picks[head].id,helm.id);
 assert.equal(result.score,score(p,dual,result.picks).score);
 assert.equal(hitValue(p,dual,10,0,0,false),hitValue(p,dual,8,0,0,false));
 assert.equal(hitValue(p,dual,10,0,0,true)-hitValue(p,dual,8,0,0,true),2);
 assert.equal(hitValue(p,dual,28,0,0,true),hitValue(p,dual,27,0,0,true));
 assert.equal(hitValue(p,{...dual,hitMode:"world"},10,0,0,true),hitValue(p,{...dual,hitMode:"world"},5,0,0,true));
 fixed[main]=byId.get(279910);fixed[off]=null;
 const twoHand=optimize([helm,other],p,f,future,fixed);
 assert.equal(twoHand.picks[head].id,other.id);
 assert.equal(twoHand.score,score(p,f,twoHand.picks).score);
});
test("AP hover uses the damage model regardless of custom ranking or stamina",()=>{
 const gear=(profile,stats)=>profile.slots.map(slot=>slot==="Head"?{...item(12640),stats}:null);
 const retSettings={...f,customWeights:{ap:200}};
 const gain=referenceDamage(p,retSettings,gear(p,{ap:100}))-referenceDamage(p,retSettings,gear(p,{}));
 assert.ok(Math.abs(gain-20.076)<0.001);
 const tank=PROFILES["paladin-prot"];
 assert.equal(referenceDamage(tank,defaults(tank),gear(tank,{sta:100})),referenceDamage(tank,defaults(tank),gear(tank,{})));
});
test("reviewed BiS gear survives source deduplication, phase filters and snapshot loading",()=>{
 const registry=[
  {key:"vendor",expansion:"Forever",name:"Vendors",type:"Vendor",phase:1},
  {key:"dungeon",expansion:"Forever",name:"Scholomance",type:"Dungeon",phase:1}
 ];
 const record={itemId:990046,name:"Guide Testcase Helm",itemExpansion:"Forever",itemUrl:"https://www.wowhead.com/forever/item=990046",tooltipHtml:'<b class="q3">Guide Testcase Helm</b><br>Item Level 60<table width="100%"><tr><td>Head</td></tr></table>',sourceKeys:["vendor","dungeon"],sourceLabels:["Vendors","Scholomance"],sourceTypes:["Vendor","Dungeon"],sourcePhases:[1]};
 assert.deepEqual(auditCacheRecords([record],registry).records[0].sourcePhases,[1,1]);
 assert.equal(normalizeAll([record],registry)[0].routes[0].label,"Scholomance");
 const snapshot=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 const rows=new Map(snapshot.map(i=>[i.id,i]));
 for(const id of new Set(Object.values(guideItems).flat())){
  assert.ok(isPublishedGear(rows.get(id)),"Missing guide item "+id);
 }
 assert.ok(rows.get(226992).approved);
 const bracers=rows.get(19587);
 assert.equal(bracers.faction,"Both");
 assert.deepEqual(new Set(bracers.routes.map(r=>r.faction)),new Set(["Alliance","Horde"]));
 assert.equal(rows.get(275737).name,"Hermit's Pauldron");
 assert.equal(rows.get(10725).quality,1);
 assert.ok(rows.get(279259).routes.every(r=>r.raidDependencies.length));
 assert.ok(isResearchCandidate(rows.get(282027)));
 assert.ok(isResearchCandidate(rows.get(22385)));
 assert.equal(rows.get(282027).routes.length,0);
});
test("offline seed is reviewed Forever data",()=>{assert.ok(SEED.length>0);assert.ok(SEED.every(i=>i.version==="Forever"&&i.approved===true&&i.routes.every(r=>r.verified&&r.evidence)));for(const id of [279260,279256,273909,273910,273911,280925,22385])assert.equal(item(id),undefined);assert.equal(eligibility({...item(12640),version:"Classic"},p,f),false);assert.equal(eligibility({...item(12640),approved:false},p,f),false)});
test("faction and class quest restrictions",()=>{assert.ok(eligibility(item(270275),p,f));assert.ok(!eligibility(item(19120),p,f));assert.ok(eligibility(item(19120),p,{...f,race:"Undead"}));const q=item(270275);assert.equal(eligibility({...q,routes:[{...q.routes[0],classNames:["Warrior"]}]},p,f),false)});
test("rank, reputation, tier and talent filters",()=>{assert.ok(!eligibility(item(272578),p,{...f,race:"Undead",rank:2}));assert.ok(eligibility(item(272578),p,{...f,race:"Undead",rank:3}));assert.ok(!eligibility(item(19325),p,f));assert.ok(eligibility(item(19325),p,{...f,rep:5}));assert.ok(!eligibility(item(226975),p,{...f,avoidT05:true}));assert.ok(eligibility(item(22339),p,{...f,avoidT05:true}));assert.ok(!eligibility(item(22339),p,{...f,avoidT05Bosses:true}));assert.equal(hitCap(p,f),5);assert.equal(hitCap(p,{...f,race:"Dwarf"}),4)});
test("Prince Skaldrenox's summon route requires Revered with Cenarion Circle",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const band=buildOwnedCatalog(await readOwnedCache()).find(i=>i.id===20682);
 const route=band.routes.find(r=>r.label.includes("Prince Skaldrenox"));
 assert.equal(route.rep,4);
 assert.equal(route.repFaction,"Cenarion Circle");
 assert.match(route.label,/Revered with Cenarion Circle/);
 const honored={...f,rep:3},revered={...f,rep:4};
 assert.ok(!eligibility(band,p,honored,future));
 assert.ok(!optimize([band],p,honored,future).picks.some(Boolean));
 assert.ok(eligibility(band,p,revered,future));
 assert.ok(optimize([band],p,revered,future).picks.some(i=>i?.id===band.id));
 assert.ok(lockedItemAllowed(band,p,honored,future));
 const old={...band,routes:[{...route,label:"Silithus · Prince Skaldrenox",rep:0,repFaction:""}]};
 assert.deepEqual(generalUseItem(old).routes,band.routes);
 const alternate={...route,type:"Vendor",label:"Separate vendor",rep:0,repFaction:""};
 assert.ok(eligibility(generalUseItem({...old,routes:[...old.routes,alternate]}),p,honored,future));
});
test("Bronze Dragonflight signets require AQ40 even with a generic reputation route",()=>{
 const base={...item(12640),id:21204,name:"Signet Ring of the Bronze Dragonflight",slot:"Finger",armor:null,stats:{agi:22,sta:11,hit:1},routes:[{...item(12640).routes[0],type:"Reputation",label:"Brood of Nozdormu",rep:4,raidDependencies:[]}]};
 assert.deepEqual(raidGatedItem(base).routes[0].raidDependencies,[AQ40]);
 assert.equal(eligibility(base,p,{...f,rep:5},future),false);
 assert.equal(eligibility(base,p,{...f,rep:5,raidsEnabled:true},future),false);
 assert.equal(eligibility({...base,name:"Unrelated Ring"},p,{...f,rep:5},future),true);
});
test("raid-only quests and crafts cannot leak",()=>{const r=Object.keys(RAIDS)[0];for(const type of ["Raid","Quest","Crafted"]){const fake={...item(12640),routes:[{...item(12640).routes[0],type,questVerified:true,raidDependencies:[r]}]};assert.equal(eligibility(fake,p,f,future),false);assert.equal(eligibility(fake,p,{...f,raidsEnabled:true,raids:[]},future),false);assert.equal(eligibility(fake,p,{...f,raidsEnabled:true},Date.parse("2026-12-01")),false);assert.equal(eligibility(fake,p,{...f,raidsEnabled:true},future),true)}});
test("optimizer uses eligible gear without unique-equipped duplicates",()=>{for(const race of Object.keys(p.races))for(const avoidT05 of [true,false]){const filter={...f,race,avoidT05};const result=optimize(SEED,p,filter);const picks=result.picks.filter(Boolean);assert.ok(picks.length>=12);assert.ok(picks.every(i=>eligibility(i,p,filter)));const groups=picks.map(i=>equipmentGroup(i,p,filter)).filter(Boolean);assert.equal(new Set(groups).size,groups.length);assert.ok(Number.isFinite(result.score));}});

test("full import discovers new IDs, not the original allowlist",()=>{
 const raw=(id,name,type,label,stats="+10 Strength",phase=1)=>({itemId:id,name,itemUrl:"https://www.wowhead.com/forever/item="+id,itemExpansion:"Forever",sourceTypes:[type],sourceLabels:[label],sourcePhases:[phase],tooltipHtml:'<b class="q3">'+name+'</b><br>Item Level 60<br><table width="100%"><tr><td>Head</td><th><span class="q1">Plate</span></th></tr></table><br>Requires Level 55<br>'+stats});
 const rows=normalizeAll([raw(999991,"New Dungeon Helm","Dungeon","Scholomance"),raw(999992,"Unknown Quest Helm","Quest","Quest Rewards"),raw(999993,"New Raid Helm","Raid","Hyjal Summit"),raw(999994,"Future Helm","Dungeon","Scholomance","+100 Strength",2)]);
 assert.equal(rows.length,4);const by=id=>rows.find(i=>i.id===id);
 assert.ok(eligibility(by(999991),p,f,future));assert.equal(by(999991).stats.str,10);
 assert.ok(!eligibility(by(999992),p,f,future));assert.ok(!eligibility(by(999993),p,f,future));
 assert.ok(eligibility(by(999993),p,{...f,raidsEnabled:true},future));assert.ok(!eligibility(by(999994),p,f,future));
});
test("hit has full value only until total melee cap, then residual until spell cap",()=>{
 assert.equal(hitCap(p,f),5);
 assert.ok(Math.abs(hitValue(p,f,5)-357)<1e-8);
 assert.ok(Math.abs(hitValue(p,f,6)-371.28)<1e-8);
 assert.ok(Math.abs(hitValue(p,f,5.5)-364.14)<1e-8);
 assert.equal(hitValue(p,f,14),hitValue(p,f,20));
 assert.ok(Math.abs(hitValue(p,{...f,talent:0},6)-428.4)<1e-8);
});
test("swap scores account for hit removed from previous slot",()=>{
 const a={stats:{hit:4}},b={stats:{hit:1}},c={stats:{hit:2}};
 const delta=score(p,f,[a,c]).score-score(p,f,[a,b]).score;
 assert.ok(Math.abs(delta-p.overcapHitWeight)<1e-8);
});
test("optimizer and scorer agree on full-set score",()=>{
 const result=optimize(SEED,p,f,future);
 assert.ok(Math.abs(result.score-score(p,f,result.picks).score)<1e-7);
});

test("recipe tooltips and obsolete Soulforge copies cannot become equipment",()=>{
 const raw=(id,name,types)=>({itemId:id,name,itemUrl:"https://www.wowhead.com/forever/item="+id,itemExpansion:"Forever",sourceTypes:types,sourceLabels:["Scholomance"],sourcePhases:[1],tooltipHtml:'<b class="q3">'+name+'</b><br>Item Level 60<br><table width="100%"><tr><td>Head</td><th><span class="q1">Plate</span></th></tr></table><br>Requires Level 55<br>+10 Strength'});
 assert.equal(normalizeAll([raw(999991,"Pattern: Helm",["Dungeon","Recipe"]),raw(22093,"Soulforge Spaulders",["Quest"]),raw(999992,"63 Green Frost Belt",["Dungeon"])]).length,0);
});
test("contextual item ranking does not inflate passive AP",()=>{
 const template=SEED.find(i=>i.slot==="Two-Hand");
 const a={...template,id:999989,name:"Preferred weapon",priorityRank:5,stats:{dps:40}},b={...template,id:999990,name:"Higher passive AP",priorityRank:0,stats:{dps:90}};
 assert.equal(optimize([a,b],p,f,future).picks.find(Boolean).id,a.id);
 assert.equal(optimize([a,b],p,{...f,weaponRawStats:true},future).picks.find(Boolean).id,b.id);
});
test("static Soulforge six-piece spell power is counted only at six pieces",()=>{
 const a=Array.from({length:6},()=>({stats:{},setKey:"soulforge"}));
 assert.equal(score(p,f,a.slice(0,5)).score,0);
 assert.ok(Math.abs(score(p,f,a).score-23*p.weights.sp)<1e-8);
});

test("T0.5 quest rewards and summon-boss loot filters work independently",()=>{
 const q=item(226975),beads=item(22150),boss=item(22339),normal=item(12936);
 for(const avoidT05 of [false,true])for(const avoidT05Bosses of [false,true]){
  const filter={...f,avoidT05,avoidT05Bosses};
  assert.equal(eligibility(q,p,filter),!avoidT05);
  assert.equal(eligibility(beads,p,filter),!avoidT05);
  assert.equal(eligibility(boss,p,filter),!avoidT05Bosses);
  assert.ok(eligibility(normal,p,filter));
  const result=optimize(SEED,p,filter,future);
  assert.ok(result.picks.filter(Boolean).every(i=>eligibility(i,p,filter,future)));
 }
});
test("T0.5 boss-only exclusion respects independent ordinary sources",()=>{
 const boss=item(22339),alternate={...boss,routes:[{...boss.routes[0],tier05Boss:true},{...boss.routes[0],label:"Ordinary dungeon boss",tier05Boss:false}]};
 assert.ok(eligibility(alternate,p,{...f,avoidT05Bosses:true}));
});
test("new catalog flags Falrin rewards and Theldren loot independently",()=>{
 const raw=(id,name,type,label,tail)=>({itemId:id,name,itemUrl:"https://www.wowhead.com/forever/item="+id,itemExpansion:"Forever",sourceTypes:[type],sourceLabels:[label],sourcePhases:[1],tooltipHtml:'<b class="q3">'+name+'</b><br>Item Level 60<br><table width="100%"><tr><td>Head</td><th><span class="q1">Plate</span></th></tr></table><br>Requires Level 55<br>+10 Strength<br>'+tail});
 const rows=normalizeAll([raw(999995,"Theldren Helm","Dungeon","Blackrock Depths","Dropped by: Theldren"),raw(999996,"Ordinary Helm","Dungeon","Blackrock Depths","Dropped by: Lord Roccor"),raw(999997,"Beads of Ogre Mojo","Quest","Quest Rewards","")]);
 const boss=rows[0],normal=rows[1],beads=rows[2];
 assert.ok(boss.tier05Required&&boss.routes.every(r=>r.tier05Boss));
 assert.ok(eligibility(boss,p,{...f,avoidT05:true}));
 assert.ok(!eligibility(boss,p,{...f,avoidT05Bosses:true}));
 assert.ok(eligibility(normal,p,{...f,avoidT05:true,avoidT05Bosses:true}));
 assert.ok(beads.tier05);
});
test("BoE world epic filter excludes only epic bind-on-equip world drops",()=>{
 const template=item(12640);
 const mk=(id,quality,bind,type,label)=>({...template,id,quality,tooltip:bind,routes:[{...template.routes[0],type,label}]});
 const world=mk(990001,4,"Binds when equipped","Drop","World drop"),rare=mk(990002,3,"Binds when equipped","Drop","World drop"),bop=mk(990003,4,"Binds when picked up","Drop","World drop"),crafted=mk(990004,4,"Binds when equipped","Crafted","Blacksmithing"),dungeon=mk(990005,4,"Binds when equipped","Dungeon","Scholomance");
 const filter={...f,avoidBoeWorldEpics:true};
 assert.ok(eligibility(world,p,f));assert.ok(!eligibility(world,p,filter));assert.ok(!canBrowse(world,p,filter));
 for(const i of [rare,bop,crafted,dungeon]){assert.ok(eligibility(i,p,filter));assert.ok(canBrowse(i,p,filter));}
 assert.ok(eligibility({...world,routes:[...world.routes,...dungeon.routes]},p,filter));
 const result=optimize([world,rare,bop,crafted,dungeon],p,filter);
 assert.ok(result.picks.filter(Boolean).every(i=>i.id!==world.id));
});
test("Auto-fill excludes every open-slot copy by ID, preserves locks and allows manual equip",()=>{
 const slot=p.slots.indexOf("Finger"),second=p.slots.lastIndexOf("Finger"),base=item(12640);
 const ring={...base,slot:"Finger",armor:null,id:994500,name:"Repeatable ring",uniqueGroup:null,tooltip:"",stats:{ap:50}};
 const other={...ring,id:994501,name:"Repeatable ring",stats:{ap:5}};
 assert.ok(eligibility(ring,p,f,future));
 assert.equal(optimize([ring,other],p,f,future).picks[slot].id,ring.id);
 const excluded=optimize([ring,other],p,f,future,[],[ring.id]);
 assert.equal(excluded.picks[slot].id,other.id);
 assert.equal(excluded.picks[second].id,other.id);
 assert.equal(planEquip(ring,p,f,excluded.picks,slot,future).picks[slot].id,ring.id);
 const locks=p.slots.map((_,j)=>j===slot?ring:null);
 const locked=optimize([ring,other],p,f,future,locks,[ring.id]);
 assert.equal(locked.picks[slot].id,ring.id);
 assert.equal(locked.picks[second].id,other.id);
 assert.ok(!optimize([ring,other],p,f,future,[],[ring.id,other.id]).picks.some(Boolean));
});

test("crafted filters distinguish quality, include recipe-sourced items and restore legacy preferences",()=>{
 const helm=item(12640),blue={...helm,quality:3},epics={...f,craftedMode:"avoidEpic"},all={...f,craftedMode:"avoidAll"};
 assert.ok(eligibility(helm,p,f,future));
 assert.ok(!eligibility(helm,p,epics,future));assert.ok(eligibility(blue,p,epics,future));
 assert.ok(!eligibility(blue,p,all,future));assert.ok(lockedItemAllowed(helm,p,all,future));
 const recipe={...helm,sourceTypes:["Dungeon","Crafted"],routes:[{...helm.routes[0],type:"Dungeon",label:"Recipe drop"}]};
 assert.ok(!eligibility(recipe,p,epics,future));
 assert.ok(!canBrowse({...recipe,approved:false,routes:[]},p,epics));
 assert.equal(savedSourceFilters({types:["Quest"]}).craftedMode,"avoidAll");
 assert.deepEqual(savedSourceFilters({types:["Quest"]}).types,["Quest","Crafted"]);
 assert.equal(savedSourceFilters(epics).craftedMode,"avoidEpic");
 assert.equal(resetGearFilters(all).craftedMode,"include");
});
test("crafted Tier items can be included independently of raid loot in browsing and Autofill",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const catalog=buildOwnedCatalog(await readOwnedCache());
 const byId=id=>catalog.find(i=>i.id===id);
 const on={...defaults(p),raidsEnabled:true,raids:["Hyjal Summit"]},off={...on,includeCraftedTierItems:false};
 const shoulder=byId(273910),legs=byId(279265),drop=byId(280929);
 for(const craft of [shoulder,legs]){
  assert.ok(eligibility(craft,p,on,future));
  assert.equal(eligibility(craft,p,off,future),craft===legs);
  assert.equal(canBrowse(craft,p,off),craft===legs);
  assert.equal(planEquip(craft,p,off,[],null,future).status,craft===legs?"equip":"unavailable");
  assert.ok(!eligibility(craft,p,{...on,craftedMode:"avoidEpic"},future));
  assert.ok(!eligibility(craft,p,{...off,craftedMode:"avoidAll"},future));
  assert.ok(!eligibility(craft,p,{...on,raids:["Onyxia's Lair"]},future));
  assert.ok(lockedItemAllowed(craft,p,off,future));
 }
 assert.ok(eligibility(item(12640),p,off,future));
 assert.ok(eligibility(drop,p,off,future));
 assert.ok(eligibility({...drop,routes:[...shoulder.routes,...drop.routes]},p,off,future));
 assert.deepEqual(optimize([shoulder,legs],p,off,future).picks.filter(Boolean).map(i=>i.id),[legs.id]);
 const standalone={...on,raidsEnabled:false,raids:[],includeCraftedTierItems:true};
 assert.equal(eligibility(shoulder,p,{...standalone,...savedSourceFilters({includeRaidCrafts:true})},future),false);
 assert.equal(savedSourceFilters({includeRaidCrafts:false}).includeCraftedTierItems,false);
 assert.equal(savedSourceFilters(standalone).includeCraftedTierItems,true);
 assert.ok(eligibility(shoulder,p,standalone,future));
 assert.ok(!eligibility(shoulder,p,{...standalone,includeCraftedTierItems:false},future));
 assert.ok(!eligibility(shoulder,p,{...standalone,craftedMode:"avoidAll"},future));
 assert.ok(!eligibility(shoulder,p,{...standalone,craftedMode:"avoidEpic"},future));
 assert.ok(!eligibility(shoulder,p,standalone,Date.parse("2026-12-01")));
 assert.ok(!eligibility(legs,p,standalone,future));
 assert.ok(!eligibility(drop,p,standalone,future));
 assert.deepEqual(optimize([shoulder,legs,drop],p,standalone,future).picks.filter(Boolean).map(i=>i.id),[shoulder.id]);
 const raidCrafts=catalog.filter(i=>i.routes.some(r=>r.type==="Crafted"&&r.raidDependencies.length));
 assert.ok(raidCrafts.some(i=>!i.tierOne));
 for(const profile of Object.values(PROFILES)){
  const enabled={...defaults(profile),raidsEnabled:true};
  const disabled={...enabled,includeCraftedTierItems:false};
  for(const craft of raidCrafts.filter(i=>eligibility(i,profile,enabled,future))){
   assert.equal(eligibility(craft,profile,disabled,future),!craft.tierOne,craft.name);
   assert.equal(canBrowse(craft,profile,disabled),!craft.tierOne,craft.name);
  }
 }
 assert.equal(savedSourceFilters({}).includeCraftedTierItems,null);
 assert.equal(savedSourceFilters(off).includeCraftedTierItems,false);
 assert.equal(resetGearFilters(off).includeCraftedTierItems,null);
});
test("rare dungeon epic cutoff applies only to documented dungeon drops",()=>{
 const w=PROFILES["warrior-fury"],filter={...defaults(w),avoidRareDungeonEpics:true};
 const iron=FURY_SEED.find(i=>i.id===11684);
 assert.ok(!eligibility(iron,w,filter,future));assert.ok(lockedItemAllowed(iron,w,filter,future));
 const rate=value=>({...iron,tooltip:iron.tooltip.replace(/Drop Chance:.*/,value)});
 assert.ok(!eligibility(rate("Drop Chance: 5%"),w,filter,future));
 assert.ok(eligibility(rate("Drop Chance: 5.01%"),w,filter,future));
 assert.ok(eligibility(rate(""),w,filter,future));
 assert.ok(eligibility({...iron,quality:3},w,filter,future));
 const other={...iron.routes[0],type:"Vendor",label:"Alternate vendor"};
 assert.ok(eligibility({...iron,routes:[...iron.routes,other]},w,filter,future));
 assert.ok(!canBrowse({...iron,routes:[],sourceTypes:["Dungeon"],sourceLabels:["Blackrock Depths"]},w,filter));
 assert.ok(!optimize([iron],w,filter,future).picks.some(Boolean));
 assert.equal(resetGearFilters(filter).avoidRareDungeonEpics,false);
});

test("Savage Gladiator Chain counts as a rare dungeon epic",()=>{
 const snapshot=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 const chain=snapshot.find(i=>i.id===11726);
 const warrior=PROFILES["warrior-fury"],settings=defaults(warrior);
 const avoid={...settings,avoidRareDungeonEpics:true};
 assert.ok(eligibility(chain,warrior,settings,future));
 assert.equal(eligibility(chain,warrior,avoid,future),false);
 assert.ok(!optimize([chain],warrior,avoid,future).picks.some(Boolean));
 assert.ok(lockedItemAllowed(chain,warrior,avoid,future));
});

test("world epic metadata is derived from source and binding, not quality alone",()=>{
 const raw=(id,name,quality,bind,type,label)=>({itemId:id,name,itemUrl:"https://www.wowhead.com/forever/item="+id,itemExpansion:"Forever",sourceTypes:[type],sourceLabels:[label],sourcePhases:[1],tooltipHtml:'<b class="q'+quality+'">'+name+'</b><br>Item Level 60<br>'+bind+'<br><table width="100%"><tr><td>Head</td><th><span class="q1">Plate</span></th></tr></table><br>Requires Level 55<br>+10 Strength'});
 const rows=normalizeAll([raw(990010,"Epic world helm",4,"Binds when equipped","Drop","World drops"),raw(990011,"Blue world helm",3,"Binds when equipped","Drop","World drops"),raw(990012,"Epic dungeon helm",4,"Binds when equipped","Dungeon","Scholomance")]);
 assert.equal(rows[0].routes[0].boeWorldEpic,true);assert.equal(rows[1].routes[0].boeWorldEpic,false);assert.equal(rows[2].routes[0].boeWorldEpic,false);
});

test("Darkmoon Cards have a separate exception to the world epic filter",()=>{
 const snapshot=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 const w=PROFILES["warrior-fury"],normal=defaults(w);
 const excluded={...normal,avoidBoeWorldEpics:true},allowed={...excluded,allowDarkmoonCards:true};
 const cards=[19287,19288,19289,19290].map(id=>snapshot.find(item=>item.id===id));
 const worldEpic=snapshot.find(item=>item.id===14551);
 for(const card of cards){
  assert.ok(card.approved&&card.routes.every(route=>route.type==="Quest"&&route.boeWorldEpic));
  for(const [settings,visible] of [[normal,true],[excluded,false],[allowed,true]]){
   assert.equal(canBrowse(card,w,settings),visible,card.name);
   assert.equal(canPlanItem(card,w,settings,future),visible,card.name);
   assert.equal(optimize([card],w,settings,future).picks.some(item=>item?.id===card.id),visible,card.name);
  }
  const legacy={...card,routes:card.routes.map(route=>({...route,boeWorldEpic:false}))};
  assert.ok(!canPlanItem(legacy,w,excluded,future));
  assert.ok(canPlanItem(legacy,w,allowed,future));
  assert.ok(!canPlanItem(card,w,{...allowed,types:allowed.types.filter(type=>type!=="Quest")},future));
  assert.ok(lockedItemAllowed(card,w,excluded,future));
 }
 assert.ok(canPlanItem(worldEpic,w,normal,future));
 assert.ok(!canBrowse(worldEpic,w,allowed));
 assert.ok(!optimize([worldEpic],w,allowed,future).picks.some(Boolean));
 assert.equal(savedSourceFilters({}).allowDarkmoonCards,false);
 assert.equal(savedSourceFilters(allowed).allowDarkmoonCards,true);
 assert.equal(resetGearFilters(allowed).allowDarkmoonCards,false);
});

test("raw-stat overrides default off and independently affect Auto-fill",()=>{
 assert.equal(f.weaponRawStats,false);assert.equal(f.trinketRawStats,false);
 const w=SEED.find(i=>i.slot==="Two-Hand"),tr=SEED.find(i=>i.slot==="Trinket"),rel=SEED.find(i=>i.slot==="Relic");
 const mk=(template,id,rank,stats)=>({...template,id,name:"Test "+id,uniqueGroup:String(id),priorityRank:rank,stats});
 const wg=mk(w,991001,5,{dps:40}),wr=mk(w,991002,0,{dps:70});
 const tg1=mk(tr,991003,5,{ap:1}),tg2=mk(tr,991004,4,{ap:2}),tr1=mk(tr,991005,0,{ap:100}),tr2=mk(tr,991006,0,{ap:90});
 const rg=mk(rel,991007,5,{ap:1}),rr=mk(rel,991008,0,{ap:100});
 const pool=[wg,wr,tg1,tg2,tr1,tr2,rg,rr];
 for(const weaponRawStats of [false,true])for(const trinketRawStats of [false,true]){
  const settings={...f,weaponRawStats,trinketRawStats},result=optimize(pool,p,settings,future),picked=result.picks.filter(Boolean).map(i=>i.id);
  assert.ok(picked.includes(weaponRawStats?wr.id:wg.id));
  assert.ok(picked.includes(trinketRawStats?tr1.id:tg1.id));assert.ok(picked.includes(trinketRawStats?tr2.id:tg2.id));
  assert.ok(picked.includes(rg.id));assert.ok(!picked.includes(rr.id));
  assert.ok(Math.abs(result.score-score(p,settings,result.picks).score)<1e-7);
 }
});
test("raw-stat overrides remove contextual and speed tie-breaks in gear selector",()=>{
 const w=SEED.find(i=>i.slot==="Two-Hand"),tr=SEED.find(i=>i.slot==="Trinket"),rel=SEED.find(i=>i.slot==="Relic");
 const pair=template=>[{i:{...template,id:991101,name:"Preferred pick",priorityRank:5,speed:4},value:10},{i:{...template,id:991102,name:"Raw pick",priorityRank:0,speed:2},value:30}];
 for(const [template,key,other] of [[w,"weaponRawStats","trinketRawStats"],[tr,"trinketRawStats","weaponRawStats"]]){
  const [guide,raw]=pair(template),slot=template.slot;
  assert.ok(compareCandidates(guide,raw,p,f,true,slot)<0);
  assert.ok(compareCandidates(guide,raw,p,{...f,[other]:true},true,slot)<0);
  const settings={...f,[key]:true};
  assert.equal(rawStatsOnly(guide.i,settings),true);assert.equal(rankingPreference(guide.i,p,true,settings),0);
  assert.ok(compareCandidates(guide,raw,p,settings,true,slot)>0);
  const tied={...raw,value:10,i:{...raw.i,name:"A raw pick"}};
  assert.ok(compareCandidates(guide,tied,p,settings,true,slot)>0);
 }
 assert.equal(rankingPreference({...rel,priorityRank:5},p,true,{...f,weaponRawStats:true,trinketRawStats:true}),5);
});
test("raw-stat optimizer uses neutral tie-breaks for equal-stat weapons",()=>{
 const w=SEED.find(i=>i.slot==="Two-Hand");
 const a={...w,id:991201,name:"First raw weapon",priorityRank:0,stats:{dps:50}},b={...w,id:991202,name:"Preferred weapon",priorityRank:5,stats:{dps:50}};
 assert.equal(optimize([a,b],p,{...f,weaponRawStats:true},future).picks.find(Boolean).id,a.id);
 assert.equal(optimize([a,b],p,f,future).picks.find(Boolean).id,b.id);
 assert.equal(rankingPreferenceEnabled([a,b],p,{...f,weaponRawStats:true,trinketRawStats:true},future),true);
});

test("manual equip and Auto-fill allow repeatable non-unique rings",()=>{
 const template=SEED.find(i=>i.slot==="Finger"&&i.routes.some(r=>r.type==="Dungeon"));
 const ring={...template,id:994001,name:"Repeatable Ring",tooltip:"Repeatable Ring\nBinds when picked up",uniqueGroup:null,stats:{str:20},routes:template.routes.map(r=>({...r,type:"Dungeon"}))};
 const first=p.slots.indexOf("Finger"),second=p.slots.lastIndexOf("Finger"),empty=p.slots.map(()=>null);
 const plan=planEquip(ring,p,f,empty,first,future);assert.equal(plan.index,first);assert.equal(plan.status,"equip");
 const duplicate=planEquip(ring,p,f,plan.picks,second,future);assert.equal(duplicate.status,"duplicate");assert.equal(duplicate.picks[first].id,ring.id);assert.equal(duplicate.picks[second].id,ring.id);
 const all=optimize([ring],p,f,future).picks;assert.equal(all[first].id,ring.id);assert.equal(all[second].id,ring.id);
 assert.equal(normalizeEquipped(all,p,f,future).filter(Boolean).length,2);
});
test("unique and quest-only rings are limited to one; explicit slots can move or swap",()=>{
 const template=SEED.find(i=>i.slot==="Finger"&&i.routes.some(r=>r.type==="Dungeon"));
 const one={...template,id:994002,name:"Unique Ring",uniqueGroup:"test group",stats:{str:15}};
 const two={...template,id:994003,name:"Other Ring",tooltip:"Other Ring\nBinds when picked up",uniqueGroup:null,stats:{str:10}};
 const competing={...one,id:994004,name:"Competing Ring"};
 const first=p.slots.indexOf("Finger"),second=p.slots.lastIndexOf("Finger"),set=p.slots.map(()=>null);
 set[first]=one;set[second]=two;
 assert.equal(planEquip(one,p,f,set,null,future).status,"equipped");
 const moved=planEquip(one,p,f,set,second,future);assert.equal(moved.status,"move");assert.equal(moved.picks[first].id,two.id);assert.equal(moved.picks[second].id,one.id);
 const replaced=planEquip(competing,p,f,set,second,future);assert.equal(replaced.status,"replace");assert.equal(replaced.picks[first].id,two.id);assert.equal(replaced.picks[second].id,competing.id);
 const all=optimize([one,competing,two],p,f,future).picks.filter(Boolean);assert.ok(all.filter(i=>i.uniqueGroup==="test group").length<=1);
 const quest={...two,id:994005,name:"One-time quest ring",routes:[{...two.routes[0],type:"Quest",questVerified:true}]};
 assert.equal(optimize([quest],p,f,future).picks.filter(Boolean).length,1);
});
test("blocked equipment reports source or cross-slot unique restriction",()=>{
 const ring=SEED.find(i=>i.slot==="Finger"),trinket=SEED.find(i=>i.slot==="Trinket"),set=p.slots.map(()=>null);
 const group="shared group";set[p.slots.indexOf("Finger")]={...ring,uniqueGroup:group};
 const blocked=planEquip({...trinket,uniqueGroup:group},p,f,set,null,future);
 assert.equal(blocked.status,"blocked");assert.ok(blocked.reason.includes("Unique-equipped conflict"));
 assert.equal(planEquip({...trinket,approved:false},p,f,set,null,future).status,"unavailable");
});

test("numeric test gear and explicit non-player items never reach either list",()=>{
 const make=(id,name,extra={})=>({itemId:id,name,itemUrl:"https://www.wowhead.com/forever/item="+id,itemExpansion:"Forever",sourceTypes:["Dungeon"],sourceLabels:["Scholomance"],sourcePhases:[1],tooltipHtml:'<b class="q4">'+name+'</b><br>Item Level 90<br><table width="100%"><tr><td>Head</td><th><span class="q1">Plate</span></th></tr></table><br>Requires Level 60<br>+50 Strength',...extra});
 const rows=[make(20324,"90 Epic Frost Belt"),make(20149,"90 Epic Warrior Axe"),make(20267,"90 Epic Rogue Belt"),make(990020,"70 Rare Test Ring"),make(990021,"GM's Hood"),make(990022,"Ordinary Name",{availableToPlayers:false}),make(990023,"Placeholder Helm"),make(990024,"Real High-Level Helm")];
 const normalized=normalizeAll(rows);
 assert.equal(normalized.length,1);assert.equal(normalized[0].id,990024);assert.ok(eligibility(normalized[0],p,f,future));
});
test("Wowhead item identity must match the Forever version, item id and tooltip title",()=>{
 const raw={itemId:990030,name:"Real Helm",itemUrl:"https://www.wowhead.com/forever/item=990030/real-helm",itemExpansion:"Forever",tooltipHtml:'<b class="q3">Real Helm</b>'};
 assert.equal(playerRecordReason(raw),null);
 for(const x of [{...raw,itemUrl:"https://www.wowhead.com/classic/item=990030"},{...raw,itemUrl:"https://www.wowhead.com/forever/item=990031"},{...raw,itemUrl:"https://example.com/forever/item=990030"},{...raw,itemUrl:""},{...raw,tooltipHtml:'<b class="q3">Other Helm</b>'}])assert.ok(playerRecordReason(x));
});
test("source references are matched to the Forever source registry and unknown-only records stay hidden",()=>{
 const registry=[{key:"forever::dungeon::scholomance",expansion:"Forever",name:"Scholomance",type:"Dungeon",phase:1},{key:"forever::other::unknown source",expansion:"Forever",name:"Unknown source",type:"Other",phase:1},{key:"forever::crafted::blacksmithing",expansion:"Forever",name:"Blacksmithing",type:"Crafted",phase:1},{key:"forever::raid::hyjal summit",expansion:"Forever",name:"Hyjal Summit",type:"Raid",phase:2}];
 const make=(id,name,key,type,label,phase=1)=>({itemId:id,name,itemUrl:"https://www.wowhead.com/forever/item="+id,itemExpansion:"Forever",sourceKeys:[key],sourceTypes:[type],sourceLabels:[label],sourcePhases:[phase],tooltipHtml:'<b class="q4">'+name+'</b><br>Item Level 65<br><table width="100%"><tr><td>Head</td><th><span class="q1">Plate</span></th></tr></table><br>Requires Level 60<br>+20 Strength'});
 const rows=[make(990041,"Dungeon Helm",registry[0].key,"Dungeon","Scholomance"),make(990042,"Unknown Helm",registry[1].key,"Other","Unknown source"),make(990043,"Recipe Lead Helm",registry[2].key,"Crafted","Blacksmithing"),make(990044,"Wrong Source Helm",registry[1].key,"Dungeon","Scholomance"),make(990045,"Raid Helm",registry[3].key,"Raid","Hyjal Summit",2)];
 const audit={};const parsed=normalizeAll(rows,registry,audit),by=id=>parsed.find(i=>i.id===id);
 assert.equal(audit.unmatchedSourceRefs,1);assert.ok(isPublishedGear(by(990041)));assert.ok(!isPublishedGear(by(990042)));assert.ok(isResearchCandidate(by(990043)));assert.ok(!isPublishedGear(by(990044)));
 assert.ok(!eligibility(by(990045),p,f,future));assert.ok(eligibility(by(990045),p,{...f,raidsEnabled:true},future));assert.ok(!eligibility(by(990045),p,{...f,raidsEnabled:true},Date.parse("2026-12-01")));
});
test("generic acquisition categories cannot masquerade as confirmed named research leads",()=>{
 const make=(id,type,label)=>({itemId:id,name:"Generic Helm "+id,itemUrl:"https://www.wowhead.com/forever/item="+id,itemExpansion:"Forever",sourceTypes:[type],sourceLabels:[label],sourcePhases:[1],tooltipHtml:'<b class="q4">Generic Helm '+id+'</b><br>Item Level 65<br><table width="100%"><tr><td>Head</td><th><span class="q1">Plate</span></th></tr></table><br>Requires Level 60<br>+20 Strength'});
 const rows=normalizeAll([make(990051,"Other","Unknown source"),make(990052,"Quest","Quest Rewards"),make(990053,"Drop","Drops"),make(990054,"Vendor","Vendors"),make(990055,"PvP","PvP"),make(990056,"Crafted","Blacksmithing")]);
 assert.equal(rows.filter(isPublishedGear).length,1);assert.equal(rows.filter(isResearchCandidate)[0].id,990056);
});

test("clicking a gear slot selects it; clicking again restores all slots",()=>{
 const head=p.slots.indexOf("Head");
 let state=toggleSlotSelection(p,null,head);
 assert.equal(state.slot,"Head");assert.equal(state.activeIndex,head);
 assert.ok(SEED.filter(i=>!state.slot||i.slot===state.slot).every(i=>i.slot==="Head"));
 state=toggleSlotSelection(p,state.activeIndex,head);
 assert.equal(state.slot,"");assert.equal(state.activeIndex,null);
 assert.equal(SEED.filter(i=>!state.slot||i.slot===state.slot).length,SEED.length);
});
test("switching gear slots selects the new exact ring or trinket position",()=>{
 for(const slot of ["Finger","Trinket"]){
  const first=p.slots.indexOf(slot),second=p.slots.lastIndexOf(slot);
  let state=toggleSlotSelection(p,null,first);
  assert.equal(state.slot,slot);assert.equal(state.activeIndex,first);
  state=toggleSlotSelection(p,state.activeIndex,second);
  assert.equal(state.slot,slot);assert.equal(state.activeIndex,second);
  state=toggleSlotSelection(p,state.activeIndex,second);
  assert.equal(state.slot,"");assert.equal(state.activeIndex,null);
 }
});

test("Druid roles use eligible weapons and idols, matching stat models and WoWSims exports",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const rows=buildOwnedCatalog(await readOwnedCache());
 const selected=selectCharacter(f,"class","Druid");
 assert.deepEqual(selected,{profile:"druid-balance",race:"Night Elf"});
 assert.deepEqual(characterChoices(selected).spec.choices.map(c=>c.label),["Balance","Feral Cat","Feral Bear","Restoration"]);
 const profiles=["druid-balance","druid-feral-cat","druid-feral-bear","druid-resto"];
 for(const id of profiles){
  const p=PROFILES[id],settings=defaults(p);
  assert.deepEqual(Object.keys(p.races),["Night Elf","High Order Skyborne","Tauren","Windshaper Skyborne"]);
  assert.equal(gearSlot({slot:"Two-Hand",weapon:"Polearm"},p),"Main Hand");
  assert.equal(gearSlot({slot:"Two-Hand",weapon:"Sword"},p),null);
  assert.equal(gearSlot({slot:"Off Hand",weapon:"Held In Off-hand"},p),"Off Hand");
  assert.equal(gearSlot({slot:"Off Hand",weapon:"Shield"},p),null);
  const pool=rows.filter(i=>i.classes.includes("Druid")&&gearSlot(i,p));
  const result=optimize(pool,p,settings,future);
  const weapon=result.picks[p.slots.indexOf("Main Hand")],off=result.picks[p.slots.indexOf("Off Hand")];
  const idol=result.picks[p.slots.indexOf("Relic")],rated=score(p,settings,result.picks);
  assert.ok(weapon,id);
  assert.ok(!off||weapon.slot!=="Two-Hand",id);
  assert.ok(p.idolOrder.includes(idol?.id),id);
  assert.ok(Math.abs(rated.score-result.score)<1e-6,id);
  assert.equal(JSON.parse(wowSimsExport(p,result.picks)).player.equipment.items[16].id,idol.id);
 }
 const [balance,cat,bear,resto]=profiles.map(id=>PROFILES[id]);
 const bs=defaults(balance),cs=defaults(cat),ts=defaults(bear),rs=defaults(resto);
 assert.equal(hitCap(balance,bs),13);
 assert.equal(hitCap(cat,cs),6);
 assert.equal(hitCap(bear,ts),8);
 assert.equal(hitCap(resto,rs),0);
 assert.ok(score(balance,bs,[{stats:{arcanePower:20}}]).score>score(balance,bs,[{stats:{naturePower:20}}]).score);
 assert.ok(score(cat,cs,cat.slots.map(slot=>slot==="Main Hand"?{slot:"Two-Hand",stats:{dps:40}}:null)).score>0);
 const skill=parseStats("Equip: Increased Feral Combat +1.");
 assert.equal(skill.feralSkill,1);
 assert.ok(score(cat,cs,[{stats:skill}]).score>0);
 assert.equal(score(balance,bs,[{stats:skill}]).score,0);
 assert.equal(avoidanceBreakdown(bear,ts,{def:25},true).parry,0);
 assert.equal(avoidanceBreakdown(bear,ts,{def:25},true).block,0);
 assert.equal(avoidanceBreakdown(bear,ts,{}).dodge-avoidanceBreakdown(bear,{...ts,talent:0},{}).dodge,10);
 assert.ok(bearArmor(bear,ts,{def:20})>bearArmor(bear,ts,{}));
 assert.ok(tankEffectiveHealth(bear,ts,{def:20})>tankEffectiveHealth(bear,ts,{}));
 assert.equal(score(resto,rs,[{stats:{healing:20,sp:10}}]).healing,20);
 assert.equal(tierOneAbilityWeights(resto,{},rs).tier2112p5.ep,0);
});

test("healer cards include level 60 base stats, racial bonuses, and equipped Intellect and crit",()=>{
 const cases=[
  ["paladin-holy","Human",5.669,82.5],
  ["shaman-resto","Dwarf",3.7534,93.125],
  ["druid-resto","Night Elf",3.47,100],
  ["druid-resto","Windshaper Skyborne",3.4533,101.875],
  ["priest-disc","Human",3.816,116.875],
  ["priest-holy","Gnome",2.8664,109.375]
 ];
 for(const [id,race,crit,spiritRegen] of cases){
  const metrics=healerMetrics(PROFILES[id],{race},{});
  assert.ok(Math.abs(metrics.crit-crit)<1e-9,id+" "+race);
  assert.equal(metrics.spiritRegen,spiritRegen);
  assert.equal(metrics.mp5,0);
 }
 const priest=PROFILES["priest-disc"],settings=defaults(priest);
 const item={stats:{int:25,spirit:20,crit:1.25,spellCrit:.75,mp5:8,healing:28,sp:9}};
 const equipped=score(priest,settings,[item]);
 const metrics=healerMetrics(priest,settings,equipped.stats);
 assert.equal(equipped.healing,28);
 assert.ok(Math.abs(metrics.crit-6.236)<1e-9);
 assert.equal(metrics.spiritRegen,130.625);
 assert.equal(metrics.mp5,8);
});

test("Priest specs optimize cloth, trained weapons and wands with different healing and Shadow models",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const catalog=buildOwnedCatalog(await readOwnedCache());
 const selected=selectCharacter(f,"class","Priest");
 assert.deepEqual(selected,{profile:"priest-disc",race:"Human"});
 assert.deepEqual(characterChoices(selected).spec.choices.map(c=>c.label),["Discipline","Holy","Shadow"]);
 for(const [id,set,ep] of [["priest-disc",2104,14.62],["priest-holy",2104,24.77],["priest-shadow",2105,8.74]]){
  const p=PROFILES[id],settings={...defaults(p),raidsEnabled:true};
  assert.deepEqual(Object.keys(p.races),["Human","Dwarf","Night Elf","Gnome","Undead","Troll"]);
  assert.equal(gearSlot({slot:"Ranged",weapon:"Wand"},p),"Ranged");
  assert.equal(gearSlot({slot:"Ranged",weapon:"Bow"},p),null);
  assert.equal(gearSlot({slot:"Main Hand",weapon:"Mace"},p),"Main Hand");
  assert.equal(gearSlot({slot:"Main Hand",weapon:"Sword"},p),null);
  assert.equal(gearSlot({slot:"Two-Hand",weapon:"Staff"},p),"Main Hand");
  assert.equal(gearSlot({slot:"Off Hand",weapon:"Shield"},p),null);
  const pool=catalog.filter(i=>i.classes.includes("Priest")&&gearSlot(i,p));
  const {picks,score:optimized}=optimize(pool,p,settings,future);
  assert.ok(picks.filter(Boolean).length>=15,id);
  assert.ok(picks.every(i=>!i?.armor||i.armor==="Cloth"));
  const wand=picks[p.slots.indexOf("Ranged")];
  assert.equal(wand?.weapon,"Wand");
  assert.equal(JSON.parse(wowSimsExport(p,picks)).player.equipment.items[16].id,wand.id);
  assert.ok(Math.abs(score(p,settings,picks).score-optimized)<1e-6);
  assert.equal(tierOneAbilityWeights(p)["tier"+set+"p5"].ep,ep);
  assert.equal(hitCap(p,settings),p.role==="healer"?0:12);
  if(p.role==="healer"){
   assert.ok(score(p,settings,[{stats:{healing:25,sp:8}}]).score>score(p,settings,[{stats:{sp:10}}]).score);
   assert.equal(tierOneAbilityWeights(p,{healing:2})["tier"+set+"p5"].ep,ep*2);
  }else{
   assert.equal(hitCap(p,{...settings,race:"Dwarf"}),11);
   assert.equal(hitValue(p,settings,12),hitValue(p,settings,17));
   const wrath={stats:{},tooltip:"Equip: Increases damage done by Shadow spells and effects by up to 20."};
   assert.equal(score(p,settings,[wrath]).score,20);
   assert.ok(referenceDamage(p,settings,[wrath])>0);
   assert.equal(importWeightPreset('( Pawn: v1: "Shadow": ShadowDamage=1.2 )',p,settings).weights.shadowPower,1.2);
  }
 }
});

test("Warlock supports three rotations, Suppression, and offensive cloth and caster weapons",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const catalog=buildOwnedCatalog(await readOwnedCache());
 const selected=selectCharacter(f,"class","Warlock");
 assert.deepEqual(selected,{profile:"warlock-aff",race:"Human"});
 assert.deepEqual(characterChoices(selected).spec.choices.map(c=>c.label),["Affliction","Demonology","Destruction"]);
 for(const [id,cap] of [["warlock-aff",12],["warlock-demo",16],["warlock-destro",12]]){
  const p=PROFILES[id],settings={...defaults(p),raidsEnabled:true};
  assert.deepEqual(Object.keys(p.races),["Human","Gnome","Orc","Undead","Troll"]);
  assert.equal(hitCap(p,settings),cap);
  assert.equal(hitCap(p,{...settings,talent:0}),17);
  assert.equal(gearSlot({slot:"Ranged",weapon:"Wand"},p),"Ranged");
  assert.equal(gearSlot({slot:"Main Hand",weapon:"Sword"},p),"Main Hand");
  assert.equal(gearSlot({slot:"Main Hand",weapon:"Mace"},p),null);
  assert.equal(gearSlot({slot:"Two-Hand",weapon:"Staff"},p),"Main Hand");
  const pool=catalog.filter(i=>i.classes.includes("Warlock")&&gearSlot(i,p));
  const result=optimize(pool,p,settings,future);
  assert.ok(result.picks.filter(Boolean).length>=15,id);
  assert.ok(result.picks.every(i=>!i?.armor||i.armor==="Cloth"));
  const wand=result.picks[p.slots.indexOf("Ranged")];
  assert.equal(wand?.weapon,"Wand");
  assert.equal(JSON.parse(wowSimsExport(p,result.picks)).player.equipment.items[16].id,wand.id);
  assert.ok(Math.abs(score(p,settings,result.picks).score-result.score)<1e-6);
  assert.ok(Number.isFinite(referenceDamage(p,settings,result.picks)));
  assert.ok(tierOneAbilityWeights(p).tier2100p5.ep>0);
  const fire=score(p,settings,[{stats:{firePower:20}}]).score;
  const shadow=score(p,settings,[{stats:{shadowPower:20}}]).score;
  assert.ok(id==="warlock-aff"?shadow>fire:fire>shadow);
 }
});

test("Mage uses Precision, trained weapons, school power and spec-specific Manaflare scoring",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const catalog=buildOwnedCatalog(await readOwnedCache());
 const selected=selectCharacter(f,"class","Mage");
 assert.deepEqual(selected,{profile:"mage-arcane",race:"Human"});
 assert.deepEqual(characterChoices(selected).spec.choices.map(c=>c.label),["Arcane","Fire","Frost"]);
 for(const [id,school,ep] of [["mage-arcane","arcanePower",30.25],["mage-fire","firePower",12.25],["mage-frost","frostPower",51.99]]){
  const p=PROFILES[id],settings={...defaults(p),raidsEnabled:true};
  assert.deepEqual(Object.keys(p.races),["Human","Gnome","High Order Skyborne","Orc","Undead","Troll"]);
  assert.equal(hitCap(p,settings),11);
  assert.equal(hitCap(p,{...settings,talent:1}),15);
  assert.equal(hitValue(p,settings,11),hitValue(p,settings,17));
  assert.equal(gearSlot({slot:"Ranged",weapon:"Wand"},p),"Ranged");
  assert.equal(gearSlot({slot:"Main Hand",weapon:"Sword"},p),"Main Hand");
  assert.equal(gearSlot({slot:"Main Hand",weapon:"Mace"},p),null);
  assert.equal(gearSlot({slot:"Two-Hand",weapon:"Staff"},p),"Main Hand");
  const {picks,score:optimized}=optimize(catalog,p,settings,future);
  assert.ok(picks.filter(Boolean).length>=15,id);
  assert.ok(picks.every(i=>!i?.armor||i.armor==="Cloth"));
  const wand=picks[p.slots.indexOf("Ranged")];
  assert.equal(wand?.weapon,"Wand");
  assert.equal(JSON.parse(wowSimsExport(p,picks)).player.equipment.items[16].id,wand.id);
  assert.ok(Math.abs(score(p,settings,picks).score-optimized)<1e-6);
  assert.ok(Number.isFinite(referenceDamage(p,settings,picks)));
  assert.equal(tierOneAbilityWeights(p).tier2098p5.ep,ep);
  assert.ok(score(p,settings,[{stats:{[school]:20}}]).score>=17);
 }
 const staff=generalUseItem(catalog.find(i=>i.id===944));
 assert.equal(staff.stats.firePower,100);
 assert.equal(staff.stats.frostPower,100);
 const frost=PROFILES["mage-frost"];
 assert.equal(importWeightPreset('( Pawn: v1: "Frost": FrostDamage=1.2 )',frost,defaults(frost)).weights.frostPower,1.2);
});

test("character bar lists supported choices with classic icon identifiers",()=>{
 const groups=characterChoices(f);
 assert.deepEqual(groups.class.choices.map(c=>c.value),["Paladin","Warrior","Rogue","Shaman","Hunter","Druid","Priest","Warlock","Mage"]);
 assert.equal(groups.class.choices[0].icon,"classicon_paladin");
 assert.equal(groups.spec.choices[0].icon,"spell_holy_auraoflight");
 assert.equal(groups.race.choices.length,3);
 assert.equal(groups.faction.choices.length,2);
 assert.equal(groups.faction.selected,"Alliance");
 assert.equal(groups.faction.choices.find(x=>x.value==="Alliance").icon,"inv_bannerpvp_02");
 assert.equal(groups.faction.choices.find(x=>x.value==="Horde").icon,"inv_bannerpvp_01");
 for(const group of Object.values(groups))for(const choice of group.choices)assert.ok(choice.icon&&choice.icon!=="inv_misc_questionmark");
});
test("faction and race remain synchronized without invalid combinations",()=>{
 const h=selectCharacter(f,"faction","Horde");
 assert.equal(h.race,"Undead");
 assert.equal(characterChoices({...f,...h}).faction.selected,"Horde");
 const d=selectCharacter({...f,...h},"race","Dwarf");
 assert.equal(d.race,"Dwarf");
 assert.equal(characterChoices({...f,...d}).faction.selected,"Alliance");
 assert.equal(selectCharacter({...f,race:"Dwarf"},"faction","Alliance").race,"Dwarf");
 assert.equal(selectCharacter(f,"race","Orc"),null);
 assert.equal(selectCharacter(f,"faction","Neutral"),null);
 assert.equal(selectCharacter(f,"class","Death Knight"),null);
});
test("character choices extend from new implemented profiles",()=>{
 const extra={...p,className:"Rogue",name:"Combat",classIcon:"classicon_rogue",specIcon:"ability_backstab",races:{Orc:{faction:"Horde",hit:0,icon:"achievement_character_orc_male"}}};
 const profiles={...Object.fromEntries(Object.entries(PROFILES).filter(([,v])=>v.className!=="Rogue")),"rogue-combat":extra};
 assert.equal(characterChoices(f,profiles).class.choices.length,characterChoices(f).class.choices.length);
 const next=selectCharacter(f,"class","Rogue",profiles);
 assert.equal(next.profile,"rogue-combat");assert.equal(next.race,"Orc");
 assert.equal(characterChoices({...f,...next},profiles).spec.choices[0].label,"Combat");
});
test("class switching uses the latest spec per class after reload",()=>{
 const rows=new Map(),storage={getItem:key=>rows.get(key),setItem:(key,value)=>rows.set(key,value)};
 const library=setLibrary(storage);
 for(const spec of ["paladin-holy","mage-fire","paladin-shock","mage-frost"]){
  const profile=PROFILES[spec];
  const id=library.create({settings:defaults(profile),picks:[]},"Set 1");
  library.activate(spec,id,profile.className);
 }
 const loaded=setLibrary(storage),mage=defaults(PROFILES["mage-frost"]);
 assert.equal(selectCharacter(mage,"class","Paladin",PROFILES,loaded.lastSpec("Paladin")).profile,"paladin-shock");
 assert.equal(selectCharacter(f,"class","Mage",PROFILES,loaded.lastSpec("Mage")).profile,"mage-frost");
 assert.equal(selectCharacter(f,"class","Mage",PROFILES,loaded.lastSpec("Paladin")).profile,"mage-arcane");
 assert.equal(selectCharacter(f,"class","Mage",PROFILES,"removed-spec").profile,"mage-arcane");
 assert.equal(selectCharacter(f,"class","Mage",PROFILES,loaded.lastSpec("Druid")).profile,"mage-arcane");
 assert.equal(selectCharacter(mage,"spec","mage-fire",PROFILES,loaded.lastSpec("Mage")).profile,"mage-fire");
});
test("reset filters preserves selected race and profile",()=>{
 const settings={...f,race:"Undead",avoidT05:true,quality:4,weaponRawStats:true};
 const next=resetGearFilters(settings);
 assert.equal(next.profile,settings.profile);assert.equal(next.race,"Undead");
 assert.equal(next.avoidT05,f.avoidT05);assert.equal(next.quality,f.quality);assert.equal(next.weaponRawStats,f.weaponRawStats);
});

test("DOM helper registers browser click and error event names",()=>{
 const listeners={},attrs={},children=[];
 const fake={createElement:tag=>({tag,addEventListener:(name,fn)=>{listeners[name]=fn},setAttribute:(key,value)=>{attrs[key]=value},append:child=>children.push(child)})};
 let clicks=0,errors=0;
 const button=createNode("button",{class:"character-choice",text:"Human","aria-pressed":true,onClick:()=>clicks++,onerror:()=>errors++},["icon"],fake);
 assert.equal(button.className,"character-choice");assert.equal(attrs["aria-pressed"],"true");assert.equal(children[0],"icon");
 assert.equal(listeners.Click,undefined);listeners.click();listeners.error();assert.equal(clicks,1);assert.equal(errors,1);
});

test("gear row delegation filters and deselects even after rows are replaced",()=>{
 let listener,activeIndex=null,slot="",removed=null,toggles=0;
 const gear={addEventListener:(name,fn)=>{assert.equal(name,"click");listener=fn},contains:row=>row.inside};
 bindGearSlots(gear,index=>{({slot,activeIndex}=toggleSlotSelection(p,activeIndex,index));toggles++;},index=>{removed=index;});
 const click=(index,kind="space",inside=true)=>{
  const row={inside,getAttribute:()=>String(index)};
  const target={closest:selector=>selector==="[data-gear-slot]"?row:selector==="[data-slot-remove]"&&kind==="remove"?target:selector==="a"&&kind==="link"?target:null};
  listener({target,preventDefault(){},stopPropagation(){}});
 };
 const head=p.slots.indexOf("Head"),chest=p.slots.indexOf("Chest");
 click(head);assert.equal(slot,"Head");assert.equal(activeIndex,head);
 click(head,"button");assert.equal(slot,"");assert.equal(activeIndex,null);
 click(chest,"button");assert.equal(slot,"Chest");
 click(head);assert.equal(slot,"Head");
 click(head,"link");assert.equal(toggles,4);assert.equal(slot,"Head");
 click(head,"remove");assert.equal(removed,head);assert.equal(slot,"Head");assert.equal(toggles,4);
 click(head,"space",false);assert.equal(toggles,4);
 click(head);assert.equal(slot,"");assert.equal(activeIndex,null);assert.equal(toggles,5);
});

test("locked gear stays in its exact slot and counts toward capped hit scoring",()=>{
 const head=SEED.find(i=>i.slot==="Head"&&eligibility(i,p,f,future)),chest=SEED.find(i=>i.slot==="Chest"&&eligibility(i,p,f,future));
 const fixed=p.slots.map(()=>null),j=p.slots.indexOf("Head");
 const locked={...head,id:995001,name:"Locked helm",stats:{hit:2},priorityRank:0};
 const better={...head,id:995002,name:"Other helm",stats:{hit:5,ap:1000},priorityRank:0};
 const hitChest={...chest,id:995003,name:"Hit chest",stats:{hit:5},priorityRank:0},apChest={...chest,id:995004,name:"AP chest",stats:{ap:250},priorityRank:0};
 const chestIndex=p.slots.indexOf("Chest");
 assert.equal(optimize([hitChest,apChest],p,f,future).picks[chestIndex],hitChest);
 fixed[j]=locked;
 const result=optimize([better,hitChest,apChest],p,f,future,fixed);
 assert.equal(result.picks[j],locked);assert.equal(result.picks[chestIndex],apChest);
 assert.equal(score(p,f,result.picks).stats.hit,2);
 assert.ok(Math.abs(result.score-score(p,f,result.picks).score)<1e-7);
});
test("locked second ring, unique restrictions and manual replacement remain protected",()=>{
 const template=SEED.find(i=>i.slot==="Finger"&&eligibility(i,p,f,future)),first=p.slots.indexOf("Finger"),second=p.slots.lastIndexOf("Finger");
 const locked={...template,id:995011,uniqueGroup:"locked-group",name:"Locked second ring",stats:{hit:2}},conflict={...locked,id:995012,name:"Conflicting ring",stats:{hit:5,ap:1000}},other={...template,id:995013,uniqueGroup:"other-group",name:"Other ring",stats:{hit:3}};
 const fixed=p.slots.map(()=>null);fixed[second]=locked;
 const result=optimize([locked,conflict,other],p,f,future,fixed);
 assert.equal(result.picks[second],locked);assert.equal(result.picks[first],other);
 assert.equal(planEquip(other,p,f,fixed,second,future,[second]).status,"blocked");
 assert.ok(planEquip(conflict,p,f,fixed,first,future,[second]).reason.includes("locked"));
 assert.equal(planEquip(other,p,f,fixed,null,future,[second]).index,first);
 assert.equal(planEquip(other,p,f,fixed,second,future,[]).index,second);
});
test("owned locked equipment survives acquisition filters but not incompatible character changes",()=>{
 const helm=item(12640),j=p.slots.indexOf("Head"),fixed=p.slots.map(()=>null);fixed[j]=helm;
 const filters={...f,types:[],armor:["Cloth"],requiredStat:"int",quality:4};
 assert.ok(!eligibility(helm,p,filters,future));assert.ok(lockedItemAllowed(helm,p,filters,future));
 assert.equal(normalizeEquipped(fixed,p,filters,future,[j])[j],helm);
 assert.equal(normalizeEquipped(fixed,p,filters,future)[j],null);
 assert.equal(optimize([],p,filters,future,fixed).picks[j],helm);
 assert.ok(!lockedItemAllowed({...helm,classes:["Mage"]},p,filters,future));
});
test("locked weapon determines weapon skill and keeps the score consistent",()=>{
 const w=SEED.find(i=>i.slot==="Two-Hand"&&eligibility(i,p,f,future)),h=SEED.find(i=>i.slot==="Head"&&eligibility(i,p,f,future));
 const weapon={...w,id:995021,weapon:"Sword",stats:{dps:60},priorityRank:0},axe={...w,id:995022,weapon:"Axe",stats:{dps:200},priorityRank:0};
 const swordSkill={...h,id:995023,stats:{"skill:Sword":3,hit:5},priorityRank:0},axeSkill={...h,id:995024,stats:{"skill:Axe":20,hit:5},priorityRank:0};
 const fixed=p.slots.map(()=>null);fixed[p.slots.indexOf("Main Hand")]=weapon;
 const result=optimize([axe,swordSkill,axeSkill],p,f,future,fixed);
 assert.equal(result.picks[p.slots.indexOf("Main Hand")],weapon);
 assert.equal(result.picks[p.slots.indexOf("Head")],swordSkill);
 assert.ok(Math.abs(result.score-score(p,f,result.picks).score)<1e-7);
});
test("gear padlock clicks do not select or remove slots",()=>{
 let listener,selected=0,removed=0,locked=-1;
 const row={getAttribute:()=> "2"},gear={contains:r=>r===row,addEventListener:(_,fn)=>listener=fn};
 bindGearSlots(gear,()=>selected++,()=>removed++,j=>locked=j);
 const target={closest:s=>s==="[data-gear-slot]"?row:s==="[data-slot-lock]"?target:null};
 listener({target,preventDefault(){},stopPropagation(){}});
 assert.equal(locked,2);assert.equal(selected,0);assert.equal(removed,0);
});
test("weapon DPS displays without a plus sign and speed comes from actual item data",()=>{
 const names={dps:"Weapon DPS",str:"Strength",hit:"Hit %"};
 const w={stats:{dps:65.5,str:10,hit:1},speed:3.8,tooltip:"Speed 3.70"};
 assert.equal(formatItemStats(w,names),"65.5 Weapon DPS · 10 Strength · 1% Hit · 3.80 Weapon speed");
 assert.equal(formatItemStats(w,names,String,true),"65.5 Weapon DPS · 3.80 Weapon speed");
 assert.equal(weaponSpeed({tooltip:"Speed 3.60"}),3.6);
 assert.equal(weaponSpeed({tooltip:"No weapon speed"}),0);
 assert.equal(formatItemStats({stats:{str:10}},names),"10 Strength");
});

test("positive stat signs are omitted; real negative stats remain negative",()=>{
 const names={str:"Strength",sta:"Stamina",hit:"Hit %",sp:"Spell power"};
 assert.equal(formatItemStats({stats:{str:15,sta:-5,hit:-1,sp:-10}},names),"15 Strength · -5 Stamina · -1% Hit · -10 Spell power");
 assert.equal(formatTooltipStats("+15 Strength\n-5 Stamina\nEquip: +10 Attack Power"),"15 Strength\n-5 Stamina\nEquip: 10 Attack Power");
 const raw={itemId:995101,name:"Signed Stat Helm",itemUrl:"https://www.wowhead.com/forever/item=995101",itemExpansion:"Forever",sourceTypes:["Dungeon"],sourceLabels:["Scholomance"],sourcePhases:[1],tooltipHtml:'<b class="q3">Signed Stat Helm</b><br>Item Level 60<br><table width="100%"><tr><td>Head</td><th><span class="q1">Plate</span></th></tr></table><br>Requires Level 55<br>+15 Strength<br>-5 Stamina<br>−3 Spirit<br>-10 Spell Power'};
 const parsed=normalizeAll([raw])[0];
 assert.ok(parsed);assert.equal(parsed.stats.str,15);assert.equal(parsed.stats.sta,-5);assert.equal(parsed.stats.spirit,-3);assert.equal(parsed.stats.sp,-10);
});

test("manual stat weights validate saved values and preserve profile defaults",()=>{
 const baseline=defaultStatWeights(p);
 const clean=sanitizeWeightOverrides(p,{str:7,agi:0,hit:0,overcapHit:3,exp:0,weaponSkill:15,sta:.25,spirit:.1,ap:baseline.ap,unknown:200,crit:-1,dps:Infinity,sp:"8",haste:MAX_STAT_WEIGHT+1});
 assert.equal(clean.str,7);assert.equal(clean.agi,0);assert.equal(clean.hit,0);assert.equal(clean.exp,0);assert.equal(clean.sta,.25);assert.equal(clean.spirit,.1);assert.equal(clean.ap,undefined);assert.equal(clean.unknown,undefined);assert.equal(clean.crit,undefined);assert.equal(clean.dps,undefined);assert.equal(clean.sp,undefined);assert.equal(clean.haste,undefined);
 const actual=effectiveStatWeights(p,{...f,customWeights:clean});
 assert.equal(actual.str,7);assert.equal(actual.agi,0);assert.equal(actual.crit,baseline.crit);assert.equal(defaultStatWeights(p).str,baseline.str);
 assert.equal(effectiveStatWeights(p,f).str,baseline.str);
 assert.equal(effectiveStatWeights(p,{...f,customWeights:JSON.parse(JSON.stringify(clean))}).hit,0);
});
test("custom weights affect passive AP, hit before and after cap, expertise and weapon skill",()=>{
 const custom={...f,customWeights:{str:10,agi:0,ap:0,dps:2,hit:40,overcapHit:5,exp:20,weaponSkill:7,sta:1,spirit:.5}};
 const w={slot:"Two-Hand",weapon:"Sword",stats:{str:3,agi:20,ap:100,dps:50,hit:6,exp:10,"skill:Sword":2,sta:4,spirit:2}};
 assert.equal(hitValue(p,custom,6),205);
 assert.equal(hitValue(p,custom,20),245);
 assert.equal(score(p,custom,[w]).score,30+100+205+130+14+4+1);
 assert.equal(p.weights.str,2.4);assert.equal(p.hitWeight,71.4);
});
test("custom weights change item ranking and Auto-fill without changing locks",()=>{
 const head=SEED.find(i=>i.slot==="Head"&&eligibility(i,p,f,future)),chest=SEED.find(i=>i.slot==="Chest"&&eligibility(i,p,f,future));
 const first={...head,id:996101,name:"Strength helm",stats:{str:20,hit:5},priorityRank:0};
 const second={...head,id:996102,name:"Agility helm",stats:{agi:20,hit:5},priorityRank:0};
 const locked={...chest,id:996103,name:"Locked chest",stats:{str:1},priorityRank:0};
 const j=p.slots.indexOf("Head"),k=p.slots.indexOf("Chest"),fixed=p.slots.map(()=>null);fixed[k]=locked;
 const pool=[first,second],custom={...f,customWeights:{str:0,agi:10}};
 assert.equal(optimize(pool,p,f,future,fixed).picks[j],first);
 const result=optimize(pool,p,custom,future,fixed);
 assert.equal(result.picks[j],second);assert.equal(result.picks[k],locked);
 assert.equal(score(p,custom,result.picks).stats.hit,5);
 assert.ok(Math.abs(result.score-score(p,custom,result.picks).score)<1e-7);
 const a=planEquip(first,p,custom,fixed,j,future,[k]),b=planEquip(second,p,custom,fixed,j,future,[k]);
 assert.ok(b.value>a.value);
 assert.equal(optimize(pool,p,{...custom,customWeights:{}},future,fixed).picks[j],first);
});
test("filter reset retains manually applied weights for the current character",()=>{
 const custom={...f,race:"Dwarf",avoidT05:true,customWeights:{hit:30,agi:0}};
 const next=resetGearFilters(custom);
 assert.equal(next.race,"Dwarf");assert.equal(next.avoidT05,false);assert.equal(next.customWeights.hit,30);assert.equal(next.customWeights.agi,0);
});

test("weight arrows adjust by one tenth without rounding existing decimal weights",()=>{
 assert.equal(stepWeight(2.4,1,MAX_STAT_WEIGHT),2.5);
 assert.equal(stepWeight(2.4,-1,MAX_STAT_WEIGHT),2.3);
 assert.equal(stepWeight(14.28,1,MAX_STAT_WEIGHT),14.38);
 assert.equal(stepWeight(14.28,-1,MAX_STAT_WEIGHT),14.18);
 assert.equal(stepWeight(0,-1,MAX_STAT_WEIGHT),0);
 assert.equal(stepWeight(MAX_STAT_WEIGHT,1,MAX_STAT_WEIGHT),MAX_STAT_WEIGHT);
 assert.equal(stepWeight(NaN,1,MAX_STAT_WEIGHT),0.1);
 let v=0;for(let j=0;j<10;j++)v=stepWeight(v,1,MAX_STAT_WEIGHT);
 assert.equal(v,1);
});

test("5% mode counts talent and racial hit and gives no value past the target",()=>{
 const mode={...f,hitMode:"world",customWeights:{overcapHit:999}};
 assert.equal(meleeHitTarget(p,f),8);assert.equal(meleeHitTarget(p,mode),5);
 assert.equal(hitCap(p,mode),2);assert.equal(hitCap(p,{...mode,race:"Dwarf"}),1);
 assert.equal(hitValue(p,mode,2),hitValue(p,mode,10));
 const h=SEED.find(i=>i.slot==="Head"&&eligibility(i,p,f,future));
 const a={...h,id:997001,stats:{hit:2,str:10}},b={...h,id:997002,stats:{hit:5,str:9}};
 assert.equal(optimize([a,b],p,mode,future).picks[p.slots.indexOf("Head")],a);
});
test("Protection has a distinct guide-based tank profile and balanced default",()=>{
 const prot=PROFILES["paladin-prot"],s=defaults(prot);
 assert.equal(s.profile,"paladin-prot");assert.equal(s.tankPreset,"balanced");assert.equal(s.front,true);
 assert.equal(characterChoices(f).spec.choices.find(x=>x.value==="paladin-prot").label,"Protection");
 const bal=effectiveStatWeights(prot,s),def=effectiveStatWeights(prot,{...s,tankPreset:"defensive"}),off=effectiveStatWeights(prot,{...s,tankPreset:"offensive"});
 assert.equal(bal.hit,21);assert.equal(bal.overcapHit,9);assert.equal(bal.exp,15);assert.equal(bal.overcapExp,7.5);assert.equal(bal.crit,12);assert.equal(bal.haste,7);
 assert.ok(def.sta>bal.sta&&bal.sta>off.sta);assert.ok(def.dodge>bal.dodge&&bal.dodge>off.dodge);assert.ok(def.parry>bal.parry&&bal.parry>off.parry);
 assert.ok([def,bal,off].every(weights=>!Object.hasOwn(weights,"armor")));
 assert.equal(expertiseValue(prot,s,6.5),97.5);assert.equal(expertiseValue(prot,s,14),153.75);assert.equal(expertiseValue(prot,s,20),153.75);
 assert.equal(resetGearFilters({...s,tankPreset:"defensive",customWeights:{sta:5}}).tankPreset,"defensive");
});
test("tank avoidance totals include base stats and block requires a shield",()=>{
 const prot=PROFILES["paladin-prot"],s=defaults(prot);
 assert.equal(s.excludeBlockFromAvoidance,false);
 for(const [race,baseDodge] of Object.entries({Human:3.989,Dwarf:3.7866,Undead:3.8878})){
  const base=avoidanceBreakdown(prot,{...s,race,bonusDefense:0},{});
  assert.ok(Math.abs(base.dodge-baseDodge)<1e-8);
  assert.equal(base.parry,5);assert.equal(base.miss,5);assert.equal(base.block,0);
 }
 const stats={dodge:1.5,parry:2,agi:20,def:10,block:9,blockValue:45,armor:2100};
 const breakdown=avoidanceBreakdown(prot,s,stats,true);
 for(const [stat,value] of Object.entries({dodge:7.701,parry:8.2,miss:6.2,block:15.2,total:37.301})){
  assert.ok(Math.abs(breakdown[stat]-value)<1e-8);
 }
 assert.equal(breakdown.blockValue,45);
 const withoutBlock={...s,excludeBlockFromAvoidance:true};
 const unshielded=avoidanceBreakdown(prot,s,stats);
 assert.equal(unshielded.block,0);
 assert.deepEqual(avoidanceBreakdown(prot,withoutBlock,stats,true),{...breakdown,total:unshielded.total});
 assert.equal(avoidanceBreakdown({...prot,offhandWeapons:[]},s,stats,true).block,0);
 assert.equal(resetGearFilters(withoutBlock).excludeBlockFromAvoidance,true);
 assert.equal(score(prot,s,[{stats}]).score,score(prot,withoutBlock,[{stats}]).score);
 const helm=SEED.find(i=>i.slot==="Head"&&eligibility(i,prot,s,future));
 const armor={...helm,id:997031,stats:{armor:2100}},dodge={...helm,id:997032,stats:{dodge:1}};
 for(const tankPreset of ["defensive","balanced","offensive"]){
  const f={...s,tankPreset};
  assert.equal(score(prot,f,[armor]).score,0);
  assert.equal(optimize([armor,dodge],prot,f,future).picks[prot.slots.indexOf("Head")],dodge);
  const custom={...f,customWeights:{armor:10}};
  assert.equal(score(prot,custom,[armor]).score,21000);
  assert.equal(optimize([armor,dodge],prot,custom,future).picks[prot.slots.indexOf("Head")],armor);
 }
});
test("Protection parses shields, one-hand weapons and defensive stats from Forever tooltips",()=>{
 const prot=PROFILES["paladin-prot"],s=defaults(prot);
 const raw=(id,name,slot,sub,stats)=>({itemId:id,name,itemUrl:"https://www.wowhead.com/forever/item="+id,itemExpansion:"Forever",sourceTypes:["Dungeon"],sourceLabels:["Scholomance"],sourcePhases:[1],tooltipHtml:'<b class="q3">'+name+'</b><br>Item Level 60<br><table width="100%"><tr><td>'+slot+'</td><th><span class="q1">'+sub+'</span></th></tr></table><br>Requires Level 55<br>'+stats});
 const rows=normalizeAll([raw(997011,"Testable Shield","Off Hand","Shield","2100 Armor<br>39 Block<br>+20 Stamina<br>Equip: Increased Defense +10.<br>Equip: Increases your chance to Block attacks with a shield by 2%.<br>Equip: Increases your chance to Dodge an attack by 1%.<br>+5 Block Value"),raw(997012,"Testable Sword","One-Hand","Sword","Speed 1.60<br>40 damage per second<br>+10 Spell Power"),raw(997013,"Testable Dagger","Main Hand","Dagger","+20 Spell Power")]);
 const shield=rows[0],weapon=rows[1],dagger=rows[2];assert.equal(shield.stats.armor,2100);assert.equal(shield.stats.blockValue,44);assert.equal(shield.stats.def,10);assert.equal(shield.stats.block,2);assert.equal(shield.stats.dodge,1);
 assert.equal(gearSlot(weapon,prot),"Main Hand");assert.equal(gearSlot(shield,prot),"Off Hand");assert.ok(eligibility(weapon,prot,s,future));assert.ok(eligibility(shield,prot,s,future));assert.ok(!eligibility(dagger,prot,s,future));assert.ok(eligibility(shield,p,{...f,twoHandMode:false},future));
 const result=optimize(rows,prot,s,future);
 assert.equal(result.picks[prot.slots.indexOf("Main Hand")],weapon);assert.equal(result.picks[prot.slots.indexOf("Off Hand")],shield);assert.ok(Math.abs(result.score-score(prot,s,result.picks).score)<1e-7);
 assert.equal(planEquip(weapon,prot,s,prot.slots.map(()=>null),prot.slots.indexOf("Main Hand"),future).status,"equip");
});
test("tank defense breakpoint, custom preset weights and fixed slots agree with whole-set score",()=>{
 const prot=PROFILES["paladin-prot"],s={...defaults(prot),bonusDefense:20,customWeights:{def:4,overcapDefense:1}};
 const h=SEED.find(i=>i.slot==="Head"&&eligibility(i,prot,s,future)),ch=SEED.find(i=>i.slot==="Chest"&&eligibility(i,prot,s,future));
 const first={...h,id:997021,stats:{def:115,hit:2,exp:6.5},priorityRank:0},second={...ch,id:997022,stats:{def:10,hit:3,exp:2},priorityRank:0};
 const fixed=prot.slots.map(()=>null);fixed[prot.slots.indexOf("Head")]=first;
 const result=optimize([second],prot,s,future,fixed),actual=score(prot,s,result.picks);
 assert.equal(result.picks[prot.slots.indexOf("Head")],first);assert.equal(defenseTotal(prot,s,actual.stats),445);assert.ok(Math.abs(result.score-actual.score)<1e-7);
 assert.equal(actual.score,120*4+5+5*21+6.5*15+2*7.5);
});

test("large tank candidate pools use bounded search while preserving locks and scoring hit",()=>{
 const prot=PROFILES["paladin-prot"],settings={...defaults(prot),hitMode:"world"};
 const helm=SEED.find(i=>i.slot==="Head"&&eligibility(i,prot,settings,future));
 const chest=SEED.find(i=>i.slot==="Chest"&&eligibility(i,prot,settings,future));
 const fixed=prot.slots.map(()=>null),j=prot.slots.indexOf("Chest");
 fixed[j]={...chest,id:998000,stats:{hit:1,sta:10},uniqueGroup:"locked-chest"};
 const rows=Array.from({length:100},(_,k)=>({...helm,id:998100+k,uniqueGroup:null,stats:{hit:k%2,def:k%23,sta:k%17,exp:k%5,armor:400+k}}));
 const result=optimize(rows,prot,settings,future,fixed);
 assert.equal(result.picks[j],fixed[j]);assert.equal(score(prot,settings,result.picks).stats.hit,2);
 assert.ok(Math.abs(result.score-score(prot,settings,result.picks).score)<1e-7);
});

const fury=PROFILES["warrior-fury"],furyDefaults=defaults(fury);
const furyItem=id=>FURY_SEED.find(i=>i.id===id);
const furyMain=fury.slots.indexOf("Main Hand"),furyOff=fury.slots.indexOf("Off Hand");

test("Arms and Protection use their own weapons, talents and physical stat models",()=>{
 const rows=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 for(const id of ["warrior-arms","warrior-prot"]){
  const p=PROFILES[id],f=defaults(p),result=optimize(rows,p,f,future);
  const pick=slot=>result.picks[p.slots.indexOf(slot)];
  assert.ok(Number.isFinite(referenceDamage(p,f,result.picks)));
  assert.ok(pick("Ranged"));
  if(p.role==="tank"){
   assert.ok(pick("Main Hand"));assert.equal(pick("Off Hand").weapon,"Shield");
   assert.equal(gearSlot({slot:"Two-Hand",weapon:"Axe"},p),"Main Hand");
   assert.ok(Math.abs(avoidanceBreakdown(p,f,{},true).block-avoidanceBreakdown(p,{...f,talent:0},{},true).block-5)<1e-8);
   assert.equal(avoidanceBreakdown(p,f,{},false).block,0);
   assert.equal(defaultStatWeights(p).sp,undefined);
  }else{
   assert.equal(pick("Main Hand").slot,"Two-Hand");assert.equal(pick("Off Hand"),null);
   assert.ok(referenceDamage(p,f,result.picks)>referenceDamage(p,{...f,talent:0},result.picks));
  }
  const ranged=p.slots.indexOf("Ranged"),copy=result.picks.slice();
  copy[ranged]={...copy[ranged],stats:{...copy[ranged].stats,dps:9999}};
  assert.equal(score(p,f,copy).score,score(p,f,result.picks).score);
 }
});

test("Fury equips one-handed weapons in either hand and respects hand restrictions",()=>{
 const mace=furyItem(22384),mainOnly=furyItem(12940),offOnly=furyItem(12939);
 assert.equal(selectCharacter(f,"class","Warrior").profile,"warrior-fury");
 assert.equal(characterChoices(furyDefaults).spec.choices[0].label,"Fury");
 assert.ok(slotFits(mace,"Main Hand",fury)&&slotFits(mace,"Off Hand",fury));
 assert.ok(slotFits(mainOnly,"Main Hand",fury)&&!slotFits(mainOnly,"Off Hand",fury));
 assert.ok(slotFits(offOnly,"Off Hand",fury)&&!slotFits(offOnly,"Main Hand",fury));
 assert.equal(gearSlot(furyItem(12651),fury),"Ranged");
 assert.equal(gearSlot({...mace,slot:"Two-Hand"},fury),"Main Hand");
 assert.equal(gearSlot({...mace,slot:"Off Hand",weapon:"Shield"},fury),"Off Hand");
 const empty=fury.slots.map(()=>null),equipped=planEquip(mace,fury,furyDefaults,empty,furyOff,future);
 assert.equal(equipped.index,furyOff);
 assert.equal(planEquip(mace,fury,furyDefaults,equipped.picks,furyMain,future,[furyOff]).status,"blocked");
 const moved=planEquip(mace,fury,furyDefaults,equipped.picks,furyMain,future);
 assert.equal(moved.status,"move");assert.equal(moved.picks[furyMain],mace);assert.equal(moved.picks[furyOff],null);
});
test("Fury applies matching weapon skill and Furious Precision to their own hit targets",()=>{
 const p=fury,settings=furyDefaults,picks=p.slots.map(()=>null);
 picks[furyMain]=furyItem(12940);picks[furyOff]=furyItem(22384);
 assert.deepEqual([0,1,2,3].map(talent=>offhandTalentHit(p,{...settings,talent})),[0,4,7,10]);
 assert.equal(bonusHit(p,settings),0);
 assert.equal(bonusHit(p,{...settings,race:"Dwarf"}),1);
 assert.equal(meleeHitTarget(p,settings,0),8);
 assert.ok(Math.abs(meleeHitTarget(p,settings,1)-7.8)<1e-8);
 assert.equal(meleeHitTarget(p,settings,5),6);
 assert.equal(meleeHitTarget(p,settings,10),5.5);
 const hit=furyHitDetails(p,settings,{"skill:Sword":5,"skill:Mace":1},picks);
 assert.equal(hit.ability,6);assert.equal(hit.mainAuto,25);assert.ok(Math.abs(hit.offAuto-26.8)<1e-8);assert.equal(hit.talentHit,10);
 const world={...settings,hitMode:"world"};
 assert.equal(hitValue(p,world,5,5,1,true),hitValue(p,world,12,5,1,true));
});
test("Fury Auto-fill matches exact dual-wield scoring and preserves either hand lock",()=>{
 const mace=furyItem(22384),mainOnly=furyItem(12940),offOnly=furyItem(12939);
 const weaponSkill={...furyItem(14551),id:997100,name:"Test weapon-skill bracers",slot:"Wrist",stats:{"skill:Sword":5}};
 const picks=fury.slots.map(()=>null);picks[furyOff]=mace;
 const items=[mace,mainOnly,offOnly,weaponSkill,furyItem(15062),furyItem(15063),furyItem(12651)];
 const result=optimize(items,fury,furyDefaults,future,picks);
 assert.equal(result.picks[furyOff],mace);assert.equal(result.picks[furyMain],mainOnly);
 assert.equal(result.picks.filter(i=>i?.id===mace.id).length,1);
 assert.equal(furyHitDetails(fury,furyDefaults,score(fury,furyDefaults,result.picks).stats,result.picks).mainSkill,5);
 assert.ok(Math.abs(result.score-score(fury,furyDefaults,result.picks).score)<1e-8);
 const set=picks.slice();set[furyMain]=mainOnly;set[furyOff]=offOnly;
 assert.equal(score(fury,furyDefaults,set).stats.ap,50);
});
test("Forever cache keeps guide evidence and weapon skill for Fury gear",()=>{
 const item={itemId:14551,name:"Edgemaster's Handguards",itemUrl:"https://www.wowhead.com/forever/item=14551",itemExpansion:"Forever",sourceTypes:["Drop"],sourceLabels:["Drops"],sourcePhases:[1],
  tooltipHtml:'<b class="q4">Edgemaster\'s Handguards</b><br>Item Level 49<br>Binds when equipped<br><table width="100%"><tr><td>Hands</td><th><span class="q1">Mail</span></th></tr></table><br>Requires Level 44<br>Equip: Increased Axes +1.<br>Equip: Increased Daggers +1.<br>Equip: Increased Swords +1.'};
 const [gloves]=normalizeAll([item]);
 assert.ok(eligibility(gloves,fury,furyDefaults,future));
 assert.deepEqual(gloves.stats,{"skill:Axe":1,"skill:Dagger":1,"skill:Sword":1});
 assert.ok(gloves.routes.some(route=>route.evidence.includes("/warrior/fury/")));
});

test("tooltip headers separate binding, slot and type while retaining restrictions",()=>{
 const helm={name:"Test Helm",slot:"Head",tooltip:"Test Helm\nCrafted\nItem Level 55\nBinds when equipped\nUnique-Equipped: Artisan's Tier (1) Head Plate\n\n310 Armor\nRequires Level 50"};
 assert.deepEqual(itemTooltip(helm,[]),{bind:"Binds when equipped",slot:"Head",type:"Plate",sources:[],header:["Crafted","Unique-Equipped: Artisan's Tier (1)"],body:["310 Armor","Requires Level 50"]});
 const trinket={name:"Charm",slot:"Trinket",tooltip:"Charm\nItem Level 50\nBinds when picked up Trinket\nEquip: +10 Attack Power."};
 assert.deepEqual(itemTooltip(trinket,[]),{bind:"Binds when picked up",slot:"Trinket",type:"",header:[],sources:[],body:["Equip: +10 Attack Power."]});
});

test("tooltips consolidate drop, quest and reputation sources from the guide snapshot",()=>{
 const snapshot=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 const tip=name=>itemTooltip(snapshot.find(item=>item.name===name),[]);
 const shield=tip("Aegis of the Scarlet Commander");
 assert.deepEqual(shield.sources,[]);
 assert.deepEqual(shield.body.slice(-2),["Dropped by: Scarlet Commander Mograine - Scarlet Monastery","Drop Chance: 24.37%"]);
 assert.deepEqual(tip("Warpwood Bracers").sources,["Lethtendris's Web"]);
 assert.equal(tip("Beads of Ogre Might").sources.length,1);
 assert.deepEqual(tip("Don Julio's Band").sources,["Alterac Valley \u00b7 Stormpike Guard / Frostwolf Clan \u00b7 Exalted"]);
 assert.deepEqual(tip("Mark of Fordring").sources,["In Dreams \u00b7 Western Plaguelands (both factions)"]);
 assert.deepEqual(tip("Darkmantle Cap").sources,["Saving the Best for Last \u00b7 Ironforge / Orgrimmar"]);
 assert.deepEqual(tip("Belt of Valor").sources,["Blackrock Spire","Stratholme"]);
});

test("set and fallback tooltips keep unique sources, similar names and drop chances",()=>{
 const item={name:"Ring",slot:"Finger",tooltip:"Ring\nFinger\nExample Set (0/1) Ring\n(1) Set : +5 Strength.\nDropped by: Example Boss\nDrop Chance: 5%",
  sourceLabels:["Example Dungeon","Example Dungeon \u00b7 Example Boss","Another Boss","another boss","Into Example Dungeon"]};
 const tip=itemTooltip(item,[item]);
 assert.deepEqual(tip.sources,["Another Boss","Into Example Dungeon"]);
 assert.deepEqual(tip.tail,["Dropped by: Example Boss - Example Dungeon","Drop Chance: 5%"]);
 assert.equal(tip.set.bonuses[0].active,true);
});

test("tooltip omits sell prices and shows a boss and its dungeon once",()=>{
 const item={name:"Charm",slot:"Trinket",tooltip:"Charm\nTrinket\nSell Price: 2 40 12\nDropped by: Example Boss\nDrop Chance: 5%\nDropped by: Example Boss (Example Dungeon)\nDrop Chance: 5%\nDropped by: Other Boss\nDrop Chance: 5%",routes:[{type:"Dungeon",label:"Example Dungeon"},{type:"Dungeon",label:"Example Dungeon · Example Boss"},{type:"Dungeon",label:"Example Dungeon · Other Boss"}]};
 const tip=itemTooltip(item,[]);
 assert.deepEqual(tip.body,["Dropped by: Example Boss - Example Dungeon","Drop Chance: 5%","Dropped by: Other Boss - Example Dungeon","Drop Chance: 5%"]);
 assert.deepEqual(tip.sources,[]);
 const generic={...item,tooltip:"Charm\nTrinket\nSell Price: 1 2 3\nDropped by: Example Boss\nDrop Chance: 5%",routes:[{type:"Dungeon",label:"Example Dungeon"}]};
 assert.deepEqual(itemTooltip(generic,[]).body,["Dropped by: Example Boss - Example Dungeon","Drop Chance: 5%"]);
 assert.deepEqual(itemTooltip(generic,[]).sources,[]);
 const routeOnly={...item,tooltip:"Charm\nTrinket\nSell Price: 2 4 5",routes:[{type:"Raid",label:"Example Raid · Raid Boss"}]};
 assert.deepEqual(itemTooltip(routeOnly,[]).sources,["Raid Boss - Example Raid"]);
 assert.deepEqual(itemTooltip(routeOnly,[]).body,[]);
});

test("tooltip recovers boss names even when the raw tooltip has no dropped-by line",()=>{
 const item={name:"Charm",slot:"Trinket",tooltip:"Charm\nTrinket\nEquip: 10 Attack Power.",routes:[{type:"Dungeon",label:"Example Dungeon"}],bossNames:["Example Boss","Other Boss","Example Boss"]};
 assert.deepEqual(itemTooltip(item,[]).sources,["Example Boss - Example Dungeon","Other Boss - Example Dungeon"]);
 const ambiguous={...item,routes:[{type:"Dungeon",label:"Example Dungeon"},{type:"Dungeon",label:"Other Dungeon"}]};
 const sources=itemTooltip(ambiguous,[]).sources;
 assert.ok(sources.includes("Example Boss"));
 assert.ok(sources.includes("Other Boss"));
 assert.ok(!sources.some(s=>s.includes(" - ")));
 const reviewed={...ambiguous,routes:[...ambiguous.routes,{type:"Dungeon",label:"Example Dungeon · Example Boss"}]};
 const known=itemTooltip(reviewed,[]).sources;
 assert.ok(known.includes("Example Boss - Example Dungeon"));
 assert.ok(!known.includes("Example Boss"));
 assert.ok(known.includes("Other Boss"));
 const registry=[{key:"dungeon",expansion:"Forever",name:"Example Dungeon",type:"Dungeon",phase:1}];
 const raw={itemId:990047,name:"Example Helm",itemExpansion:"Forever",itemUrl:"https://www.wowhead.com/forever/item=990047",tooltipHtml:'<b class="q3">Example Helm</b><br>Item Level 60<table width="100%"><tr><td>Head</td></tr></table>',sourceKeys:["dungeon"],sourceLabels:["Example Dungeon"],sourceTypes:["Dungeon"],sourcePhases:[1],bossNames:["Example Boss","Example Boss"]};
 const normalized=normalizeAll([raw],registry)[0];
 assert.deepEqual(normalized.bossNames,["Example Boss"]);
 assert.deepEqual(itemTooltip(normalized,[]).sources,["Example Boss - Example Dungeon"]);
});

test("snapshot and built-in set tooltips track equipped pieces and shared weapon IDs",()=>{
 const snapshot=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 for(const item of [...snapshot,...SEED,...FURY_SEED]){
  const tip=itemTooltip(item,[item]);
  assert.doesNotMatch(tip.body.join("\n"),/Item Level\s+\d+|Binds when/i,item.name);
  if(item.tooltipSetId){
   assert.equal(tip.set.count,1,item.name);
   assert.equal(tip.set.pieces.length,tip.set.total,item.name);
  }
 }
 const fang=snapshot.find(i=>i.id===13218),mace=snapshot.find(i=>i.id===13183);
 for(const [gear,count] of [[[],0],[[fang,fang],1],[[fang,mace],2],[[null,mace],1]]){
  const set=itemTooltip(fang,gear).set;
  assert.equal(set.count,count);
  assert.deepEqual(set.pieces.filter(p=>p.equipped).map(p=>p.name),[...new Set(gear.filter(Boolean).map(i=>i.name))]);
  assert.equal(set.bonuses[0].active,count===2);
 }
 const boots=FURY_SEED.find(i=>i.name==="Battleboots of Heroism");
 assert.ok(itemTooltip(boots,[boots]).set.pieces.some(p=>p.name===boots.name&&p.equipped));
 const parts=snapshot.filter(i=>i.name.startsWith("Darkmantle ")&&i.tooltipSetId=== "1676");
 const one=parts.find(i=>i.slot==="Feet"),two=parts.find(i=>i.slot==="Head");
 const set=itemTooltip(two,[one,two]).set;
 assert.equal(set.count,2);
 assert.ok(set.bonuses.some(b=>b.required===2&&b.active));
 assert.ok(set.bonuses.some(b=>b.required>2&&!b.active));
});

test("equipped set bonuses use distinct pieces and show each active effect once",()=>{
 const main=FURY_SEED.find(i=>i.id===12940),off=FURY_SEED.find(i=>i.id===12939);
 assert.deepEqual(equippedSetBonuses([null,main]),[]);
 assert.deepEqual(equippedSetBonuses([main,{...main,id:997129}]),[]);
 assert.deepEqual(equippedSetBonuses([main,off]),[
  {name:"Dal'Rend's Arms",bonuses:[{pieces:2,text:"+50 Attack Power."}]}
 ]);
 const sample="Example Set (0/3) Helm\nBoots\nChest\n(2) Set : +10 Strength.\n(2) Set : Improves your chance to hit by 1%.\n(3) Set : +5 Stamina.";
 assert.deepEqual(equippedSetBonuses([{name:"Helm",tooltip:sample},{name:"Boots",tooltip:sample}]),[
  {name:"Example Set",bonuses:[{pieces:2,text:"+10 Strength."},{pieces:2,text:"Improves your chance to hit by 1%."}]}
 ]);
});

test("Dal'Rend swaps and Auto-fill value both distinct swords once, including a locked partner",()=>{
 const sacred=FURY_SEED.find(i=>i.id===12940),guardian=FURY_SEED.find(i=>i.id===12939);
 const alternate={...guardian,id:990439,name:"Comparison sword",uniqueGroup:"990439",stats:{...guardian.stats,ap:30}};
 for(const profile of ["rogue-swords","warrior-fury"]){
  const p=PROFILES[profile],f={...defaults(p),weaponRawStats:true,customWeights:{ap:2}};
  const main=p.slots.indexOf("Main Hand"),off=p.slots.indexOf("Off Hand"),gear=p.slots.map(()=>null);
  gear[main]=sacred;
  assert.equal(score(p,f,gear).stats.ap||0,0);
  assert.equal(score(p,f,[guardian,guardian]).stats.ap||0,0);
  gear[off]=alternate;
  const equip=planEquip(guardian,p,f,gear,off,future,[main]);
  assert.equal(score(p,f,equip.picks).stats.ap,50);
  assert.ok(Math.abs(equip.value-40)<1e-8);
  assert.match(weaponSetChange(gear,equip.picks),/Completes Dal'Rend's Arms.*50 Attack Power/);
  const replace=planEquip(alternate,p,f,equip.picks,off,future);
  assert.ok(Math.abs(replace.value+40)<1e-8);
  assert.match(weaponSetChange(equip.picks,replace.picks),/Breaks Dal'Rend's Arms/);
  for(const fixed of [[],gear.map((i,j)=>j===main?i:null)]){
   const best=optimize([sacred,guardian,alternate],p,f,future,fixed);
   assert.equal(best.picks[main],sacred);assert.equal(best.picks[off],guardian);
   assert.ok(Math.abs(best.score-score(p,f,best.picks).score)<1e-8);
  }
 }
});

test("Spider's Kiss adds one estimated armor debuff for the pair, independently of weapon procs",()=>{
 const snapshot=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 const fang=snapshot.find(i=>i.id===13218),mace=snapshot.find(i=>i.id===13183);
 const alt={...fang,id:995565,name:"Comparison dagger",uniqueGroup:"995565",stats:{...fang.stats,ap:1}};
 const p=PROFILES["rogue-swords"],f=defaults(p),main=p.slots.indexOf("Main Hand"),off=p.slots.indexOf("Off Hand");
 const fixed=p.slots.map((_,j)=>j===main?mace:null),gear=[...fixed];gear[off]=alt;
 const gain=planEquip(fang,p,f,gear,off,future,[main]);
 assert.ok(gain.value>0);
 assert.deepEqual(score(p,f,gain.picks).stats,score(p,{...f,weaponRawStats:true},gain.picks).stats);
 for(const raw of [false,true]){
  const settings={...f,weaponRawStats:raw},best=optimize([mace,fang,alt],p,settings,future,fixed);
  assert.equal(best.picks[off].id,raw?alt.id:fang.id);
  assert.ok(Math.abs(best.score-score(p,settings,best.picks).score)<1e-8);
 }
});

test("Rider damage needs the blade, ring and cloak, with no combat credit for mounted speed",()=>{
 const p=PROFILES["rogue-swords"],f=defaults(p),gear=p.slots.map(()=>null);
 const part=id=>({id,stats:{}}),blade=part(284101),ring=part(284102),cloak=part(284100);
 gear[p.slots.indexOf("Main Hand")]=blade;
 gear[p.slots.indexOf("Finger")]=ring;
 gear[p.slots.lastIndexOf("Finger")]=ring;
 assert.equal(score(p,f,gear).score,score(p,{...f,weaponRawStats:true},gear).score);
 gear[p.slots.indexOf("Back")]=cloak;
 const expected=14*140/(45+1/((.8/2.7+.2)*.15));
 assert.ok(Math.abs(score(p,f,gear).score-score(p,{...f,weaponRawStats:true},gear).score-expected)<1e-8);
});

test("Fury weapon scoring uses tested proc and main-hand speed estimates in both equip and Auto-fill",()=>{
 const p=PROFILES["warrior-fury"],settings=defaults(p),main=p.slots.indexOf("Main Hand"),off=p.slots.indexOf("Off Hand");
 const persuader=FURY_SEED.find(i=>i.id===22384);
 const baseline={...persuader,id:994319,name:"Passive comparison dagger",slot:"Off Hand",uniqueGroup:null,tooltip:"",weapon:"Dagger",speed:1.3,stats:{agi:3,exp:.5,dps:40.77,"skill:Dagger":1}};
 const felstriker={...baseline,id:12590,name:"Felstriker",uniqueGroup:"12590",speed:1.7,stats:{dps:45.59}};
 const flurry={...baseline,id:871,name:"Flurry Axe",weapon:"Axe",speed:1.5,stats:{dps:35.33}};
 const armor={...FURY_SEED.find(i=>i.slot==="Head"),stats:{hit:8}};
 const equipped=p.slots.map(()=>null);equipped[main]=persuader;equipped[off]=felstriker;equipped[0]=armor;
 const raw={...settings,weaponRawStats:true};
 assert.ok(Math.abs(score(p,settings,equipped).score-score(p,raw,equipped).score-95)<1e-8);
 const candidates=[persuader,baseline,felstriker,flurry,armor];
 const withEffects=optimize(candidates,p,settings,future);
 assert.equal(withEffects.picks[main],persuader);assert.equal(withEffects.picks[off],felstriker);
 assert.ok(Math.abs(withEffects.score-score(p,settings,withEffects.picks).score)<1e-8);
 assert.equal(optimize(candidates,p,raw,future).picks[off],baseline);
 assert.ok(planEquip(baseline,p,settings,equipped,off,future).value<0);
});

// Creature restrictions must never inflate general-purpose rankings.
test("creature bonuses are excluded from parsing and stale trinket scoring",async()=>{
 const {parseStats,generalUseItem}=await import("./catalog.mjs");
 for(const creature of ["undead","demons","beasts","dragonkin","elementals","giants","humanoids","mechanicals"]){
  const tooltip="Trinket\nEquip: +100 Attack Power against "+creature+".\nEquip: +80 Spell Power vs "+creature+".\nEquip: +20 Attack Power.\n+7 Stamina";
  assert.deepEqual(parseStats(tooltip),{sta:7,ap:20});
  const stale={...item(17713),slot:"Trinket",tooltip,stats:{ap:120,sp:80,sta:7}};
  const clean={...stale,stats:{ap:20,sta:7}};
  assert.deepEqual(generalUseItem(stale).stats,clean.stats);
  assert.equal(generalUseItem(stale).tooltip,tooltip);
  for(const profile of Object.values(PROFILES)){
   const settings=defaults(profile);
   assert.equal(score(profile,settings,[stale]).score,score(profile,settings,[clean]).score);
   assert.deepEqual(score(profile,settings,[stale]).stats,clean.stats);
  }
 }
 for(const prefix of ["Use:","Chance on hit:","Equip:"]){
  assert.deepEqual(parseStats(prefix+" +100 Attack Power against undead."),{});
 }
 assert.deepEqual(parseStats("Equip: +20 Attack Power. Equip: +100 Attack Power against undead."),{ap:20});
});

test("Rogue profiles expose two weapon builds with the combined Daggers icon",()=>{
 const swords=PROFILES["rogue-swords"],daggers=PROFILES["rogue-daggers"],settings=defaults(swords);
 assert.equal(selectCharacter(f,"class","Rogue").profile,"rogue-swords");
 const choices=characterChoices(settings).spec.choices;
 assert.deepEqual(choices.map(c=>c.label),["Swords","Daggers"]);
 assert.equal(choices[1].secondaryIcon,"ability_rogue_eviscerate");
 assert.equal(choices[1].icon,"ability_stealth");
 assert.equal(swords.races.Tauren,undefined);
 for(const profile of [swords,daggers]){
  const weapon=profile.weapons[0];
  assert.ok(slotFits({slot:"One-Hand",weapon},"Off Hand",profile));
  assert.ok(slotFits({slot:"Main Hand",weapon},"Main Hand",profile));
  assert.ok(!slotFits({slot:"Main Hand",weapon},"Off Hand",profile));
  assert.ok(slotFits({slot:"One-Hand",weapon:weapon==="Sword"?"Dagger":"Sword"},"Main Hand",profile));
  assert.equal(bonusHit(profile,defaults(profile)),3);
  assert.equal(offhandTalentHit(profile,defaults(profile)),0);
  const cfg={...defaults(profile),talent:0};
  assert.ok(hitValue(profile,cfg,17)-hitValue(profile,cfg,16)>hitValue(profile,cfg,18)-hitValue(profile,cfg,17));
  assert.equal(hitValue(profile,cfg,27),hitValue(profile,cfg,28));
 }
});
test("Rogue offline gear optimizes both hands without Warrior-only proc scores",()=>{
 const rows=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 for(const id of ["rogue-swords","rogue-daggers"]){
  const profile=PROFILES[id],settings=defaults(profile);
  const pool=rows.filter(i=>eligibility(i,profile,settings,future));
  const result=optimize(pool,profile,settings,future);
  assert.ok(result.picks[profile.slots.indexOf("Main Hand")]);
  assert.ok(result.picks[profile.slots.indexOf("Off Hand")]);
  assert.ok(result.picks.filter(Boolean).every(i=>!i.armor||profile.armor.includes(i.armor)));
  assert.equal(result.score,score(profile,settings,result.picks).score);
  const blade={...rows.find(i=>i.id===12590),stats:{dps:40},tooltip:"",speed:1.8};
  const picks=profile.slots.map(slot=>slot==="Main Hand"?blade:null);
  assert.ok(score(profile,settings,picks).score>score(profile,{...settings,weaponRawStats:true},picks).score);
 }
});

test("Rogue guides and offline snapshot retain verified weapon alternatives",()=>{
 const lists=Object.entries(guideItems).filter(([url])=>url.includes("rogue"));
 assert.equal(lists.length,9);
 const ids=new Set(lists.flatMap(([,ids])=>ids));
 const rows=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 const indexed=new Map(rows.map(i=>[i.id,i]));
 for(const id of ids)assert.ok(indexed.has(id),"Missing Rogue guide item "+id);
 for(const id of [1728,14555,18392,13368,12709,286613,19324,226829,226826,226831])assert.ok(indexed.get(id)?.approved,"Missing verified source "+id);
 for(const id of [22002,22003,22004,22005,22006,22007,22008,22009])assert.ok(!indexed.has(id));
 assert.equal(indexed.get(15057).approved,false);
 const swords=PROFILES["rogue-swords"],daggers=PROFILES["rogue-daggers"];
 assert.ok(slotFits(indexed.get(871),"Off Hand",swords));
 assert.ok(slotFits(indexed.get(11684),"Main Hand",swords));
 assert.ok(slotFits(indexed.get(12590),"Off Hand",swords));
 assert.ok(slotFits(indexed.get(18392),"Off Hand",daggers));
 assert.ok(!eligibility(indexed.get(19324),daggers,{...defaults(daggers),rep:3},future));
 assert.ok(!eligibility(indexed.get(14555),daggers,{...defaults(daggers),avoidBoeWorldEpics:true},future));
 for(const profile of [swords,daggers]){
  const weapons=rows.filter(i=>eligibility(i,profile,defaults(profile),future)&&["Main Hand","Off Hand"].some(slot=>slotFits(i,slot,profile)));
  assert.ok(weapons.length>=30,profile.name+" weapon coverage regressed");
 }
});

test("Rogue proc DPS uses landed hits, the selected hand and general-target damage",async()=>{
 const {rogueProcDps}=await import("./rogue-procs.mjs");
 const profile=PROFILES["rogue-daggers"],cfg=defaults(profile);
 const dagger={...item(17713),id:14555,classes:["Rogue"],uniqueGroup:null,name:"Alcor's Sunrazor",weapon:"Dagger",slot:"One-Hand",speed:1.3,stats:{dps:40}};
 const expected=105.5*1.95*(0.8+0.2*1.3)/60;
 assert.ok(Math.abs(rogueProcDps(profile,dagger,"Main Hand",cfg)-expected)<1e-10);
 assert.ok(rogueProcDps(profile,dagger,"Off Hand",cfg)<expected);
 assert.equal(rogueProcDps(profile,dagger,"Main Hand",{...cfg,weaponRawStats:true}),0);
 assert.equal(rogueProcDps(PROFILES["warrior-fury"],dagger,"Main Hand",cfg),0);
 const drain={...dagger,id:10805,speed:2.2};
 assert.ok(Math.abs(rogueProcDps(profile,drain,"Off Hand",cfg)-21*1.8*0.8/60)<1e-10);
 const plain={...dagger,id:990081,name:"Plain dagger",stats:{dps:41}};
 const pool=[plain,dagger];
 const main=profile.slots.indexOf("Main Hand");
 assert.equal(optimize(pool,profile,cfg,future).picks[main]?.id,dagger.id);
 assert.equal(optimize(pool,profile,{...cfg,weaponRawStats:true},future).picks[main]?.id,plain.id);
});

test("Drakeclaw Band suffixes are independent scored and equippable rolls",()=>{
 const base={...item(12640),id:10795,name:"Drakeclaw Band",slot:"Finger",armor:null,stats:{def:4},uniqueGroup:null,tooltip:"Drakeclaw Band\nFinger\n<Random enchantment>\nEquip: Increased Defense +4."};
 const variants=expandRandomAffixes(base);
 assert.equal(variants.length,16);
 assert.equal(new Set(variants.map(i=>i.id)).size,16);
 assert.ok(variants.every(i=>i.baseItemId===10795&&i.id!==10795&&i.stats.def>=4&&eligibility(i,p,f,future)));
 const roll=suffix=>variants.find(i=>i.randomAffix===suffix);
 assert.deepEqual(roll("of the Monkey").stats,{def:4,agi:10,sta:10});
 assert.deepEqual(roll("of the Defender").stats,{def:7,sta:9,sp:5});
 assert.deepEqual(roll("of the Champion").stats,{def:7,str:5,sta:9});
 assert.deepEqual(roll("of Holy Wrath").stats,{def:4,holyPower:21});
 assert.equal(roll("of Power").stats.ap,29);
 assert.ok(score(p,f,[roll("of Power")]).score>score(p,f,[base]).score);
 assert.match(roll("of the Monkey").tooltip,/\+10 Agility\n\+10 Stamina/);
 assert.deepEqual(expandRandomAffixes(roll("of Power")),[roll("of Power")]);
 assert.deepEqual(expandRandomAffixes({...base,approved:false}),[{...base,approved:false}]);
});

test("DEF CAP mode prioritizes 440 Defense for all tank specs while retaining normal scores and locks",()=>{
 for(const tank of Object.values(PROFILES).filter(p=>p.role==="tank")){
  const normal={...defaults(tank),bonusDefense:20},mode={...normal,defenseCapMode:true};
  assert.equal(normal.defenseCapMode,false,tank.name);
  assert.equal(resetGearFilters(mode).defenseCapMode,true,tank.name);
  const make=(id,slot,stats)=>({...item(12640),id,name:"Test "+id,slot,armor:null,uniqueGroup:null,stats});
  const highThreat=make(998501,"Head",{ap:9000,sp:9000}),defHead=make(998502,"Head",{def:70}),overHead=make(998503,"Head",{def:80}),cappedThreat=make(998504,"Head",{def:70,ap:300,sp:300}),defChest=make(998505,"Chest",{def:50});
  const h=tank.slots.indexOf("Head"),c=tank.slots.indexOf("Chest");
  const fixed=tank.slots.map(()=>null);fixed[c]=defChest;
  const usual=optimize([highThreat,defHead,overHead,cappedThreat],tank,normal,future,fixed);
  assert.equal(usual.picks[h].id,highThreat.id);
  const result=optimize([highThreat,defHead,overHead,cappedThreat],tank,mode,future,fixed);
  assert.equal(result.picks[h].id,cappedThreat.id);
  assert.equal(result.picks[c].id,defChest.id);
  assert.equal(defenseTotal(tank,mode,score(tank,mode,result.picks).stats),440);
  const short=optimize([highThreat,{...defHead,stats:{def:40}}],tank,mode,future,fixed);
  assert.equal(short.picks[h].id,defHead.id);
  assert.equal(defenseTotal(tank,mode,score(tank,mode,short.picks).stats),410);
  const a={i:highThreat,...planEquip(highThreat,tank,mode,fixed,h,future)},b={i:defHead,...planEquip(defHead,tank,mode,fixed,h,future)};
  assert.ok(compareCandidates(a,b,tank,mode,false,"Head","score")>0);
 }
 assert.equal(defaults(PROFILES["paladin-ret"]).defenseCapMode,undefined);
});
test("Paladin profiles without a Holy-specific weight score Holy damage as spell power",()=>{
 const holy={...item(12640),stats:{holyPower:21},tooltip:"Equip: Increases damage done by Holy spells and effects by up to 21."};
 const sp={...holy,stats:{sp:21},tooltip:"Equip: +21 Spell Power."};
 const fromTooltip={...holy,stats:{}};
 for(const p of Object.values(PROFILES).filter(p=>p.className==="Paladin"&&p.role!=="healer"&&!Object.hasOwn(p.weights,"holyPower"))){
  for(const f of [defaults(p),{...defaults(p),customWeights:{sp:7}}, {...defaults(p),customWeights:{sp:0}}]){
   const expected=score(p,f,[sp]).score;
   assert.equal(score(p,f,[holy]).score,expected);
   assert.equal(score(p,f,[fromTooltip]).score,expected);
   assert.equal(referenceDamage(p,f,[holy]),referenceDamage(p,f,[sp]));
  }
 }
});

test("WoWSims enchant import supports both stat layouts and preserves the engine format",()=>{
 const stats=[0,0,0,0,8,8],pseudoStats=[0,0,0,0,1];
 const row={effectId:2544,name:"Arcanum of Focus",type:1,phase:1};
 const legacy={...row,stats,pseudoStats};
 const modern={...row,unitStats:{stats,pseudoStats}};
 const [first,second]=plannerEnchantData({zones:[],enchants:[legacy,modern]},{},{});
 assert.deepEqual(first,second);
 assert.deepEqual(second.stats,{4:8,5:8});
 assert.deepEqual(second.pseudoStats,{4:1});
 assert.deepEqual(simEnchantData({enchants:[legacy,modern]}),[
  {effectId:2544,name:"Arcanum of Focus",type:1,stats,pseudoStats},
  {effectId:2544,name:"Arcanum of Focus",type:1,unitStats:{stats,pseudoStats}}
 ]);
});

test("Permanent enchants fit the correct items and affect gear ranking and export",async()=>{
 const rows=JSON.parse(gunzipSync(readFileSync(new URL("./guide-snapshot.json.gz",import.meta.url))));
 const byId=new Map(rows.map(item=>[item.id,item]));
 const warrior=PROFILES["warrior-fury"],f=defaults(warrior),hunter=PROFILES["hunter-bm"],mage=PROFILES["mage-fire"];
 const head=byId.get(12640),oneHand=byId.get(12791),twoHand=byId.get(12592),shield=byId.get(1168),bow=byId.get(18323);
 assert.equal(enchantLabel(selectedEnchant(head,warrior,2544)),"Arcanum of Focus · Healing and Spell Damage +8");
 assert.equal(enchantLabel(selectedEnchant(head,warrior,2545)),"Arcanum of Protection · Dodge +1%");
 assert.equal(enchantLabel(selectedEnchant(oneHand,warrior,1900)),"Enchant Weapon - Crusader");
 assert.equal(selectedEnchant(head,mage,2583),undefined);
 assert.equal(selectedEnchant(oneHand,warrior,34),undefined);
 assert.ok(selectedEnchant(twoHand,warrior,34));
 assert.ok(selectedEnchant(shield,warrior,66));
 assert.equal(selectedEnchant(shield,warrior,1900),undefined);
 assert.ok(selectedEnchant(bow,hunter,8720));
 assert.equal(enchantOptions({slot:"Ranged",weapon:"Wand"},mage).length,0);
 assert.ok(selectedEnchant({slot:"Off Hand",weapon:"Held In Off-hand"},mage,7659));
 assert.equal(selectedEnchant(shield,mage,7659),undefined);

 const main=warrior.slots.indexOf("Main Hand"),headSlot=warrior.slots.indexOf("Head");
 const picks=warrior.slots.map((_,index)=>index===headSlot?head:index===main?oneHand:null);
 const enchants=warrior.slots.map((_,index)=>index===headSlot?2544:index===main?1897:null);
 const settings={...f,enchants},plain=score(warrior,f,picks),rated=score(warrior,settings,picks);
 assert.equal(rated.stats.sp-(plain.stats.sp??0),8);
 assert.ok(Math.abs(rated.stats.dps-plain.stats.dps-5/oneHand.speed)<1e-8);
 assert.ok(rated.score>plain.score);
 assert.equal(planEquip(oneHand,warrior,settings,[head],main,future).picks[main].id,oneHand.id);
 const optimized=optimize([head,oneHand],warrior,settings,future);
 assert.ok(Math.abs(optimized.score-score(warrior,settings,optimized.picks).score)<1e-8);
 const json=JSON.parse(wowSimsExport(warrior,picks,null,enchants));
 assert.equal(json.player.equipment.items[0].enchant,2544);
 assert.equal(json.player.equipment.items[14].enchant,1897);
 const link=new URL(await wowSimsLink("warrior-fury",warrior,picks,null,enchants));
 const encoded=inflateSync(Buffer.from(decodeURIComponent(link.hash.slice(1)),"base64"));
 assert.ok(encoded.includes(Buffer.from([24,233,14]))); // ItemSpec field 3 holds enchant effect ID 1897.
 const saved=readSharedBuild(new URL(buildLink("https://gear-monkey.github.io/",{settings,picks:picks.map(item=>item?.id??null)})).hash);
 assert.deepEqual(savedEnchants(saved.settings.enchants,warrior.slots.length),enchants);
 assert.deepEqual(savedEnchants([999999,"2583",2583],3),[null,null,2583]);
 assert.deepEqual(resetGearFilters(settings).enchants,enchants);
 const healer=PROFILES["priest-holy"],staff=byId.get(19101),staffSlot=healer.slots.indexOf("Main Hand");
 const healGear=healer.slots.map((_,index)=>index===staffSlot?staff:null);
 const healSettings=defaults(healer),enchantedHeal={...healSettings,enchants:healer.slots.map((_,index)=>index===staffSlot?2504:null)};
 assert.equal(score(healer,enchantedHeal,healGear).healing-score(healer,healSettings,healGear).healing,30);
});

test("Enchant selection excludes later-stage and quest-only effects and keeps reviewed live recipes",()=>{
 const warrior=PROFILES["warrior-fury"],hunter=PROFILES["hunter-bm"],mage=PROFILES["mage-fire"];
 const weapon={slot:"Main Hand",weapon:"Sword"},head={slot:"Head"},hands={slot:"Hands"},bow={slot:"Ranged",weapon:"Bow"};
 for(const [item,profile,id] of [[head,warrior,2583],[weapon,warrior,7940],[weapon,warrior,8726],[hands,mage,2614],[bow,hunter,2523]]){
  assert.equal(selectedEnchant(item,profile,id),undefined);
  assert.ok(!enchantOptions(item,profile).some(enchant=>enchant.effectId===id));
 }
 assert.equal(selectedEnchant(weapon,warrior,2505).evidence,"https://www.wowhead.com/forever/item=18260");
 assert.equal(selectedEnchant(weapon,warrior,2443).evidence,"https://www.wowhead.com/forever/item=17725");
 assert.ok(selectedEnchant(bow,hunter,8720));
 assert.ok(enchantOptions(weapon,warrior).every(enchant=>enchant.icon));
});

test("Enchant order uses set EP, current weights and hand-specific proc estimates",()=>{
 const fury=PROFILES["warrior-fury"],settings=defaults(fury);
 const blade={id:990137,name:"Test blade",slot:"One-Hand",weapon:"Sword",speed:2.6,stats:{ap:30,dps:45}};
 const main=fury.slots.indexOf("Main Hand"),off=fury.slots.indexOf("Off Hand"),gear=fury.slots.map((_,i)=>i===main||i===off?blade:null);
 const options=enchantOptions(blade,fury);
 const mainRank=rankEnchantOptions(fury,settings,gear,main,options),offRank=rankEnchantOptions(fury,settings,gear,off,options);
 const effect=(list,id)=>list.find(entry=>entry.enchant.effectId===id);
 assert.equal(mainRank[0].enchant.effectId,1900);
 assert.ok(effect(mainRank,1900).ep>effect(offRank,1900).ep);
 assert.ok(effect(mainRank,1900).effect.guide.includes("/warrior/fury/"));
 assert.equal(effect(mainRank,912).ep,0);
 const againstDemon=rankEnchantOptions(fury,{...settings,enchantEnemyType:"MobTypeDemon"},gear,main,options);
 assert.ok(effect(againstDemon,912).ep>0);
 assert.ok(mainRank.every((entry,index)=>index===0||entry.ep<=mainRank[index-1].ep));

 const prot=PROFILES["warrior-prot"],tank=defaults(prot),wrist=prot.slots.indexOf("Wrist");
 const bracer={id:990138,name:"Test bracer",slot:"Wrist",stats:{}};
 const armor=prot.slots.map((slot,i)=>i===wrist?bracer:null);
 const deflection=enchantOptions(bracer,prot).filter(row=>row.effectId===8214);
 const beforeCap=rankEnchantOptions(prot,tank,armor,wrist,deflection)[0].ep;
 armor[prot.slots.indexOf("Chest")]={id:990139,name:"Defense chest",slot:"Chest",stats:{def:defenseGearTarget(prot,tank)}};
 const atCap=rankEnchantOptions(prot,tank,armor,wrist,deflection)[0].ep;
 assert.ok(beforeCap>atCap);

 const druid=PROFILES["druid-resto"],healer=defaults(druid),staffSlot=druid.slots.indexOf("Main Hand");
 const staff={...blade,slot:"Two-Hand",weapon:"Staff",stats:{spirit:200}};
 const equipped=druid.slots.map((_,i)=>i===staffSlot?staff:null);
 const insight=enchantOptions(staff,druid).filter(row=>row.effectId===8216);
 const recommended=rankEnchantOptions(druid,healer,equipped,staffSlot,insight)[0];
 assert.ok(recommended.effect.points>0&&recommended.effect.guide.includes("/druid/restoration/"));
 assert.equal(rankEnchantOptions(druid,{...healer,customWeights:{spirit:0}},equipped,staffSlot,insight)[0].ep,0);
});

test("WoWSims gear export uses canonical slots and game IDs with verified random suffixes",()=>{
 const p=PROFILES["paladin-ret"],picks=p.slots.map(()=>null);
 picks[0]={id:12640};picks[10]={id:1000001079503,baseItemId:10795,randomAffix:"of the Monkey"};
 picks[11]={id:1000001079516,baseItemId:10795,randomAffix:"of the Defender"};
 picks[14]={id:12592};picks[16]={id:23203};
 const result=JSON.parse(wowSimsExport(p,picks));
 assert.deepEqual(Object.keys(result.player),["equipment"]);
 const items=result.player.equipment.items;
 assert.equal(items.length,17);
 assert.deepEqual(items[0],{id:12640});assert.deepEqual(items[1],{});
 assert.deepEqual(items[10],{id:10795,randomSuffix:13014});
 assert.deepEqual(items[11],{id:10795,randomSuffix:13027});
 assert.deepEqual(items[14],{id:12592});assert.deepEqual(items[15],{});
 assert.deepEqual(items[16],{id:23203});
 for(const profile of Object.values(PROFILES)){
  const gear=profile.slots.map((_,j)=>({id:100+j}));
  const exported=JSON.parse(wowSimsExport(profile,gear)).player.equipment.items;
  assert.deepEqual(exported,gear);
 }
 assert.throws(()=>wowSimsExport(p,picks,[12640,123]),/not loaded/);
 assert.throws(()=>wowSimsExport(p,[]),/Equip at least one/);
 assert.throws(()=>wowSimsExport(p,[{id:1000000000000}]),/valid WoWSims item ID/);
 assert.throws(()=>wowSimsExport(p,[{id:1000000000000,baseItemId:10795,randomAffix:"of Unknown"}]),/verified WoWSims random suffix ID/);
});

test("Open in WoWSims includes the current set in a gear-only import link",async()=>{
 const picks=p.slots.map(()=>null);
 picks[0]={id:12640};
 picks[10]={baseItemId:10795,randomAffix:"of the Monkey"};
 picks[11]={baseItemId:10795,randomAffix:"of the Defender"};
 picks[14]={id:12592};
 picks[16]={id:23203};
 const url=new URL(await wowSimsLink("paladin-ret",p,picks));
 assert.equal(url.origin,"https://www.wowsims.com");
 assert.equal(url.pathname,"/forever/paladin/retribution/");
 assert.equal(url.search,"?i=g");
 // Fixture decoded with the official wowsimcli decodelink.
 assert.equal(inflateSync(Buffer.from(url.hash.slice(1),"base64")).toString("hex"),
  "78041a3fb0030410021a380a0308e0620a000a000a000a000a000a000a000a000a000a0608ab5410d6650a0608ab5410e3650a000a000a0308b0620a000a0408a3b501");
 assert.throws(()=>wowSimsLink("paladin-ret",p,[]),/Equip at least one/);
 assert.throws(()=>wowSimsLink("paladin-ret",p,picks,[12640,123]),/not loaded/);
 const urls=await Promise.all(Object.entries(PROFILES).map(async([id,profile])=>
  new URL(await wowSimsLink(id,profile,[{id:12640}])).pathname));
 assert.equal(new Set(urls).size,18);
});

test("WoWSims recovers a missing worker with the current release and preserves the active set",async t=>{
 const input={preset:"paladin-ret",items:[{id:12592}]},result={metrics:[["DPS",400,30]]};
 const workers=[];
 const script=["missing",{running:true},{result},{error:"This WoWSims build is missing: an item."},
  {error:"Could not load the WoWSims engine (HTTP 404).",startup:true}];
 const oldWorker=Object.getOwnPropertyDescriptor(globalThis,"Worker");
 Object.defineProperty(globalThis,"Worker",{configurable:true,value:class {
  constructor(url){this.url=url;workers.push(this);}
  postMessage(data){
   assert.deepEqual(data,input);
   queueMicrotask(()=>{
    const reply=script.shift();
    if(reply==="missing")this.onerror({preventDefault(){}});
    else{
     this.onmessage({data:reply});
     if(reply.running)this.onmessage({data:script.shift()});
    }
   });
  }
  terminate(){this.terminated=true;}
 }});
 t.after(()=>{
  if(oldWorker)Object.defineProperty(globalThis,"Worker",oldWorker);
  else delete globalThis.Worker;
 });
 const controller=new AbortController();
 const events=[];
 const options={signal:controller.signal,onRunning:()=>events.push("running"),onRetry:()=>events.push("retry")};
 assert.deepEqual(await runSetSimulation(input,options),result);
 assert.deepEqual(events,["retry","running"]);
 assert.equal(workers[0].url.search,"");
 assert.match(workers[1].url.pathname,/\/simulation-worker\.mjs$/);
 assert.ok(workers[1].url.searchParams.has("retry"));
 await assert.rejects(runSetSimulation(input,options),/missing: an item/);
 assert.equal(workers.length,3);
 assert.equal(workers[2].url.href,workers[1].url.href);
 await assert.rejects(runSetSimulation(input,{...options,onRetry:()=>controller.abort()}),{name:"AbortError"});
 assert.equal(workers.length,4);
 assert.ok(workers.every(worker=>worker.terminated));
});

test("Identical WoWSims runs reuse a completed precision result in the browser session",async t=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,"Worker");
 const input={preset:"warrior-fury",role:"dps",race:"RaceOrc",items:[{id:12592}]};
 const result={iterations:12_400,precision:{errorPct:0.099,targetErrorPct:0.1,reachedTarget:true}};
 let workers=0;
 Object.defineProperty(globalThis,"Worker",{configurable:true,value:class {
  constructor(){workers++;}
  postMessage(){queueMicrotask(()=>this.onmessage({data:{result}}));}
  terminate(){}
 }});
 t.after(()=>{
  if(original)Object.defineProperty(globalThis,"Worker",original);
  else delete globalThis.Worker;
 });
 const options={signal:new AbortController().signal};
 assert.deepEqual(await runSetSimulation(input,options),result);
 assert.deepEqual(await runSetSimulation({...input,names:{12592:"Different display name"}},options),{...result,cached:true});
 assert.equal(workers,1);
 assert.deepEqual(await runSetSimulation({...input,items:[{id:13059}]},options),result);
 assert.equal(workers,2);
});

test("An exact WoWSims result survives reopening the planner and is isolated by simulator build and gear",async()=>{
 const data=new Map();
 const store={open:async()=>({
  match:async key=>data.get(key)?.clone(),put:async(key,response)=>data.set(key,response),
  keys:async()=>[...data.keys()],delete:async key=>data.delete(key)
 })};
 const base="https://gear-monkey.test/__gm_sim_result";
 const result={cacheBuild:"build-a",version:"v1.0.81",iterations:1500,metrics:[["DPS",500,30]],precision:{errorPct:0.099}};
 await simulationResultCache(store,base).write("build-a","gear-a",result);
 const reopened=simulationResultCache(store,base);
 assert.deepEqual(await reopened.read("build-a","gear-a"),result);
 assert.equal(await reopened.read("build-a","gear-b"),null);
 assert.equal(await reopened.read("build-b","gear-a"),null);
});

test("WoWSims precision stops between the iteration floor and cap and combines rounds in seed order",async()=>{
 const request={simOptions:{iterations:4000,precision:{targetErrorPct:0.1,metric:"PrecisionMetricDps"}}};
 const completed=[];
 const simulate=async(offset,iterations)=>{
  if(offset===0)await new Promise(resolve=>setImmediate(resolve));
  return {iterations,duration:180,metrics:{dps:{n:iterations,avg:100,sumSq:iterations*(100**2+1)}}};
 };
 const result=await runPrecisionBlocks(request,[simulate,simulate,simulate],progress=>completed.push([progress.iterations,progress.averageDps]));
 assert.equal(result.iterationsDone,1000);
 assert.ok(result.errorPct<0.1);
 assert.deepEqual(completed,[[100,100],[300,100],[600,100],[900,100]]);
 request.simOptions.precision.targetErrorPct=0.01;
 const capped=await runPrecisionBlocks(request,[simulate,simulate,simulate]);
 assert.equal(capped.iterationsDone,4000);
 assert.ok(capped.errorPct>0.01);
});

test("Advanced WoWSims choices are saved per set and presets are scoped to a spec",()=>{
 const library=setLibrary(null),build={settings:{profile:"paladin-ret"},picks:[]};
 const first=library.create(build,"First"),second=library.create(build,"Second");
 const options={duration:24,variation:4,count:2,enemyType:"MobTypeUndead"};
 assert.equal(library.saveSimOptions("paladin-ret",first,"paladin-ret",options),true);
 assert.deepEqual(library.simOptions(first,"paladin-ret"),options);
 assert.equal(library.simOptions(second,"paladin-ret"),undefined);
 assert.deepEqual(library.saveSimPreset("paladin-ret","Undead",options),{name:"Undead",options});
 assert.deepEqual(library.simPresets("paladin-prot"),[]);
 assert.equal(library.simPresets("paladin-ret").length,1);
 library.remove("paladin-ret",first);
 assert.equal(library.simOptions(first,"paladin-ret"),undefined);
 assert.equal(library.saveSimOptions("paladin-ret",first,"paladin-ret",options),false);
});

test("The inline WoWSims engine uses the active gear and produces real damage, tank and healing results",async()=>{
 const asset=(name,ext)=>gunzipSync(readFileSync(new URL("./assets/wowsims/"+name+"-"+simulationVersion+ext+".gz",import.meta.url)));
 const presets=JSON.parse(gunzipSync(readFileSync(new URL("./assets/wowsims/sim-presets.json.gz",import.meta.url))));
 const database=JSON.parse(asset("sim-data",".json"));
 const editor=JSON.parse(asset("sim-advanced",".json"));
 for(const id of Object.keys(PROFILES))if(id!=="druid-resto")assert.ok(presets[id],id);
 for(const [id,preset] of Object.entries(presets)){
  const defaults=defaultSimConfig(preset),trees=editor.talents[id.split("-")[0]];
  assert.equal(simTalentIssue(trees,defaults.talents),"",id);
  assert.ok(trees.every(tree=>tree.talents.every(talent=>[0,1,2,3].includes(talent.col)&&editor.spellIcons[talent.spellId]&&
   talent.effects.length===talent.max&&talent.effects.every(Boolean))),id);
  assert.equal(rotationSchemaIssue(editor.apl,defaults.rotation),"",id);
  assert.doesNotThrow(()=>checkSimRotation(defaults.rotation),id);
  const comparison=comparisonSettings({preset:id,race:preset.raid.parties[0].players[0].race,items:[{id:12640}],front:true},presets,editor.consumables);
  assert.equal(comparison.player.inFrontOfTarget,true,id);
  assert.ok(encodeSimSettings(editor.comparison,comparison).length>100,id);
 }
 assert.equal(simPresetId({profile:"warrior-fury",twoHandMode:true}),"warrior-fury-2h");
 assert.notEqual(defaultSimConfig(presets["warrior-fury"]).talents,defaultSimConfig(presets["warrior-fury-2h"]).talents);
 assert.notDeepEqual(defaultSimConfig(presets["warrior-fury"]).rotation,defaultSimConfig(presets["warrior-fury-2h"]).rotation);
 for(const id of ["warrior-fury","warrior-arms","warrior-prot","rogue-daggers","rogue-swords","rogue-sub","druid-feral-cat","druid-feral-bear"]){
  assert.ok(defaultSimConfig(presets[id]).consumables.flaskId,id);
 }
 const compareUrl=new URL(await simulationComparisonLink({preset:"warrior-fury-2h",race:"RaceHuman",items:[{id:12592}]},"Warrior",presets,editor.comparison));
 assert.equal(compareUrl.pathname,"/forever/warrior/dps/");
 assert.equal(compareUrl.searchParams.get("i"),"gtrcmxe");
 const balance=comparisonSettings({preset:"druid-balance",race:"RaceTauren",items:[]},presets,editor.consumables);
 assert.ok(balance.player.consumables.conjuredItems.includes(20520));
 const knownTrinkets=new Set(editor.onUseTrinkets);
 const trinketIds=database.items.filter(item=>item.type===12&&item.itemEffects?.some(effect=>effect.onUse)).map(item=>item.id);
 assert.deepEqual(knownTrinkets,new Set(trinketIds));
 const bear=presets["druid-feral-bear"],bearOptions=defaultSimConfig(bear);
 const bearInput={preset:"druid-feral-bear",race:"RaceTauren",custom:bearOptions,items:Array.from({length:17},(_,index)=>index===12?{id:13965}:{})};
 const bearRequest=simulationRequest(bearInput,presets,database,100);
 const imported=comparisonSettings(bearInput,presets,editor.consumables,knownTrinkets);
 const trinketAction={action:{castSpell:{spellId:{itemId:13965}}}};
 assert.deepEqual(imported.player.rotation,bearRequest.raid.parties[0].players[0].rotation);
 assert.deepEqual(imported.player.rotation.priorityList[0],trinketAction);
 assert.notDeepEqual(bearOptions.rotation.priorityList[0],trinketAction);
 const bearCustom={...bearOptions,rotation:{...bearOptions.rotation,priorityList:bearOptions.rotation.priorityList.slice(1)}};
 const customized=comparisonSettings({...bearInput,custom:bearCustom},presets,editor.consumables,knownTrinkets);
 assert.deepEqual(customized.player.rotation,bearCustom.rotation);
 const invalid={type:"TypeAPL",priorityList:[{action:{castSpell:{spellId:{spellId:10314}},wait:{}}}]};
 assert.match(rotationSchemaIssue(editor.apl,invalid),/one action/);
 assert.throws(()=>checkSimRotation({type:"TypeAPL",priorityList:[{action:{}}]}),/enabled rotation entry/);
 const foodField=simConsumeFields.find(([key])=>key==="foodId");
 assert.ok(simConsumeOptions(editor.consumables,foodField,2).some(item=>item.id===13933&&editor.itemIcons[item.id]));
 const extrasField=simConsumeFields.find(([key])=>key==="extraIds");
 assert.ok(simConsumeOptions(editor.consumables,extrasField,2).some(item=>item.id===12460&&/40/.test(item.tooltip.effects[0].text)));
 assert.match(editor.consumables.find(item=>item.id===13444).tooltip.effects[0].text,/1350 to 2250 mana/);
 assert.deepEqual([12662,20520,9421,8008,7676].map(id=>editor.consumables.find(item=>item.id===id).sharedCooldown),
  Array.from({length:5},()=>({category:1153,ms:120000})));
 assert.deepEqual(editor.consumables.find(item=>item.id===13444).sharedCooldown,{category:4,ms:120000});
 const explosives=simConsumeFields.find(([key])=>key==="sideExplosives");
 assert.ok(simConsumeOptions(editor.consumables,explosives,2).some(item=>item.id===10646));
 assert.ok(!simConsumeOptions(editor.consumables,extrasField,2).some(item=>item.id===10646));
 assert.ok(editor.auras.raidBuffs.find(aura=>aura.field==="arcaneIntellect").variants[0].icon);
 assert.equal(editor.auras.debuffs.find(aura=>aura.field==="punctureArmor").variants.length,3);
 const maelstrom=editor.talents.shaman.flatMap(tree=>tree.talents).find(talent=>talent.name==="Maelstrom Weapon");
 assert.match(tooltipText(maelstrom.weaponEffects[0],maelstrom.spellId,1,3),/30% chance/);
 const compareConsumes=(ids,key,order)=>orderSimConsumables(ids.map(id=>editor.consumables.find(item=>item.id===id)),key,order).map(item=>item.id);
 const casterOrder={weights:{sp:1,hit:3},resource:"mana",channel:"spell",enemyType:"MobTypeElemental",enemyLevel:63};
 assert.deepEqual(compareConsumes([2455,13444,13443],"resourcePotId",casterOrder),[13444,13443,2455]);
 assert.deepEqual(compareConsumes([20744,20750],"mhImbueId",casterOrder),[20750,20744]);
 const mongoose=editor.consumables.find(item=>item.id===13452);
 assert.equal(mongoose.power.stats[1],25);
 assert.equal(mongoose.power.pseudo[14],2);
 assert.equal(editor.consumables.find(item=>item.id===20744).power.stats[5],8);
 assert.deepEqual(compareConsumes([15993,18588],"explosiveId",casterOrder),[18588,15993]);
 assert.deepEqual(compareConsumes([15993,18588],"explosiveId",{...casterOrder,enemyLevel:60}),[15993,18588]);
 assert.ok(presets["rogue-sub"]);
 assert.throws(()=>simulationInput(defaults(PROFILES["druid-resto"]),PROFILES["druid-resto"],[]),/healing simulator is unavailable/);
 assert.throws(()=>simulationInput(defaults(p),p,[]),/Equip at least one/);
 assert.throws(()=>simulationInput(defaults(p),p,[{id:12640}],[12640,123]),/not loaded/);
 const absent=simulationInput(defaults(p),p,[{id:123456789,name:"Unmodeled Helm"}]);
 assert.throws(()=>simulationRequest(absent,presets,database),/Unmodeled Helm/);

 await import("./assets/wowsims/wasm_exec-"+simulationVersion+".js");
 const go=new globalThis.Go(),ready=Promise.withResolvers();
 globalThis.wasmready=ready.resolve;
 const {instance}=await WebAssembly.instantiate(asset("engine",".wasm"),go.importObject);
 void go.run(instance);
 await ready.promise;
 for(const [id,gear,metric] of [
  ["paladin-ret",[[7,272404],[14,12592]],"DPS"],
  ["warrior-prot",[[7,272403],[14,17075],[15,1168]],"TPS"],
  ["priest-holy",[[11,272407]],"HPS"]
 ]){
  const profile=PROFILES[id],picks=profile.slots.map(()=>null);
  for(const [j,itemId] of gear)picks[j]={id:itemId};
  if(id==="paladin-ret")picks[10]={baseItemId:10795,randomAffix:"of the Eagle"};
  const input=simulationInput(defaults(profile),profile,picks),request=simulationRequest(input,presets,database,12);
  assert.deepEqual(request.raid.parties[0].players[0].equipment.items,input.items);
  assert.equal(request.raid.parties[0].players[0].race,"RaceHuman");
  if(id==="paladin-ret")assert.ok(request.raid.parties[0].players[0].database.randomSuffixes.some(r=>r.id===13012));
  const result=JSON.parse(globalThis.raidSimJson(JSON.stringify(request)));
  const summary=simulationSummary(result,request,profile.role);
  assert.equal(summary.metrics[0][0],metric);
  assert.ok(summary.metrics[0][1]>0,id);
  if(profile.role!=="healer"){
   const damage=summary.metrics.find(([label])=>label==="DPS");
   const player=result.raidMetrics.parties[0].players[0];
   assert.ok(damage[2]>0,id);
   assert.equal(damage[1],player.dps.avg,id);
   assert.equal(damage[2],player.dps.stdev,id);
  }
 }
 const crusaderInput={preset:"warrior-fury-2h",race:"RaceHuman",role:"dps",names:{12592:"Blackblade of Shahram"},
  items:Array.from({length:17},(_,index)=>index===14?{id:12592,enchant:1900}:{})};
 const crusaderRequest=simulationRequest(crusaderInput,presets,database,30);
 const enchantedPlayer=crusaderRequest.raid.parties[0].players[0];
 assert.equal(enchantedPlayer.equipment.items[14].enchant,1900);
 assert.ok(enchantedPlayer.database.enchants.some(enchant=>enchant.effectId===1900));
 const unenchanted=structuredClone(crusaderRequest);
 delete unenchanted.raid.parties[0].players[0].equipment.items[14].enchant;
 const run=request=>simulationSummary(JSON.parse(globalThis.raidSimJson(JSON.stringify(request))),request,"dps");
 assert.notEqual(run(crusaderRequest).metrics[0][1],run(unenchanted).metrics[0][1]);
 const comparableGear=p.slots.map(()=>null);
 comparableGear[7]={id:272404};
 comparableGear[14]={id:12592};
 const input=simulationInput(defaults(p),p,comparableGear);
 const request=simulationRequest(input,presets,database);
 assert.deepEqual(request.simOptions.precision,{targetErrorPct:0.1,metric:"PrecisionMetricDps"});
 assert.equal(request.simOptions.iterations,100000);
 request.simOptions.iterations=1200;
 request.simOptions.precision.targetErrorPct=2;
 const simulate=current=>JSON.parse(globalThis.raidSimJson(JSON.stringify(current)));
 const block=async(offset,iterations)=>simulationBlock(request,offset,iterations,simulate);
 const parallel=simulationSummary(await runPrecisionBlocks(request,[block,block]),request,input.role);
 const native=simulationSummary(simulate(request),request,input.role);
 assert.equal(parallel.iterations,1000);
 assert.equal(parallel.iterations,native.iterations);
 assert.ok(Math.abs(parallel.metrics[0][1]-native.metrics[0][1])<1e-8);
 assert.ok(Math.abs(parallel.metrics[0][2]-native.metrics[0][2])<1e-8);
 assert.ok(Math.abs(parallel.precision.errorPct-native.precision.errorPct)<1e-8);
 const custom=defaultSimConfig(presets["paladin-ret"]);
 Object.assign(custom,{duration:24,variation:4,count:2,enemyType:"MobTypeUndead",enemyLevel:61});
 custom.consumables={foodId:13933,flaskId:13510};
 custom.talents=custom.talents.slice(0,-1);
 custom.rotation.priorityList.reverse();
 custom.raidBuffs={arcaneIntellect:false,powerWordFortitude:true};
 custom.partyBuffs={manaSpringTotem:"TristateEffectImproved"};
 custom.playerBuffs={greaterBlessingOfKings:true,greaterBlessingOfMight:2};
 custom.debuffs={sunderArmor:true,judgementOfTheCrusader:"TristateEffectRegular",armorShatter:true,punctureArmor:3};
 const {enemyLevel,raidBuffs,partyBuffs,playerBuffs,debuffs,...legacy}=custom;
 const prior=simulationRequest({...input,custom:legacy},presets,database,1);
 assert.equal(prior.encounter.targets[0].level,63);
 assert.deepEqual(prior.raid.debuffs,presets["paladin-ret"].raid.debuffs);
 assert.throws(()=>simulationRequest({...input,custom:{...custom,enemyLevel:64}},presets,database,1),/mob level/);
 const modified=simulationRequest({...input,custom},presets,database,1);
 assert.equal(modified.encounter.duration,24);
 assert.equal(modified.encounter.durationVariation,4);
 assert.deepEqual(modified.encounter.targets.map(target=>target.mobType),["MobTypeUndead","MobTypeUndead"]);
 assert.deepEqual(modified.encounter.targets.map(target=>[target.level,target.stats[27]]),[[61,3622],[61,3622]]);
 assert.deepEqual(modified.raid.buffs,raidBuffs);
 assert.deepEqual(modified.raid.parties[0].buffs,partyBuffs);
 assert.deepEqual(modified.raid.debuffs,debuffs);
 const player=modified.raid.parties[0].players[0];
 assert.deepEqual(player.buffs,playerBuffs);
 assert.ok([12798,13204,13286,9485].every(id=>player.database.items.some(item=>item.id===id)));
 assert.ok([12798,13204,13286,9485].every(id=>player.equipment.items.every(item=>item.id!==id)));
 assert.equal(player.consumables.foodId,13933);
 assert.equal(player.talentsString,custom.talents);
 assert.deepEqual(player.rotation,custom.rotation);
 modified.simOptions.debug=true;
 const actual=simulate(modified),summary=simulationSummary(actual,modified,input.role);
 assert.ok(summary.duration>=20&&summary.duration<=28);
 assert.ok(summary.details.damage.length&&summary.details.casts.length&&summary.details.buffs.length);
 const totalDamage=summary.details.damage.reduce((sum,row)=>sum+row.values[0],0);
 assert.ok(Math.abs(totalDamage-summary.metrics[0][1]*summary.duration)<1e-6);
 assert.equal(new Set(summary.details.debuffs.map(row=>row.unit)).size,2);
 assert.ok(simTimeline(actual.logs).length>0);
});

test("reusing the current set baseline preserves candidate plans and scores",()=>{
 for(const p of Object.values(PROFILES)){
  const f=defaults(p),gear=p.slots.map(()=>null);
  const candidates=[...SEED,...FURY_SEED].filter(i=>eligibility(i,p,f,future)).slice(0,12);
  if(candidates.length)gear[p.slots.indexOf(gearSlot(candidates[0],p))]=candidates[0];
  const baseline=score(p,f,gear);
  for(const i of candidates)assert.deepEqual(planEquip(i,p,f,gear,null,future,[],baseline),planEquip(i,p,f,gear,null,future,[]),p.name+" "+i.name);
 }
});

test("catalog disk cache is isolated by profile and handles unavailable storage",async()=>{
 const {catalogCache}=await import("./performance.mjs");
 const rows=new Map(),store={open:async()=>({match:async k=>rows.get(k)?.clone(),put:async(k,v)=>rows.set(k,v)})};
 const cache=catalogCache(store),data={version:"Forever",items:[{id:1}]};
 await cache.write("paladin-ret",data);
 assert.deepEqual(await cache.read("paladin-ret"),data);
 assert.equal(await cache.read("warrior-prot"),null);
 const denied=catalogCache({open:async()=>{throw Error("denied")}});
 await denied.write("paladin-ret",data);assert.equal(await denied.read("paladin-ret"),null);
});
test("Autofill worker returns optimizer results and falls back without Worker support",async()=>{
 const {runAutofill}=await import("./performance.mjs");
 let terminated=false;
 class FakeWorker{
  postMessage(payload){queueMicrotask(()=>this.onmessage({data:{result:payload}}));}
  terminate(){terminated=true;}
 }
 const payload={picks:[{id:1}]};
 assert.deepEqual(await runAutofill(payload,()=>null,FakeWorker),payload);
 assert.equal(terminated,true);
 assert.equal(await runAutofill(payload,()=>42,null),42);
});
test("Autofill recovers from a worker load failure exactly once",async()=>{
 const {runAutofill}=await import("./performance.mjs");
 let calls=0,terminations=0;
 class FailedWorker{
  postMessage(){
   queueMicrotask(()=>{
    this.onerror({preventDefault(){}});
    this.onmessageerror({});
   });
  }
  terminate(){terminations++;}
 }
 assert.equal(await runAutofill({},()=>{calls++;return "local result";},FailedWorker),"local result");
 assert.equal(calls,1);
 assert.equal(terminations,1);
});

test("new healer specs score healing and mana without hit or double counting spell power",()=>{
 for(const id of ["paladin-holy","shaman-resto"]){
  const p=PROFILES[id],f=defaults(p),gear=p.slots.map(()=>null);
  const base={...item(12640),slot:"Head",armor:null,stats:{healing:50,sp:20,hit:5,exp:4}};
  gear[0]=base;
  assert.equal(score(p,f,gear).score,50);
  gear[0]={...base,stats:{sp:50}};
  assert.equal(score(p,f,gear).score,50);
  const set=["Shoulder","Chest","Hands","Legs"].map(slot=>({slot,tierOne:true,tooltipSetId:id==="paladin-holy"?"2107":"2109",stats:{}}));
  assert.equal(score(p,f,[base,gear[0],...set.slice(0,3)]).healing,100);
  assert.equal(score(p,f,[base,gear[0],...set]).healing,126);
  assert.equal(hitModeCap(f,p),0);
  assert.equal(referenceDamage(p,f,gear),0);
 }
});
test("Survival uses a valid talent preset and melee DPS rather than ranged DPS",()=>{
 const p=PROFILES["hunter-surv"],f=defaults(p);
 assert.equal(spentRanks(f.hunterTalents),51);assert.ok(validHunterRanks(f.hunterTalents));
 const gear=p.slots.map(()=>null),main=p.slots.indexOf("Main Hand"),ranged=p.slots.indexOf("Ranged");
 gear[main]={...item(12640),slot:"Two-Hand",weapon:"Axe",stats:{dps:50}};
 const base=score(p,f,gear).score;
 gear[ranged]={...item(12640),slot:"Ranged",weapon:"Bow",stats:{dps:100}};
 assert.equal(score(p,f,gear).score,base);assert.ok(referenceDamage(p,f,gear)>0);
});
test("Daggers mode changes poison-hit scoring and survives filter reset",()=>{
 const p=PROFILES["rogue-daggers"],f=defaults(p);
 assert.equal(f.rogueMode,"ass");
 assert.ok(hitValue(p,f,14)>hitValue(p,{...f,rogueMode:"sub"},14));
 assert.equal(resetGearFilters({...f,rogueMode:"sub"}).rogueMode,"sub");
 const customWeights={crit:32,haste:32,overcapHit:30};
 assert.deepEqual(resetGearFilters({...f,rogueMode:"sub",customWeights}).customWeights,customWeights);
});

test("Holy damage does not incorrectly count as healing for a healer",()=>{const p=PROFILES["paladin-holy"],f=defaults(p);assert.equal(score(p,f,[{...item(12640),stats:{holyPower:20}}]).score,0);});

test("December discoveries preserve raid gating and boss names in the merged catalog",()=>{
 const rows=mergeReviewedDiscoveries([]);assert.ok(rows.length>=150);
 const twin=rows.find(i=>i.name==="Twin Fang Mantle");assert.ok(twin.approved);assert.equal(twin.routes[0].boss,"Khalith the Dreadspinner");assert.deepEqual(twin.routes[0].raidDependencies,["The Barrow Deeps"]);
 const hermit=rows.find(i=>i.id===275737);assert.ok(hermit.approved);assert.equal(hermit.routes[0].type,"Quest");assert.deepEqual(hermit.routes[0].raidDependencies,[]);
 assert.equal(mergeReviewedDiscoveries([{...twin,routes:[{type:"Drop"}]}]).find(i=>i.id===twin.id).routes[0].type,"Raid");
});

 test("Shockadin uses the calibrated raid weights in scoring and Autofill",()=>{
 const p=PROFILES["paladin-shock"],f=defaults(p),ret=PROFILES["paladin-ret"];
 assert.equal(p.role,"dps");assert.equal(f.profile,"paladin-shock");
 assert.equal(characterChoices(f).spec.choices.find(x=>x.value===f.profile).label,"Shockadin");
 assert.deepEqual(characterChoices(f).spec.choices.map(s=>s.label),["Retribution","Protection","Holy","Shockadin"]);
 assert.equal(f.twoHandMode,true);
 assert.equal(bonusSpellHit(p,f),8);assert.equal(bonusHit(p,f),0);
 assert.equal(hitCap(p,f),8);assert.equal(spellGearCap(p,f),9);
 assert.equal(spellGearCap(p,{...f,talent:0}),17);
 assert.equal(hitCap(p,{...f,hitMode:"world"}),5);
 assert.equal(hitValue(p,f,1),65);
 assert.ok(Math.abs(hitValue(p,f,9)-hitValue(p,f,8)-13.5)<1e-9);
 assert.equal(hitValue(p,f,9),hitValue(p,f,17));
 assert.equal(hitValue(p,{...f,hitMode:"world"},5),hitValue(p,{...f,hitMode:"world"},9));
 const sample=stats=>({...item(12640),stats});
 assert.ok(Math.abs(score(p,f,[sample({sp:20})]).score-45.6)<1e-9);
 assert.ok(Math.abs(score(p,f,[sample({holyPower:20})]).score-38.2)<1e-9);
 assert.equal(score(p,f,[sample({spellCrit:2})]).score,13.76);
 assert.equal(score(p,{...f,customWeights:{sp:3}},[sample({sp:20})]).score,60);
 assert.equal(score(p,{...f,customWeights:{holyPower:3}},[sample({holyPower:20})]).score,60);
 assert.equal(tierOneAbilityWeights(p).tier2106p5.ep,67.30);
 assert.equal(tierOneAbilityWeights(p).tier2107p5.ep,0);
 assert.equal(ret.weights.sp,1.9);
 const main=p.slots.indexOf("Main Hand"),fast=p.slots.map(()=>null),slow=[...fast];
 fast[main]={...sample({dps:40}),slot:"Two-Hand",weapon:"Sword",speed:2.6};
 slow[main]={...fast[main],id:647,speed:3.9};
 assert.ok(score(p,f,slow).score>score(p,f,fast).score);
 assert.equal(score(p,{...f,weaponRawStats:true},fast).score,score(p,{...f,weaponRawStats:true},slow).score);
 assert.equal(optimize([fast[main],slow[main]],p,f).picks[main]?.id,slow[main].id);
 assert.ok(referenceDamage(p,f,slow)>referenceDamage(p,f,fast));
 });

 test("Shockadin scores measured weapon and libram effects in Gear Finder and Autofill",()=>{
 const p=PROFILES["paladin-shock"],f=defaults(p),ret=PROFILES["paladin-ret"],raw={...f,weaponRawStats:true};
 const axe={...item(12640),id:13285,name:"The Blackrock Slicer",slot:"Two-Hand",armor:null,weapon:"Axe",speed:4,stats:{dps:49.75}};
 const plain={...axe,id:1,name:"Plain axe"};
 const fervor=item(23203),divinity={...fervor,id:23201,name:"Libram of Divinity"};
 const empty=p.slots.map(()=>null),main=p.slots.indexOf("Main Hand"),relic=p.slots.indexOf("Relic");
 assert.ok(planEquip(axe,p,f,empty,main,future).value>planEquip(plain,p,f,empty,main,future).value);
 assert.equal(planEquip(axe,p,raw,empty,main,future).value,planEquip(plain,p,raw,empty,main,future).value);
 assert.ok(planEquip(fervor,p,f,empty,relic,future).value>planEquip(divinity,p,f,empty,relic,future).value);
 assert.equal(score(ret,defaults(ret),[fervor]).score,score(ret,defaults(ret),[divinity]).score);
 const optimized=optimize([plain,axe,divinity,fervor],p,f,future);
 assert.equal(optimized.picks[main]?.id,axe.id);
 assert.equal(optimized.picks[relic]?.id,fervor.id);
 const soulforge=[["Head",226976],["Shoulder",226969],["Chest",226973],["Hands",226975]].map(([slot,id])=>
  ({...item(12640),id,slot,stats:{},tooltipSetId:1673}));
 assert.equal(score(p,f,soulforge.slice(0,3)).effects.some(effect=>effect.pieces===4),false);
 assert.equal(score(p,f,soulforge).effects.find(effect=>effect.pieces===4)?.points,52.01);
 });

 test("Rogue mode switch keeps the same released appearance in either mode",()=>{
 const html=readFileSync(new URL("./index.html",import.meta.url),"utf8");
 const app=readFileSync(new URL("./app.mjs",import.meta.url),"utf8");
 const button=html.match(/<button id="rogue-mode"[^>]*>/)?.[0];
 assert.ok(button);assert.ok(!button.includes("aria-pressed"));
 assert.ok(!html.includes('#rogue-mode[aria-pressed'));
 assert.ok(!app.includes('$("rogue-mode").setAttribute("aria-pressed"'));
 assert.ok(app.includes('textContent=sub?"Sub":"Ass"'));
 });

 test("The planner and Vercel share one four-hour catalog lifetime",async()=>{
 const {catalogLifetime}=await import("./performance.mjs");
 assert.equal(catalogLifetime,14_400_000);
 const app=readFileSync(new URL("./app.mjs",import.meta.url),"utf8");
 const api=readFileSync(new URL("./api/catalog.js",import.meta.url),"utf8");
 assert.ok(app.includes("catalogLifetime as refreshInterval"));
 assert.ok(app.includes("setInterval(()=>refresh(),60*1000)"));
 assert.ok(app.includes("Date.now()-cached.checkedAt<refreshInterval"));
 assert.ok(app.includes('document.addEventListener("visibilitychange"'));
 assert.ok(api.includes("catalogLifetime as ttl"));
 });

 test("Vercel rejects unknown profiles and limits CDN caching to the remaining catalog lifetime",async t=>{
 const {default:handler}=await import("./api/catalog.js");
 const {plannerCatalogSchema}=await import("./performance.mjs");
 async function request(query,method="GET"){
  const headers={};
  let response;
  await handler({method,query},{
   setHeader(key,value){headers[key]=value;},
   status(code){return {json(data){response={code,headers,data,checkedAt:data.checkedAt,count:data.items?.length};}};}
  });
  return response;
 }
 for(const profile of ["unknown",["paladin-ret","warrior-arms"]]){
  const invalid=await request({profile});
  assert.equal(invalid.code,400);
  assert.equal(invalid.headers["Cache-Control"],"no-store");
 }
 const post=await request({},"POST");
 assert.equal(post.code,405);
 assert.equal(post.headers.Allow,"GET");
 let now=Date.parse("2026-12-20T00:00:00Z");
 t.mock.method(Date,"now",()=>now);
 const first=await request({});
 assert.equal(first.code,200);
 assert.ok(first.count>0);
 assert.equal(first.headers["Cache-Control"],"public, max-age=0, s-maxage=14400");
 const compact=await request({profile:"paladin-holy",schema:String(plannerCatalogSchema)});
 assert.equal(compact.count,first.count);
 assert.equal(compact.checkedAt,first.checkedAt);
 assert.deepEqual(compact.data.items.map(i=>i.id),first.data.items.map(i=>i.id));
 assert.ok(JSON.stringify(compact.data).length<JSON.stringify(first.data).length*.85);
 const original=first.data.items.find(i=>i.id===12640),item=compact.data.items.find(i=>i.id===12640);
 assert.equal(item.tooltip,original.tooltip);
 assert.deepEqual(item.stats,original.stats);
 assert.deepEqual(item.routes.map(r=>[r.label,r.rep,r.raidDependencies]),original.routes.map(r=>[r.label,r.rep,r.raidDependencies]));
 assert.ok(item.guideSources[0]);
 now+=3*60*60*1000;
 const warm=await request({profile:"hunter-mm"});
 assert.equal(warm.checkedAt,first.checkedAt);
 assert.equal(warm.headers["Cache-Control"],"public, max-age=0, s-maxage=3600");
 now+=60*60*1000;
 const expired=await request({});
 assert.equal(Date.parse(expired.checkedAt),now);
 now+=1000;
 const manual=await request({refresh:"1"});
 assert.equal(manual.headers["Cache-Control"],"no-store");
 assert.equal(Date.parse(manual.checkedAt),now);
 });

test("Owned cache contains the complete upstream mirror and reviewed additions",async()=>{
 const {readOwnedCache,buildOwnedCatalog,mergeDirectRecords}=await import("./item cache/load.mjs");
 const owned=await readOwnedCache();
 assert.equal(owned.raw.length,owned.manifest.upstream.originalCount);
 assert.equal(new Set(owned.raw.map(i=>i.itemId)).size,owned.raw.length);
 assert.ok(owned.reviewed.length>=158);
 const rawIds=new Set(owned.raw.map(i=>i.itemId));
 if(owned.manifest.upstream.commit==="7796d3ddcadc246e2e2e5ed6bb166856eac772d7"){
  assert.equal(owned.raw.length,13297);
  assert.ok(owned.reviewed.filter(i=>!rawIds.has(i.id)).length>=143);
 }
 const audit={},catalog=buildOwnedCatalog(owned,audit);
 assert.ok(catalog.some(i=>i.id===278555&&i.approved&&i.routes.some(r=>r.raidDependencies.length)));
 const old=owned.raw.find(i=>i.itemId===12640);
 assert.ok(old);
 assert.deepEqual(mergeDirectRecords([old],[{...old,name:"Test Item"}]),[old]);
 const direct={...old,itemId:999999,itemUrl:"https://www.wowhead.com/forever/item=999999",sourceKeys:["invented"],sourceLabels:["Fake raid"],sourceTypes:["Raid"],sourcePhases:[1]};
 const result=mergeDirectRecords([old],[direct]).find(i=>i.itemId===999999);
 assert.ok(result);assert.deepEqual(result.sourceLabels,[]);
});

test("Wowhead direct discovery parser never executes page JavaScript and validates tooltip identity",async()=>{
 const {listviewIds,tooltipRecord}=await import("./scripts/update-item-cache.mjs");
 const html='var listviewitems = [{id:42,name:"A [bracket]",sourcemore:[{id:123}]},{id:43,name:"B"}];';
 assert.deepEqual(listviewIds(html).ids,[42,43]);
 assert.throws(()=>listviewIds("Access denied"));
 assert.throws(()=>listviewIds("var listviewitems = [{id:2}"));
 const row=tooltipRecord(42,{name:"Valid Helm",icon:"inv_helmet_01",tooltip:'<b class="q4">Valid Helm</b>'});
 assert.equal(row.itemUrl,"https://www.wowhead.com/forever/item=42");
 assert.deepEqual(row.sourceKeys,[]);
 assert.throws(()=>tooltipRecord(42,{name:"Valid Helm",tooltip:'<b class="q4">Wrong Helm</b>'}));
});

 test("Verified item artwork survives reviewed and direct cache merges",async()=>{
 const {retainItemIcon,realItemIcon}=await import("./catalog.mjs");
 const {mergeDirectRecords}=await import("./item cache/load.mjs");
 const review=mergeReviewedDiscoveries([]).find(i=>i.id===278555);
 const placeholder={...review,icon:"inv_misc_questionmark"};
 const verified={...review,icon:"inv_hammer_08"};
 assert.equal(retainItemIcon(placeholder,verified).icon,verified.icon);
 assert.equal(retainItemIcon(verified,placeholder).icon,verified.icon);
 assert.equal(retainItemIcon(placeholder,{...verified,name:"Different item"}).icon,placeholder.icon);
 assert.equal(mergeReviewedDiscoveries([verified]).find(i=>i.id===review.id).icon,review.icon);
 assert.equal(realItemIcon("unknown_8095489"),false);
 const {readOwnedCache}=await import("./item cache/load.mjs");
 const owned=await readOwnedCache(),old=owned.raw.find(i=>i.itemId===12640);
 assert.equal(mergeDirectRecords([old],[{...old,iconName:"inv_misc_questionmark"}])[0].iconName,old.iconName);
 });

test("Raid reviews preserve explicit non-raid sources for the same item",()=>{
 const record={
  itemId:999987,name:"Mixed Source Helm",itemUrl:"https://www.wowhead.com/forever/item=999987",itemExpansion:"Forever",
  sourceTypes:["Raid","Dungeon","Vendor","Dungeon"],sourceLabels:["Hyjal Summit","Scholomance","Vendors","Dungeons"],
  sourcePhases:[2,1,1,1],
  tooltipHtml:'<b class="q3">Mixed Source Helm</b><br>Item Level 60<br><table width="100%"><tr><td>Head</td><th><span class="q1">Plate</span></th></tr></table><br>Requires Level 55<br>+10 Strength'
 };
 const [parsed]=normalizeAll([record]);
 const [raid,dungeon]=parsed.routes;
 assert.deepEqual(parsed.routes.map(route=>route.type),["Raid","Dungeon"]);
 const vendor={...dungeon,type:"Vendor",label:"Verified Test Vendor",faction:"Horde",rep:4};
 const raidVendor={...vendor,raidDependencies:["Hyjal Summit"]};
 const raw={...parsed,routes:[raid,dungeon,vendor,{...vendor,label:"Vendors"}]};
 const review={...parsed,routes:[raid,raidVendor]};
 const merged=mergeCatalogReview(raw,review);
 assert.deepEqual(merged.routes,[raid,raidVendor,dungeon,vendor]);
 assert.ok(eligibility(merged,p,f,future));
 const vendorOnly={...f,race:"Undead",rep:4,types:["Vendor"]};
 assert.ok(eligibility(merged,p,vendorOnly,future));
 assert.ok(!eligibility(merged,p,{...vendorOnly,rep:3},future));
 assert.ok(!eligibility(merged,p,{...vendorOnly,race:"Human"},future));
});

test("Verified dungeon alternatives reach Gear Finder and Autofill with raids off",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const live=buildOwnedCatalog(await readOwnedCache());
 const noRaid={raidsEnabled:false};
 for(const [itemId,profileId] of [[13004,"mage-fire"],[13060,"hunter-mm"],[13107,"rogue-swords"],[13125,"shaman-enh"]]){
  const item=live.find(row=>row.id===itemId),profile=PROFILES[profileId];
  const filters={...defaults(profile),...noRaid};
  assert.ok(item.routes.some(route=>route.type==="Dungeon"&&route.verified&&!route.raidDependencies.length));
  assert.ok(item.routes.some(route=>route.type==="Raid"&&route.raidDependencies.includes("Onyxia's Lair")));
  assert.ok(canPlanItem(item,profile,filters,future));
  assert.ok(optimize([item],profile,filters,future).picks.some(pick=>pick?.id===itemId));
  const withoutDungeons={...filters,types:filters.types.filter(type=>type!=="Dungeon")};
  assert.ok(!canPlanItem(item,profile,withoutDungeons,future));
  assert.ok(!optimize([item],profile,withoutDungeons,future).picks.some(Boolean));
  assert.ok(canPlanItem(item,profile,{...withoutDungeons,raidsEnabled:true,raids:["Onyxia's Lair"]},future));
 }
 const cuffs=live.find(row=>row.id===13107);
 for(const [profileId,profile] of Object.entries(PROFILES)){
  const filters={...defaults(profile),...noRaid};
  assert.ok(canPlanItem(cuffs,profile,filters,future),profileId);
  assert.ok(optimize([cuffs],profile,filters,future).picks.some(pick=>pick?.id===cuffs.id),profileId);
 }
});

test("All Pix Xizzix gear is available to its classes through Gear Finder and Autofill",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const {createCatalogData,catalogPayload}=await import("./api/catalog.js");
 const owned=await readOwnedCache(),live=buildOwnedCatalog(owned);
 const vendorItems=live.filter(item=>pixXizzixRoutes.has(item.id));
 assert.equal(vendorItems.length,37);
 assert.equal(vendorItems.filter(item=>item.routes.some(route=>route.label.includes("15 Tarnished Undermine Reals"))).length,2);
 const data=createCatalogData(owned,live,{});
 for(const [profileId,profile] of Object.entries(PROFILES)){
  const {items}=catalogPayload(data,profileId,true);
  const rows=new Map(items.map(item=>[item.id,item]));
  const filters={...defaults(profile),raidsEnabled:false,types:["Vendor"]};
  for(const item of vendorItems){
   const label=profileId+" / "+item.name;
   const row=rows.get(item.id);
   if(!item.classes.includes(profile.className)){
    assert.equal(row,undefined,label);
    continue;
   }
   const routes=row?.routes.filter(route=>route.type==="Vendor"&&route.label.startsWith("Pix Xizzix"));
   assert.equal(routes?.length,1,label);
   assert.equal(routes[0].label,pixXizzixRoutes.get(item.id).label,label);
   assert.deepEqual(routes[0].raidDependencies,[],label);
   assert.ok(canPlanItem(row,profile,filters,future),label);
   assert.ok(optimize([row],profile,filters,future).picks.some(pick=>pick?.id===row.id),label);
   assert.ok(!canPlanItem(row,profile,{...filters,types:[]},future),label);
  }
 }
 for(const [id,profileId] of [[228175,"paladin-holy"],[228176,"shaman-ele"]]){
  const relic=live.find(item=>item.id===id),profile=PROFILES[profileId];
  const filters={...defaults(profile),raidsEnabled:false,types:["Crafted"]};
  assert.ok(canPlanItem(relic,profile,filters,future),relic.name);
  assert.ok(optimize([relic],profile,filters,future).picks.some(pick=>pick?.id===id),relic.name);
 }
 assert.equal(live.find(item=>item.id===228176).stats.boltCrit,1);
});

test("Valiant's Waistguard is available from Pix Xizzix with raids disabled",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const live=buildOwnedCatalog(await readOwnedCache());
 const offline=mergeReviewedDiscoveries(FURY_SEED);
 for(const catalog of [live,offline]){
  const belt=catalog.find(item=>item.id===272403);
  assert.equal(belt.routes.length,2);
  const [vendor,raid]=belt.routes;
  assert.equal(vendor.type,"Vendor");
  assert.match(vendor.label,/Pix Xizzix.*100 Tarnished Undermine Reals/);
  assert.deepEqual(vendor.raidDependencies,[]);
  assert.equal(raid.type,"Raid");
  assert.deepEqual(raid.raidDependencies,["Hyjal Summit"]);
  for(const id of ["warrior-arms","warrior-fury","warrior-prot"]){
   const profile=PROFILES[id],filters={...defaults(profile),raidsEnabled:false};
   assert.ok(eligibility(belt,profile,filters,future),id);
   assert.equal(optimize([belt],profile,filters,future).picks[profile.slots.indexOf("Waist")]?.id,belt.id,id);
   const withoutVendors={...filters,types:filters.types.filter(type=>type!=="Vendor")};
   assert.ok(!eligibility(belt,profile,withoutVendors,future),id);
   assert.ok(eligibility(belt,profile,{...withoutVendors,raidsEnabled:true,raids:["Hyjal Summit"]},future),id);
  }
 }
});

test("Reviewed Forever discoveries retain the verified item artwork",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const owned=await readOwnedCache(),live=buildOwnedCatalog(owned),snapshot=mergeReviewedDiscoveries([]);
 const expected={"228162":"inv_sword_13","278202":"inv_polearm_2h_emeralddreamoutdoor_d_01","278220":"inv_hand_1h_raidbarrowc60_d_01","278270":"inv_cape_cloth_raidwarlockhyjalc60_d_01","278272":"inv_belt_cloth_raidpriesthyjalc60_d_01","278317":"inv_cape_leather_raiddruidhyjalc60_d_01","278319":"inv_pants_10","278412":"inv_cape_plate_raidwarriorhyjalc60_d_01","278434":"inv_bracer_cloth_raidpriesthyjalc60_d_01","278435":"inv_bracer_leather_raidroguehyjalc60_d_01","278473":"inv_bracer_mail_raidhunterhyjalc60_d_01","278551":"inv_mace_08","278607":"inv_shoulder_05","278614":"inv_polearm_2h_raidbarrowc60_d_01","278658":"inv_shield_1h_raidbarrowc60_d_01","278661":"inv_sword_2h_raidbarrowc60_d_01","278664":"inv_staff_2h_raidbarrowc60_d_01","278666":"inv_bow_1h_raidbarrowc60_d_01","278669":"inv_axe_2h_raidbarrowc60_d_01","278935":"inv_chest_fur","278962":"inv_cape_mail_raidhunterhyjalc60_d_01","278992":"inv_shield_1h_raidbarrowc60_d_01","280206":"inv_mace_2h_raidbarrowc60_d_01"};
 for(const [id,icon] of Object.entries(expected)){
  for(const rows of [owned.reviewed,live,snapshot])assert.equal(rows.find(i=>i.id===Number(id))?.icon,icon,"Icon for "+id);
 }
});

test("Item icons use verified local overrides, cached image, CDN and offline question mark",async()=>{
 const {itemIconCandidates}=await import("./ui.mjs");
 const {validIconJpeg}=await import("./scripts/cache-item-icons.mjs");
 const known={id:278555,icon:"INV_HAMMER_08"};
 const cached=new Set(["item-278555.jpg","inv_hammer_08.jpg","missing.svg"]);
 assert.deepEqual(itemIconCandidates(known,cached),["./assets/item-icons/item-278555.jpg","./assets/item-icons/inv_hammer_08.jpg","https://wow.zamimg.com/images/wow/icons/medium/inv_hammer_08.jpg","./assets/item-icons/missing.svg"]);
 assert.deepEqual(itemIconCandidates({...known,icon:"inv_misc_questionmark"},cached),["./assets/item-icons/item-278555.jpg","./assets/item-icons/missing.svg"]);
 assert.deepEqual(itemIconCandidates({id:1,icon:"inv_misc_questionmark"},cached),["./assets/item-icons/missing.svg"]);
 assert.deepEqual(itemIconCandidates({id:1,icon:"../bad"},cached),["./assets/item-icons/missing.svg"]);
 assert.equal(validIconJpeg(new Uint8Array([255,216,255,217])),true);
 assert.equal(validIconJpeg(new Uint8Array([60,104,116,109,108])),false);
 });

test("Game-client icon library matches names and verified FileDataIDs without guessing",async()=>{
 const {equipmentRequests}=await import("./scripts/publish-equipment-icons.mjs");
 const req=equipmentRequests([{id:278555,icon:"inv_mace_1h_raidbarrowc60_d_01",iconFileDataId:8095489},{itemId:12640,iconName:"INV_HELMET_36"},{id:2,icon:"unknown_123"}]);
 assert.deepEqual([...req.names],["inv_mace_1h_raidbarrowc60_d_01","inv_helmet_36"]);
 assert.deepEqual([...req.byTexture.get(8095489)],[278555]);
 const {itemIconCandidates}=await import("./ui.mjs");
 const review=mergeReviewedDiscoveries([]).find(i=>i.id===278555);
 assert.equal(review.iconFileDataId,8095489);
 assert.equal(review.icon,"inv_mace_1h_raidbarrowc60_d_01");
 assert.equal(itemIconCandidates(review,new Set(["item-278555.jpg"]))[0],"./assets/item-icons/item-278555.jpg");
 const bytes=readFileSync(new URL("./item cache/icons/item-278555.jpg",import.meta.url));
 assert.equal(bytes[0],255);assert.equal(bytes[1],216);
});

test("Local equipment artwork repairs stale catalog placeholders and numeric texture IDs",async()=>{
 const {itemIconCandidates}=await import("./ui.mjs");
 const {equipmentRequests,reviewedIconIndex}=await import("./scripts/publish-equipment-icons.mjs");
 const files=new Set(["inv_hammer_08.jpg","8101155.jpg","item-280729.jpg"]);
 const index=reviewedIconIndex([{id:42,icon:"inv_hammer_08"},{id:43,icon:"not_cached"}],files);
 assert.deepEqual(index,{42:"inv_hammer_08.jpg"});
 assert.deepEqual(itemIconCandidates({id:42,icon:"inv_misc_questionmark"},files,index),["./assets/item-icons/inv_hammer_08.jpg","./assets/item-icons/missing.svg"]);
 assert.deepEqual(itemIconCandidates({id:42,icon:"inv_hammer_08"},files,index),["./assets/item-icons/inv_hammer_08.jpg","https://wow.zamimg.com/images/wow/icons/medium/inv_hammer_08.jpg","./assets/item-icons/missing.svg"]);
 assert.deepEqual(itemIconCandidates({id:280729,icon:"8101155"},files),["./assets/item-icons/item-280729.jpg","./assets/item-icons/8101155.jpg","./assets/item-icons/missing.svg"]);
 assert.deepEqual([...equipmentRequests([{itemId:280729,iconName:"8101155"}]).byTexture.get(8101155)],[280729]);
});

test("Item tooltip artwork shares the same local fallback path and stays beside hovered gear",async()=>{
 const {itemTooltipPosition}=await import("./ui.mjs");
 assert.deepEqual(itemTooltipPosition({left:50,right:83,top:40},300,180,1000,700),{left:93,top:40});
 assert.deepEqual(itemTooltipPosition({left:900,right:933,top:660},300,180,1000,700),{left:590,top:512});
 assert.deepEqual(itemTooltipPosition({left:110,right:143,top:0},300,180,320,200),{left:12,top:8});
 const app=readFileSync(new URL("./app.mjs",import.meta.url),"utf8");
 const html=readFileSync(new URL("./index.html",import.meta.url),"utf8");
 assert.match(app,/itemArtwork\(i,true,true\)/);
 assert.match(app,/itemIconCandidates\(i,cachedItemIcons,reviewedItemIcons\)/);
 assert.match(app,/t\.replaceChildren\(itemArtwork\(i,true,true\),node\("div",\{class:"tip-panel"\}/);
 assert.match(html,/\.tip \.tip-art\{position:absolute;top:0;left:0;width:36px;height:36px/);
 assert.match(html,/\.tip-panel\{background:rgba\(8,13,31,\.97\)/);
});

test("Mouse-following item tooltips flip at screen edges and stay inside the viewport",async()=>{
 const {pointerTooltipPosition}=await import("./ui.mjs");
 assert.deepEqual(pointerTooltipPosition(100,100,300,180,1000,700),{left:116,top:116});
 assert.deepEqual(pointerTooltipPosition(990,690,300,180,1000,700),{left:674,top:494});
 assert.deepEqual(pointerTooltipPosition(5,5,300,180,1000,700),{left:21,top:21});
 assert.deepEqual(pointerTooltipPosition(160,100,300,180,320,200),{left:12,top:12});
 assert.deepEqual(pointerTooltipPosition(140,100,300,184,320,200),{left:12,top:8});
 const app=readFileSync(new URL("./app.mjs",import.meta.url),"utf8");
 assert.match(app,/addEventListener\("mousemove",positionTip\)/);
 assert.match(app,/e\.type==="focus"/);
});

test("EP display uses raw relevant AP/SP without modifying stat weights, and tanks have physical EHP",async()=>{
 const {itemPowerBreakdown,tankEffectiveHealth}=await import("./engine.mjs");
 const mixed={stats:{ap:20,sp:15,holyPower:5,naturePower:3,rap:9}};
 const check=(id,expected)=>assert.deepEqual(itemPowerBreakdown(PROFILES[id],defaults(PROFILES[id]),mixed),expected);
 check("paladin-ret",[["AP",20],["SP",15],["Holy SP",5]]);
 check("shaman-enh",[["AP",20],["SP",15],["Nature SP",3]]);
 check("shaman-ele",[["SP",15],["Nature SP",3]]);
 check("warrior-fury",[["AP",20]]);
 check("warrior-prot",[["AP",20]]);
 check("paladin-prot",[["AP",20],["SP",15],["Holy SP",5]]);
 check("hunter-mm",[["AP",20],["Ranged AP",9]]);
 check("paladin-holy",[["SP",15]]);
 assert.deepEqual(itemPowerBreakdown(PROFILES["paladin-holy"],defaults(PROFILES["paladin-holy"]),{stats:{sp:10,healing:30}}),[]);
 const tank=PROFILES["warrior-prot"],settings={...defaults(tank),race:"Human"};
 const naked=tankEffectiveHealth(tank,settings,{});
 assert.ok(Math.abs(naked-3059*(1+160/5755))<1e-8);
 assert.ok(tankEffectiveHealth(tank,settings,{sta:20})>naked);
 assert.ok(tankEffectiveHealth(tank,settings,{armor:1000})>naked);
 assert.equal(tankEffectiveHealth(tank,settings,{armor:20000}),3059*4);
 assert.equal(tankEffectiveHealth(PROFILES["warrior-fury"],settings,{}),null);
 const app=readFileSync(new URL("./app.mjs",import.meta.url),"utf8");
 assert.ok(app.includes('fmt(value)+" EP"'));
 assert.ok(!app.includes("p.scoreUnit"));
});

test("Tooltip sentences start on new lines without breaking decimal stats or abbreviations",async()=>{
 const {tooltipSentenceBreaks}=await import("./ui.mjs");
 assert.equal(tooltipSentenceBreaks("Equip: Increases attack power by 20. Increases spell power by 15."),"Equip: Increases attack power by 20.\nIncreases spell power by 15.");
 assert.equal(tooltipSentenceBreaks("Deals 2.5 damage per second. Lasts 10 sec. Requires Level 60."),"Deals 2.5 damage per second.\nLasts 10 sec.\nRequires Level 60.");
 assert.equal(tooltipSentenceBreaks("Physical vs. level 63.\nSpeed 3.60"),"Physical vs. level 63.\nSpeed 3.60");
 assert.equal(tooltipSentenceBreaks("Use: e.g. 10 damage. Another effect."),"Use: e.g. 10 damage.\nAnother effect.");
 const app=readFileSync(new URL("./app.mjs",import.meta.url),"utf8");
 assert.match(app,/nativeTipNode\("div",line/);
 assert.match(app,/element\.textContent=tooltipSentenceBreaks\(text\)/);
});

test("EP tooltip keeps evaluation separate from native item tooltips and uses compact comparison lines",async()=>{
 const {epTooltipText}=await import("./ui.mjs");
 assert.equal(epTooltipText({value:22,damage:3.4,comparison:"Current Sword",powers:[["AP",20],["SP",15]],ehp:[125,120]}),"Equivalency Points :-\n+22 EP\n\nEffective Health\nEHP : +125\nEHP VS lvl 63 : +120\n\nEst DPS and offensive stats\n+3.4 Est. DPS vs Current Sword\n+15 SP , +20 AP");
 assert.equal(epTooltipText({value:5,damage:null,powers:[]}),"Equivalency Points :-\n+5 EP");
 const app=readFileSync(new URL("./app.mjs",import.meta.url),"utf8");
 const show=app.slice(app.indexOf("function showTip("),app.indexOf("function positionTip("));
 assert.doesNotMatch(show,/evaluation|epTooltipText|Effective Health|Equivalency Points/);
 assert.match(app,/setAttribute\("data-ep",scoreHint\)/);
 assert.match(app,/\[p.level,63\]/);
});

test("EP offensive power lines show signed net gear gains and losses, not the candidate's raw totals",async()=>{
 const {powerChanges}=await import("./engine.mjs");
 const {epTooltipText}=await import("./ui.mjs");
 const p=PROFILES["paladin-ret"],settings=defaults(p);
 const powers=powerChanges(p,settings,{ap:40,sp:10},{ap:25,sp:35});
 assert.deepEqual(powers,[["AP",-15],["SP",25]]);
 assert.equal(epTooltipText({value:10,damage:1.2,comparison:"Current weapon",powers}),"Equivalency Points :-\n+10 EP\n\nEst DPS and offensive stats\n+1.2 Est. DPS vs Current weapon\n+25 SP , −15 AP");
 assert.deepEqual(powerChanges(p,settings,{ap:40,sp:10},{ap:40}),[["SP",-10]]);
 assert.deepEqual(powerChanges(p,settings,{ap:40,sp:10},{ap:40,sp:10}),[]);
 const warrior=PROFILES["warrior-fury"];
 assert.deepEqual(powerChanges(warrior,defaults(warrior),{ap:20},{ap:30,sp:50}),[["AP",10]]);
 const app=readFileSync(new URL("./app.mjs",import.meta.url),"utf8");
 assert.match(app,/powerChanges\(p,settings,s\.stats,after\.stats\)/);
});

test("Catalog scope preserves missing-level quests without approving unknown requirements and includes common gear",async()=>{
 const {catalogLevelScope,isCatalogGear}=await import("./catalog.mjs");
 assert.equal(catalogLevelScope({slot:"Head",itemLevel:45,requiredLevel:null}),"in-scope");
 assert.equal(catalogLevelScope({slot:"Head",itemLevel:30,requiredLevel:null},{questReward:true,questLevels:[40]}),"quest-level");
 assert.equal(catalogLevelScope({slot:"Head",itemLevel:30,requiredLevel:null},{questReward:true}),"quest-level-unverified");
 assert.equal(catalogLevelScope({slot:"Trinket",itemLevel:10,requiredLevel:10}),"exception");
 assert.equal(catalogLevelScope({slot:"Head",itemLevel:30,requiredLevel:25}),"below-level-floor");
 const raw=(id,name,q,level,req,type="Quest",classes="")=>({itemId:id,name,itemUrl:"https://www.wowhead.com/forever/item="+id,itemExpansion:"Forever",sourceTypes:[type],sourceLabels:[type==="Quest"?"Quest Rewards":"Scholomance"],sourcePhases:[1],tooltipHtml:'<b class="q'+q+'">'+name+'</b><br>Item Level <!--ilvl-->'+level+'<br><table width="100%"><tr><td>Head</td><th><span class="q1">Cloth</span></th></tr></table><br>'+(req==null?"":"Requires Level <!--rlvl-->"+req+"<br>")+(classes?"Classes: "+classes+"<br>":"")+'+10 Intellect'});
 const rows=normalizeAll([raw(990071,"Common Helm",1,50,45,"Dungeon"),raw(990072,"Mage Quest Helm",3,35,null,"Quest","Mage"),raw(990073,"High Quest Helm",3,48,null),raw(990074,"Low Helm",2,25,20,"Dungeon")]);
 const by=id=>rows.find(i=>i.id===id);
 assert.ok(by(990071).approved);
 assert.equal(by(990072).requiredLevel,null);
 assert.equal(by(990072).levelScope,"quest-level-unverified");
 assert.deepEqual(by(990072).classes,["Mage"]);
 assert.ok(isCatalogGear(by(990072)));
 assert.equal(by(990072).approved,false);
 assert.equal(by(990073).levelScope,"in-scope");
 assert.equal(by(990073).approved,false);
 assert.equal(by(990074),undefined);
 assert.equal(eligibility(by(990073),p,f),false);
});
test("All-class catalog audit validates every normalized equipment record and accounts for raw IDs",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const {catalogAuditReport}=await import("./scripts/catalog-audit.mjs");
 const owned=await readOwnedCache(),audit={},catalog=buildOwnedCatalog(owned,audit),report=catalogAuditReport(owned,catalog,audit);
 const ids=new Set(report.items.map(i=>i.id));
 assert.equal(ids.size,report.items.length);
 assert.equal(report.summary.supported+report.summary.pending+report.summary.unavailable,report.items.length);
 assert.equal(owned.raw.filter(r=>ids.has(r.itemId)).length+report.summary.upstreamOmitted,owned.raw.length);
 for(const i of catalog){
  assert.ok(Number.isSafeInteger(i.id)&&i.id>0&&i.name&&i.version==="Forever",String(i.id));
  assert.ok(i.classes.length&&Object.values(i.stats).every(Number.isFinite),i.name);
  assert.ok(Array.isArray(i.routes),i.name);
  if(i.levelScope==="quest-level-unverified"||i.levelScope==="level-unverified")assert.equal(i.approved,false,i.name);
  if(!i.approved)assert.equal(eligibility(i,p,f),false,i.name);
 }
 for(const name of ["Warrior","Paladin","Hunter","Rogue","Priest","Shaman","Mage","Warlock","Druid"])assert.ok(report.items.some(i=>i.classes.includes(name)),name);
 for(const item of report.items.filter(i=>i.state==="unavailable")){
  assert.equal(item.sourceVerification.status,"unavailable",item.name);
  assert.ok(item.sourceVerification.sources.every(s=>/^https:\/\//.test(s.url)),item.name);
 }
 assert.ok(report.summary.missingQuestLevel>0);
});

test("Random enchantment greens are excluded unless a class BiS guide lists their ID",async()=>{
 const {randomGreenAllowed,isCatalogGear}=await import("./catalog.mjs");
 const green={id:9937,quality:2,tooltip:"<Random enchantment>"};
 assert.equal(randomGreenAllowed(green),false);
 assert.equal(randomGreenAllowed(green,"Paladin"),false);
 assert.equal(randomGreenAllowed({...green,quality:3},"Paladin"),true);
 assert.equal(randomGreenAllowed({...green,tooltip:"10 Intellect"},"Paladin"),true);
 const known=Object.entries(guideItems).find(([url,ids])=>url.includes("/paladin/")&&ids.length);
 assert.ok(known);
 const listed={...green,id:known[1][0]};
 assert.equal(randomGreenAllowed(listed,"Paladin"),true);
 assert.equal(randomGreenAllowed(listed,"Mage"),false);
 const raw={itemId:9937,name:"Abjurer's Bands",itemUrl:"https://www.wowhead.com/forever/item=9937",itemExpansion:"Forever",sourceTypes:["Dungeon"],sourceLabels:["Scholomance"],sourcePhases:[1],tooltipHtml:'<b class="q2">Abjurer\'s Bands</b><br>Item Level 48<br><table width="100%"><tr><td>Wrist</td><th><span class="q1">Cloth</span></th></tr></table><br>Requires Level 43<br>&lt;Random enchantment&gt;'};
 assert.equal(normalizeAll([raw]).some(i=>i.id===9937),false);
});

test("All item tooltip sources color special stats green without coloring basic stats, restrictions or acquisition sources",async()=>{
 const {tooltipStatKind,tooltipDisplayLines}=await import("./ui.mjs");
 for(const line of ["Equip: Increased Defense 4.","Restores +4 mana per 5 sec.","Restores +9 health per 5 sec.","+9 Ranged Attack Power","1.5% Critical Strike Chance","12 Holy Spell Damage","3 Spell Hit","10 Healing Power","5 Sword Skill","Defense: 4","Increases damage and healing done by magical spells and effects by up to 15.","Improves your chance to hit by 1.0%.","Reduces chance to be Dodged or Parried by 1.0%.","Use: Increases Spirit by 72 for 15 sec.","Chance on hit: Stuns target for 1 sec."])assert.equal(tooltipStatKind(line),"special",line);
 for(const line of ["1930 Armor","35 Block","+7 Agility","-5 Stamina","15 Nature Resistance","Speed 3.60","(56.53 damage per second)","Requires Level 60","Requires Fishing (1)","Classes: Paladin","Durability 100 / 100","Unique-Equipped","\"Increases healing.\""])assert.equal(tooltipStatKind(line),"normal",line);
 for(const line of ["Dropped by: Scarlet High Clerist - Scholomance","Sold by: Merchant","Drop Chance: 22.73%","Source: Deadliest Catch"])assert.equal(tooltipStatKind(line),"source",line);
 const lines=tooltipDisplayLines("Restores +4 mana per 5 sec. Classes: Mage\n1930 Armor Equip: Increased Defense +4.\nDropped by: Boss - Dungeon");
 assert.deepEqual(lines,["Restores +4 mana per 5 sec.","Classes: Mage","1930 Armor","Equip: Increased Defense +4.","Dropped by: Boss - Dungeon"]);
 assert.deepEqual(lines.map(tooltipStatKind),["special","normal","normal","special","source"]);
 const app=readFileSync(new URL("./app.mjs",import.meta.url),"utf8");
 assert.match(app,/tooltipDisplayLines\(text\)/);
 assert.match(app,/kind==="special"\?equipStatColor/);
 assert.match(app,/equipStatColor="color:#00ff00"/);
});


test("Reviewed summary tooltips use native ordering and never fake unknown effects",async()=>{
 const {nativeTooltipText,tooltipDisplayLines,tooltipStatKind}=await import("./ui.mjs");
 const item={name:"Astral Bindings",slot:"Wrist",armor:"Leather",requiredLevel:60,tooltip:"Astral Bindings\nItem Level 65\nWrist · Leather\n18 Stamina\n20 Attack Power\n0.9% Expertise\n6 Defense\n86 Armor"};
 const tip=itemTooltip(item,[]);
 assert.equal(tip.slot,"Wrist");assert.equal(tip.type,"Leather");
 assert.deepEqual(tip.body,["86 Armor","18 Stamina","Requires Level 60","Equip: Increases attack power by 20.","Equip: Reduces chance to be Dodged or Parried by 0.9%.","Equip: Increased Defense 6."]);
 assert.equal(tooltipStatKind(tip.body[3]),"special");
 const weapon={name:"Example Sword",slot:"One-Hand",weapon:"Sword",requiredLevel:60,tooltip:"Example Sword\nItem Level 65\nOne-Hand · Sword\n11 Strength\n176 Healing\n58 Spell Damage\n31.3 DPS\nSpeed 2.30\n10 fireRes\n5 pen\nEquip: Additional effects or conditional bonuses — see Wowhead (not scored)."};
 const text=nativeTooltipText(weapon);
 assert.match(text,/Speed 2\.30\n\(31\.3 damage per second\)/);
 assert.match(text,/10 Fire Resistance/);
 assert.match(text,/Equip: Your spells pierce 5 Magical Resistance\./);
 assert.match(text,/Equip: Increases healing done by up to 176\./);
 assert.doesNotMatch(text,/Additional effects|Binds when|Durability/);
 const native={...item,tooltip:"Astral Bindings\nItem Level 65\nBinds when picked up Wrist Leather\n86 Armor\nEquip: 20 Attack Power."};
 assert.equal(nativeTooltipText(native),native.tooltip);
});


test("Reviewed gear tooltips keep special stats in a separate block below normal attributes",async()=>{
 const {tooltipBodyGroups,tooltipStatKind,isCompactTooltip}=await import("./ui.mjs");
 assert.deepEqual(tooltipBodyGroups("12 Stamina\nRestores 4 mana per 5 sec.\n18 Intellect\nRequires Level 60\nEquip: 20 Attack Power.\nDropped by: Boss - Dungeon"),[["12 Stamina","18 Intellect","Requires Level 60"],["Equip: Restores 4 mana per 5 sec.","Equip: Increases attack power by 20."],["Dropped by: Boss - Dungeon"]]);
 const records=JSON.parse(readFileSync(new URL("./item cache/reviewed-discoveries.json",import.meta.url),"utf8"));
 let count=0;
 for(const item of records){
  if(!isCompactTooltip(item))continue;
  count++;
  const tip=itemTooltip(item,[]);
  const [base,effects]=tooltipBodyGroups(tip.body.join("\n"));
  assert.ok(base.every(l=>tooltipStatKind(l)!=="special"),item.name);
  assert.ok(effects.every(l=>/^Equip:/.test(l)),item.name);
  assert.ok(!base.some(l=>/\b(?:Healing|Spell Damage|pen|Attack Power|Critical Strike|Expertise|Defense|Hit|Dodge|Parry)\s*$/i.test(l)),item.name);
 }
 assert.ok(count>=100);
});


test("Reference Wildstalker tooltip preserves native stat signs and set sections, omitting item level and vendor price",async()=>{
 const {nativeTooltipLine,tooltipBodyGroups,tooltipClassColors}=await import("./ui.mjs");
 const item={name:"Wildstalker's Legguards",slot:"Legs",armor:"Mail",tooltip:"Wildstalker's Legguards\nItem Level 65\nBinds when picked up\nLegs Mail\n364 Armor\n+21 Agility\n+20 Stamina\n+20 Intellect\n+10 Nature Resistance\nClasses: Hunter\nRequires Level 60\nEquip: Improves your chance to get a critical strike by 0.9%.\nWildstalker Armor (0/6)\nWildstalker's Helm\nWildstalker's Spaulders\nWildstalker's Breastplate\nWildstalker's Gauntlets\nWildstalker's Legguards\nWildstalker's Greaves\n(2) Set : Increases your attack speed and casting speed by 1%.\n(3) Set : Reduces the cooldown of your Trap abilities by 3 sec.\n(4) Set : Increases Attack Power against Beasts by 36.\n(4) Set : +24 Attack Power.\n(5) Set : Reduces the cooldown of your Aimed Shot, Multi-Shot, and Strider Kick abilities by 1 sec.\nSell Price: 5 21 3"};
 const tip=itemTooltip(item,[]);
 assert.equal(tip.bind,"Binds when picked up");assert.equal(tip.slot,"Legs");assert.equal(tip.type,"Mail");
 const [base,effects]=tooltipBodyGroups(tip.body.join("\n"));
 assert.deepEqual(base.map(nativeTooltipLine),["364 Armor","+21 Agility","+20 Stamina","+20 Intellect","+10 Nature Resistance","Classes: Hunter","Requires Level 60"]);
 assert.deepEqual(effects,["Equip: Improves your chance to get a critical strike by 0.9%."]);
 assert.equal(tip.set.pieces.length,6);assert.equal(tip.set.bonuses.length,5);
 assert.equal(tip.set.bonuses[3].text,"(4) Set : +24 Attack Power.");
 assert.ok(tip.set.bonuses.every(b=>!b.active));
 assert.doesNotMatch(JSON.stringify(tip),/Item Level|Sell Price|Vendor Value/);
 assert.equal(nativeTooltipLine("21 Agility"),"+21 Agility");
 assert.equal(nativeTooltipLine("-5 Stamina"),"-5 Stamina");
 assert.equal(nativeTooltipLine("364 Armor"),"364 Armor");
 assert.equal(tooltipClassColors.Hunter,"#abd473");
});


test("Special stats use full Equip descriptions rather than abbreviated stat labels",async()=>{
 const {nativeEquipDescription,tooltipBodyGroups}=await import("./ui.mjs");
 assert.equal(nativeEquipDescription("0.9% Critical Strike"),"Equip: Improves your chance to get a critical strike by 0.9%.");
 assert.equal(nativeEquipDescription("Equip: +20 Attack Power."),"Equip: Increases attack power by 20.");
 assert.equal(nativeEquipDescription("12 Spell Power"),"Equip: Increases damage and healing done by magical spells and effects by up to 12.");
 assert.equal(nativeEquipDescription("Restores +4 mana per 5 sec."),"Equip: Restores +4 mana per 5 sec.");
 assert.equal(nativeEquipDescription("Use: Restores health."),"Use: Restores health.");
 assert.equal(nativeEquipDescription("Chance on hit: Stuns target."),"Chance on hit: Stuns target.");
 const [base,effects]=tooltipBodyGroups("+20 Stamina\n0.9% Critical Strike\nRequires Level 60\nEquip: +20 Attack Power.");
 assert.deepEqual(base,["+20 Stamina","Requires Level 60"]);
 assert.deepEqual(effects,["Equip: Improves your chance to get a critical strike by 0.9%.","Equip: Increases attack power by 20."]);
});


test("Developer verification notes never appear in native item tooltip rows",async()=>{
 const {nativeTooltipText,tooltipDisplayLines,tooltipBodyGroups}=await import("./ui.mjs");
 const item={name:"Example Ring",slot:"Finger",requiredLevel:60,tooltip:"Example Ring\nItem Level 65\nFinger\n10 Stamina\n0.9% Critical Strike\nEquip: Additional effects or conditional bonuses — see Wowhead (not scored).\nFull tooltip details not yet verified."};
 const tip=itemTooltip(item,[]);
 assert.doesNotMatch(nativeTooltipText(item),/not yet verified|Additional effects|not scored/i);
 assert.deepEqual(tooltipBodyGroups(tip.body.join("\n")),[["10 Stamina","Requires Level 60"],["Equip: Improves your chance to get a critical strike by 0.9%."],[]]);
 assert.deepEqual(tooltipDisplayLines("20 Armor\nFull tooltip details not yet verified.\nEquip: Additional effects or conditional bonuses — see Wowhead (not scored).\nEquip: Increases attack power by 20."),["20 Armor","Equip: Increases attack power by 20."]);
});


test("Tier 1 crafted items use verified recipes and raid materials without permitting multiple artisan pieces",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const {tierOneSetId}=await import("./catalog.mjs");
 const {tierOneRefreshIds}=await import("./scripts/update-item-cache.mjs");
 const owned=await readOwnedCache(),catalog=buildOwnedCatalog(owned);
 const crafted=catalog.filter(i=>i.tierOne&&i.uniqueGroup==="Artisan's Tier"&&i.approved);
 assert.equal(crafted.length,72);
 assert.equal(new Set(crafted.flatMap(i=>i.classes)).size,9);
 for(const i of crafted){
  assert.equal(i.routes.length,2,i.name);
  assert.ok(i.routes.every(r=>r.type==="Crafted"&&r.verified&&r.raidDependencies.length===1&&r.recipeEvidence),i.name);
 }
 const ring=crafted.find(i=>i.id===273908);
 assert.ok(ring);
 const profile=PROFILES["paladin-ret"],settings=defaults(profile),now=Date.parse("2026-12-16T00:00:00Z");
 assert.equal(eligibility(ring,profile,{...settings,raidsEnabled:false},now),false);
 assert.equal(eligibility(ring,profile,{...settings,raidsEnabled:true,raids:["Onyxia's Lair"]},now),false);
 assert.equal(eligibility(ring,profile,{...settings,raidsEnabled:true,raids:["Hyjal Summit"]},now),true);
 assert.ok(catalog.filter(i=>i.tierOne&&i.approved&&i.uniqueGroup!=="Artisan's Tier").every(i=>i.routes.every(r=>r.type==="Raid"&&r.raidDependencies.length===1)));
 const original=owned.raw.find(i=>i.itemId===280930);
 assert.ok(tierOneSetId(original.tooltipHtml));
 const withoutStats=normalizeAll([original])[0];
 assert.equal(withoutStats.approved,false);
 const current={...original,tooltipHtml:original.tooltipHtml.replace("<!--ebstats-->","<br><span><!--stat4-->+21 Strength</span><!--ebstats-->")};
 const normalized=normalizeAll([current])[0];
 assert.equal(normalized.approved,true);
 assert.equal(normalized.routes[0].raidDependencies[0],"Onyxia's Lair");
 assert.equal(normalized.routes[0].tokenQuest,"The Eyes of the Spire");
 const ids=tierOneRefreshIds(owned.raw);
 assert.ok(ids.includes(280930)&&ids.includes(273908));
 assert.ok(ids.length>=162);
});

test("Tier 1 dropped and crafted variants retain separate stats, IDs and acquisition filters",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const catalog=buildOwnedCatalog(await readOwnedCache());
 const tier=catalog.filter(i=>i.tierOne);
 assert.equal(tier.length,180);
 assert.equal(tier.filter(i=>i.tierOneVariant==="crafted"&&i.approved).length,72);
 assert.equal(tier.filter(i=>i.tierOneVariant==="dropped"&&i.approved).length,108);
 const profile=PROFILES["paladin-ret"],settings={...defaults(profile),raidsEnabled:true,raids:["Hyjal Summit"],craftedMode:"include"};
 const now=Date.parse("2026-12-16T00:00:00Z");
 const crafted=tier.find(i=>i.id===273910),dropped=tier.find(i=>i.id===280929);
 assert.equal(crafted.name,dropped.name);
 assert.equal(crafted.slot,dropped.slot);
 assert.notDeepEqual(crafted.stats,dropped.stats);
 assert.equal(crafted.uniqueGroup,"Artisan's Tier");
 assert.notEqual(dropped.uniqueGroup,"Artisan's Tier");
 for(const item of [crafted,dropped])assert.equal(eligibility(item,profile,settings,now),true);
 assert.equal(eligibility(crafted,profile,{...settings,craftedMode:"avoidAll"},now),false);
 assert.equal(eligibility(dropped,profile,{...settings,craftedMode:"avoidAll"},now),true);
});

test("Tier 1 token bosses control raid filters in Gear Finder and Autofill",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const {canPlanItem}=await import("./engine.mjs");
 const catalog=buildOwnedCatalog(await readOwnedCache());
 const rows=catalog.filter(i=>i.tierOneToken);
 const now=Date.parse("2026-12-16T00:00:00Z");
 const groups={Warden:["Druid","Mage","Hunter"],Sentinel:["Paladin","Rogue","Priest"],Harbinger:["Shaman","Warrior","Warlock"]};
 const slots={
  Head:["The Eyes of the Spire",279031,"Onyxia's Lair","Onyxia"],
  Shoulder:["The Weight of the World",279028,"Hyjal Summit","Kathris the Haunted"],
  Chest:["Heart of Flesh, Heart of Stone",279024,"Hyjal Summit","The Wild King"],
  Hands:["Blood Pact",279034,"The Barrow Deeps","Ravus"],
  Legs:["A Kingly Tribute",279037,"The Barrow Deeps","Sonya Darkhallow"],
  Feet:["The Path of Frost",279040,"Hyjal Summit","Tracker Stillwind"]
 };
 assert.equal(rows.length,108);
 for(const [slot,[quest,id,raid,boss]] of Object.entries(slots)){
  const pieces=rows.filter(i=>i.slot===slot);
  assert.equal(new Set(pieces.map(i=>i.tooltipSetId)).size,18);
  for(const i of pieces){
   const t=i.tierOneToken,group=Object.keys(groups).find(g=>groups[g].includes(i.classes[0]));
   assert.equal(i.tierOneVariant,"dropped");
   assert.equal(t.id,id+Object.keys(groups).indexOf(group));
   assert.ok(t.name.endsWith("of the "+group));
   assert.equal(t.quest,quest);
   const tip=itemTooltip({...i,bossNames:["Unrelated quest boss"],tooltip:i.tooltip+"\nDropped by: Unrelated quest boss\nDrop Chance: 20%"},[]);
   assert.deepEqual(tip.sources,[boss+" - "+raid,t.name]);
   assert.ok([...tip.body,...(tip.tail||[])].every(line=>!/Unrelated quest boss|Drop Chance:/i.test(line)));
   assert.equal(i.routes.length,1);
   assert.equal(i.routes[0].boss,boss);
   assert.deepEqual(i.routes[0].raidDependencies,[raid]);
   for(const p of Object.values(PROFILES).filter(p=>p.className===i.classes[0])){
    const filters={...defaults(p),raidsEnabled:true,craftedMode:"avoidAll"};
    assert.equal(canPlanItem(i,p,filters,now),true,i.name);
    assert.equal(canPlanItem(i,p,{...filters,raidsEnabled:false},now),false);
    assert.equal(canPlanItem(i,p,{...filters,raids:[]},now),false);
    assert.equal(eligibility(i,p,filters,now),true);
    assert.equal(canPlanItem(i,p,{...filters,raids:[raid]},now),true);
    const withoutRaid={...filters,raids:filters.raids.filter(r=>r!==raid)};
    assert.equal(canPlanItem(i,p,withoutRaid,now),false);
   }
  }
 }
 const p=PROFILES["paladin-ret"],f={...defaults(p),raidsEnabled:true};
 const gloves=rows.find(i=>i.id===280925),legs=rows.find(i=>i.id===280927);
 const plan=planEquip(gloves,p,f,[],null,now);
 assert.equal(plan.status,"equip");
 assert.equal(planEquip(legs,p,f,plan.picks,null,now).status,"equip");
 assert.equal(canPlanItem(gloves,p,{...f,armor:["Cloth"]},now),false);
 assert.equal(canPlanItem(gloves,p,{...f,requiredStat:"agi"},now),false);
 const onlyDrops={...f,includeCraftedTierItems:false,raids:["The Barrow Deeps"]};
 const fill=(filters,excluded=[])=>optimize([gloves,legs],p,filters,now,[],excluded).picks.filter(Boolean).map(i=>i.id);
 assert.deepEqual(fill(onlyDrops),[gloves.id,legs.id]);
 assert.deepEqual(fill(onlyDrops,[gloves.id]),[legs.id]);
 assert.deepEqual(fill({...onlyDrops,raids:["Onyxia's Lair"]}),[]);
 assert.deepEqual(fill({...f,raidsEnabled:false}),[]);
 assert.deepEqual(fill({...f,raids:[]}),[]);
 assert.deepEqual(fill({...f,armor:["Cloth"]}),[]);
 assert.equal(canPlanItem(legs,p,f,Date.parse("2026-12-01")),false);
 assert.equal(rankingPreferenceEnabled([gloves,legs],p,f,now),false);
 assert.equal(optimize([gloves,legs],p,f,now,plan.picks).picks[plan.index].id,gloves.id);
});

test("Autofill compares Tier 1 set gains with individual upgrades, including crafted and locked pieces",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const tier=buildOwnedCatalog(await readOwnedCache()).filter(i=>i.tierOne);
 const p=PROFILES["paladin-ret"],f={...defaults(p),raidsEnabled:true},now=Date.parse("2026-12-16");
 const [gloves,legs,chest,shoulders,helm]=[280925,280927,280928,273910,280930].map(id=>tier.find(i=>i.id===id));
 const other=tier.find(i=>i.tooltipSetId==="2107"&&i.slot==="Legs"&&i.tierOneVariant==="dropped");
 const stats=(...items)=>score(p,f,items).stats;
 assert.equal(stats(gloves,other).haste||0,0);
 assert.equal(stats(gloves,legs).haste,1);
 assert.equal(stats(gloves,legs,chest).ap||0,0);
 assert.equal(stats(gloves,legs,chest,shoulders,helm).ap,24);
 const alternative={...chest,id:999901,slot:"Legs",name:"Off-set leggings",tierOne:false,tooltipSetId:null,tooltip:"",tierOneToken:null,stats:{...legs.stats,ap:15}};
 const bestLegs=(items,fixed=[])=>{
  const result=optimize([...items,legs,alternative],p,f,now,fixed);
  assert.ok(Math.abs(result.score-score(p,f,result.picks).score)<1e-6);
  return result.picks[p.slots.indexOf("Legs")].id;
 };
 assert.equal(bestLegs([]),alternative.id);
 assert.equal(bestLegs([gloves]),legs.id);
 assert.equal(bestLegs([gloves,chest]),alternative.id);
 assert.equal(bestLegs([chest,shoulders],planEquip(gloves,p,f,[],null,now).picks),legs.id);
 for(const [id,expected] of [
  ["2099",{hit:1,ap:24}],["2106",{haste:1,ap:24}],["2107",{spirit:10,healing:26,sp:9}],
  ["2108",{def:7,exp:1.2}],["2111",{hit:1,sp:14}]
 ]){
  const four=tier.filter(i=>i.tooltipSetId===id&&i.tierOneVariant==="dropped").slice(0,4);
  const plain=four.map(i=>({...i,tierOne:false}));
  const before=stats(...plain),after=stats(...four);
  for(const [key,value] of Object.entries(expected)){
   assert.ok(Math.abs((after[key]||0)-(before[key]||0)-value)<1e-6,id+" "+key);
  }
 }
});

test("Tier 1 defaults match every paired WoWSims result including alternate builds",()=>{
 const report=readFileSync(new URL("./tier-one-wowsims.csv",import.meta.url),"utf8").trim().split(/\r?\n/).slice(1);
 const seen=new Set();
 for(const row of report){
  const [id,set,pieces,,,reference,iterations,,off,on,change,margin,unit,raw,ep,version]=row.split(",");
  const key="tier"+set+"p"+pieces;
  assert.equal(iterations,/^(?:warlock|mage)-/.test(id)?"8000":["1.0.64","1.0.71"].includes(version)?"12000":"10000");
  assert.ok(Math.abs(on-off-change)<1e-6);
  if(+change)assert.ok(Math.abs(change/unit-raw)<1e-4);
  const p=PROFILES[id==="rogue-sub"?"rogue-daggers":id==="warrior-fury_2h"?"warrior-fury":id];
  const f={...defaults(p),rogueMode:id==="rogue-sub"?"sub":"ass",twoHandMode:id==="warrior-fury_2h"};
  let expected=0;
  if(version==="1.0.64")expected=Number(Number(raw).toFixed(2));
  else if(+change>+margin&&+unit>0){
   const refWeight=reference==="Stamina"?defaultStatWeights(p).sta:reference==="AP"?p.weights.ap:1;
   expected=["1.0.70","1.0.71"].includes(version)?Number(Number(raw).toFixed(2))*refWeight:Math.round(raw*10)/10;
  }
  assert.ok(Math.abs(Number(ep)-expected)<1e-8,id+" "+key);
  assert.ok(Math.abs(tierOneAbilityWeights(p,{},f)[key].ep-Number(ep))<1e-8,id+" "+key);
  seen.add(id+" "+key);
 }
 assert.equal(seen.size,94);
});

test("Tier 1 ability weights change Autofill at three and five pieces for every profile",async()=>{
 const {readOwnedCache,buildOwnedCatalog}=await import("./item cache/load.mjs");
 const tier=buildOwnedCatalog(await readOwnedCache()).filter(i=>i.tierOne);
 const now=Date.parse("2026-12-16");
 const sets={"paladin-ret":2106,"paladin-shock":2107,"paladin-holy":2107,"paladin-prot":2108,
  "warrior-arms":2102,"warrior-fury":2102,"warrior-prot":2103,"rogue-swords":2099,"rogue-daggers":2099,
  "hunter-bm":2101,"hunter-mm":2101,"hunter-surv":2101,"shaman-ele":2111,"shaman-enh":2110,"shaman-resto":2109,
  "druid-balance":2114,"druid-feral-cat":2115,"druid-feral-bear":2113,"druid-resto":2112,
  "priest-disc":2104,"priest-holy":2104,"priest-shadow":2105,
  "warlock-aff":2100,"warlock-demo":2100,"warlock-destro":2100,
  "mage-arcane":2098,"mage-fire":2098,"mage-frost":2098};
 for(const id of new Set(tier.map(i=>i.tooltipSetId))){
  const items=tier.filter(i=>i.tooltipSetId===id&&i.tierOneVariant==="dropped");
  const fields=tierOneAbilityWeights({className:items[0].classes[0]});
  const bonuses=equippedSetBonuses(items).flatMap(set=>set.bonuses).filter(b=>b.abilityKey);
  assert.deepEqual(bonuses.map(b=>b.pieces),[3,5],id);
  assert.ok(bonuses.every(b=>fields[b.abilityKey]),id);
 }
 for(const pid of [...Object.keys(PROFILES),"rogue-sub"]){
  const profile=pid==="rogue-sub"?"rogue-daggers":pid,p=PROFILES[profile],id=String(sets[profile]);
  const f={...defaults(p),raidsEnabled:true,...(pid==="rogue-sub"?{rogueMode:"sub"}:{})};
  const rows=tier.filter(i=>i.tooltipSetId===id);
  const gear=["Shoulder","Hands","Legs","Chest","Head","Feet"].map(slot=>
   rows.find(i=>i.slot===slot&&i.tierOneVariant===(slot==="Shoulder"?"crafted":"dropped")));
  const abilities=tierOneAbilityWeights(p,{},f);
  const three=abilities["tier"+id+"p3"].ep,five=abilities["tier"+id+"p5"].ep;
  assert.ok(three>=0&&(pid==="hunter-mm"?five===-60.49:five>=0),pid);
  if(pid==="paladin-ret"){
   const withoutUtility=gear.slice(0,3).map((item,j)=>j===2?{...item,tierOne:false}:item);
   assert.ok(Math.abs(referenceDamage(p,f,gear.slice(0,3))-referenceDamage(p,f,withoutUtility))<1e-6);
   assert.equal(abilities.tier2107p5.ep,0);
   assert.deepEqual(sanitizeWeightOverrides(p,{tier2107p5:20,tier2106p3:-1,tier2099p5:5}),{tier2107p5:20});
  }
  for(const [count,ep] of [[2,0],[3,three],[4,three],[5,three+five],[6,three+five]]){
   const rated=score(p,f,gear.slice(0,count));
   assert.equal(rated.abilityEP,ep,pid+" "+count);
  }
  for(const count of [3,5]){
   const key="tier"+id+"p"+count,last=gear[count-1];
   const override=abilities[key].ep?0:10;
   const customWeights=sanitizeWeightOverrides(p,{[key]:override},f.tankPreset,f);
   assert.deepEqual(customWeights,{[key]:override});
   const upgrade={...last,id:990000+count,tierOne:false,tooltip:"",tooltipSetId:null,
    stats:{...last.stats,crit:(last.stats.crit||0)+.01},approved:true,routes:gear[3].routes,tierOneToken:null};
   const pool=[...gear.slice(0,count),upgrade];
   for(const settings of [f,{...f,customWeights}]){
    const result=optimize(pool,p,settings,now);
    assert.equal(result.picks[p.slots.indexOf(last.slot)]?.id,tierOneAbilityWeights(p,settings.customWeights,settings)[key].ep>0?last.id:upgrade.id,pid+" "+count);
    assert.ok(Math.abs(result.score-score(p,settings,result.picks).score)<1e-6,pid);
   }
  }
 }
});


test("crit, AP, haste and hit set bonuses equal a single copy of the same item stats",()=>{
 const bm=PROFILES["hunter-bm"];
 const f={...defaults(bm),hitMode:"world",customWeights:{crit:37,ap:2,haste:7,hit:20}};
 const cap=hitCap(bm,f);
 for(const [set,count,stats,points,hit,legacy] of [
  ["2101",2,{haste:1},7,0],["2101",4,{haste:1,ap:24},55,0],
  ["123",5,{ap:10,crit:1.5},75.5,0],
  ["143",2,{hit:2},40,0,"devilsaur"],["143",2,{hit:2},10,cap-.5,"devilsaur"],
  ["143",2,{hit:2},0,cap,"devilsaur"]
 ]){
  const pieces=["Head","Shoulder","Chest","Hands","Legs"].slice(0,count).map((slot,j)=>({
   id:990210+j,slot,name:"Test "+slot,version:"Forever",classes:["Hunter"],quality:4,approved:true,
   faction:"Both",routes:[{type:"Dungeon",label:"Test",faction:"Both",rank:0,rep:0,verified:true,raidDependencies:[]}],stats:j?{agi:1}:{agi:1,hit},setKey:legacy,
   tierOne:set==="2101",tooltipSetId:set
  }));
  const gear=bm.slots.map(slot=>pieces.find(i=>i.slot===slot)||null);
  const plain=gear.map(i=>i&&{...i,tierOne:false,tooltipSetId:null,setKey:null});
  const equivalent=plain.map(i=>i?.slot==="Shoulder"?{...i,stats:{...i.stats,...stats}}:i);
  const rated=score(bm,f,gear);
  assert.ok(Math.abs(rated.score-score(bm,f,plain).score-points)<1e-6,set);
  assert.ok(Math.abs(rated.score-score(bm,f,equivalent).score)<1e-6,set);
  assert.ok(Math.abs(rated.effects.reduce((n,e)=>n+e.points,0)-points)<1e-6,set);
  const best=optimize(pieces,bm,f,future);
  assert.equal(best.picks.filter(Boolean).length,count,set);
  assert.ok(Math.abs(best.score-rated.score)<1e-6,set);
 }
});
test("Wildstalker counts permanent bonuses once, independent of the final rotation",()=>{
 const gear=["Head","Shoulder","Chest","Hands","Legs"].map(slot=>({slot,tierOne:true,tooltipSetId:"2101",stats:{}}));
 for(const [id,shotOrder,ep] of [["hunter-bm","arcane",76.68],["hunter-mm","arcane",-60.49],["hunter-mm","aimed",77.39],["hunter-mm","multi",71.09]]){
  const p=PROFILES[id],f={...defaults(p),shotOrder},expected=[p.weights.haste,0,24,ep];
  const rated=score(p,f,gear);
  assert.deepEqual(rated.effects.map(e=>e.points),expected);
  assert.deepEqual(previewSetEffects(p,f,gear.slice(0,2),gear[0]).map(e=>e.points),expected);
  assert.ok(Math.abs(rated.score-expected.reduce((a,b)=>a+b))<1e-6);
  assert.equal(score(p,f,[...gear.slice(0,3),gear[0]]).stats.ap,undefined);
 }
});

test("Autofill compares the extra 10 points at five against keeping the 5 points at three",()=>{
 const p=PROFILES["hunter-bm"],f={...defaults(p),customWeights:{tier2101p3:5,tier2101p5:10,haste:0,ap:0}};
 const set=["Head","Shoulder","Chest","Hands","Legs"].map((slot,i)=>({
  id:991000+i,slot,name:"Test "+slot,version:"Forever",classes:["Hunter"],quality:4,approved:true,
  faction:"Both",routes:[{type:"Dungeon",label:"Test",faction:"Both",rank:0,rep:0,verified:true,raidDependencies:[]}],
  stats:{rap:1},tierOne:true,tooltipSetId:"2101"
 }));
 assert.equal(score(p,f,set.slice(0,3)).abilityEP,5);
 assert.equal(score(p,f,set).abilityEP,15);
 for(const [advantage,count] of [[6,3],[4,5]]){
  const off=set.slice(3).map(i=>({...i,id:i.id+100,tierOne:false,tooltipSetId:null,stats:{rap:1+advantage}}));
  const best=optimize([...set,...off],p,f,future);
  assert.equal(best.picks.filter(i=>i?.tierOne).length,count);
  assert.equal(best.score,score(p,f,best.picks).score);
 }
});

test("Wildstalker gives the flat AP line all four-piece points in either tooltip order",()=>{
 const p=PROFILES["hunter-bm"],f=defaults(p);
 const flat="+24 Attack Power.",conditional="Increases Attack Power against Beasts by 36.";
 for(const order of [[flat,conditional],[conditional,flat]]){
  const slots=["Head","Shoulder","Chest","Feet"];
  const tooltip="Wildstalker Armor (0/4) "+slots.map(slot=>"Armor of "+slot+" Glory").join("\n")+"\n"+order.map(text=>"(4) Set : "+text).join("\n");
  const gear=slots.map((slot,id)=>({id,slot,name:"Armor of "+slot+" Glory",tooltip:slot+" Mail\n+10 Stamina\n"+tooltip,stats:{},tierOne:true,tooltipSetId:"2101"}));
  const rated=score(p,f,gear);
  const bonuses=equippedSetBonuses(gear,rated.effects)[0].bonuses;
  assert.equal(bonuses.find(b=>b.text===flat).value.points,24);
  assert.equal(bonuses.find(b=>b.text===conditional).value.points,0);
  assert.equal(rated.score,47);
 }
});
