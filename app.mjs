import {catalogCache,runAutofill,plannerCatalogSchema,catalogLifetime as refreshInterval} from "./performance.mjs";
import {hunterTrees,hunterPreset,validHunterRanks,spentRanks} from "./hunter-talents.mjs";
import {pendingAfterEdit,setLibrary,readSharedBuild,buildLink,wowSimsExport,wowSimsLink} from "./sets.mjs";
import {runSetSimulation,runSimulationSpellbook,runSimulationTrace,simPresetId,simulationInput,simulationTargetErrorPct} from "./simulation.mjs";
import {rogueProcDps} from "./rogue-procs.mjs";
import {enchantLabel,enchantOptions,savedEnchants,selectedEnchant,withEnchant} from "./enchants.mjs";
import {exportWeightPreset,importWeightPreset,MAX_WEIGHT_IMPORT_LENGTH} from "./weight-presets.mjs";
import {displayText,createNode as node,itemTooltip,bindGearSlots,formatItemStats,formatTooltipStats,tooltipStatKind,tooltipDisplayLines,tooltipBodyGroups,nativeTooltipLine,tooltipClassColors,tooltipSentenceBreaks,epTooltipText,matchBonusValues,equippedSetBonuses,stepWeight,itemIconCandidates,itemTooltipPosition,pointerTooltipPosition} from "./ui.mjs";
import {includesCraftedTierItems,previewSetEffects,tierOneAbilityWeights,rogueModeProfile,powerChanges,healerMetrics,tankEffectiveHealth,bearArmor,supportsDefenseCapMode,supportsTwoHandMode,allowsWeaponMode,PROFILES,RAIDS,TYPES,REPS,savedSourceFilters,defaults,hunterRangedAP,hitModeCap,expCap,eligibility,canPlanItem,score,referenceDamage,optimize,bonusHit,bonusSpellHit,spellGearCap,canBrowse,rankingPreferenceEnabled,rawStatsOnly,compareCandidates,normalizeEquipped,planEquip,createEquipPlanner,catalogProfileId,toggleSlotSelection,characterChoices,selectCharacter,resetGearFilters,lockedItemAllowed,defaultStatWeights,effectiveStatWeights,sanitizeWeightOverrides,MAX_STAT_WEIGHT,weaponSetChange,gearSlot,slotFits,meleeHitTarget,furyHitDetails,offhandTalentHit,defenseTotal,avoidanceBreakdown,canBlock,tankPreset,TANK_PRESETS,worldEpicExcluded,rankEnchantOptions} from "./engine.mjs";
import {SEED,FURY_SEED,generalUseItem,expandRandomAffixes,REVIEWED_AT,isCatalogGear,randomGreenAllowed,isDarkmoonCard} from "./catalog.mjs";
const cachedItemIcons=new Set(/* ITEM_ICON_CACHE */[]);
const reviewedItemIcons=/* REVIEWED_ICON_CACHE */{};
const $=id=>document.getElementById(id);
const statNames={str:"Strength",agi:"Agility",int:"Intellect",ap:"Attack power",rap:"Ranged attack power",arcanePower:"Arcane spell damage",feralAP:"Feral attack power",feralSkill:"Feral Combat skill",armorPen:"Armor penetration",naturePower:"Nature spell damage",firePower:"Fire spell damage",frostPower:"Frost spell damage",holyPower:"Holy spell damage",shadowPower:"Shadow spell damage",boltDamage:"Lightning Bolt bonus damage",boltCrit:"Lightning Bolt crit %",spellCrit:"Spell crit %",shockDamage:"Shock damage %",sp:"Spell power",crit:"Crit %",haste:"Haste %",dps:"Weapon DPS",pen:"Spell piercing",hit:"Hit %",exp:"Expertise %",sta:"Stamina",spirit:"Spirit",weaponSkill:"Matching weapon skill",overcapHit:"Hit after 8%",overcapExp:"Expertise after 6.5%",def:"Defense",overcapDefense:"Defense after 440",armor:"Armor",block:"Block %",dodge:"Dodge %",parry:"Parry %",blockValue:"Block value",mp5:"Mana per 5 sec",healing:"Healing power"};
const rankA=["Unranked","Private","Corporal","Sergeant","Master Sergeant","Sergeant Major","Knight","Knight-Lieutenant","Knight-Captain","Knight-Champion","Lieutenant Commander","Commander","Marshal","Field Marshal","Grand Marshal"];
const rankH=["Unranked","Scout","Grunt","Sergeant","Senior Sergeant","First Sergeant","Stone Guard","Blood Guard","Legionnaire","Centurion","Champion","Lieutenant General","General","Warlord","High Warlord"];
const fmt=x=>(Math.round((Number(x)||0)*100)/100).toLocaleString(undefined,{maximumFractionDigits:2});

const starterGear=[...new Map([...SEED,...FURY_SEED].map(item=>[item.id,item])).values()];
const preparedStarter=starterGear.flatMap(expandRandomAffixes).map(generalUseItem);
const fitsProfile=(i,p)=>randomGreenAllowed(i,p.className)&&i.classes.includes(p.className)&&gearSlot(i,p)&&(!i.armor||p.armor.includes(i.armor));
const seedForProfile=id=>preparedStarter.filter(i=>fitsProfile(i,PROFILES[id]));
const profileCatalogs=new Map();
const catalogIndexes=new WeakMap();
function catalogIndex(items=catalog){
 if(!catalogIndexes.has(items)){
  const byId=new Map(),tier=new Map();
  let approved=0;
  for(const item of items){
   byId.set(item.id,item);
   if(item.approved)approved++;
   if(item.tierOne&&!tier.has(item.tooltipSetId))tier.set(item.tooltipSetId,item);
  }
  catalogIndexes.set(items,{byId,tier,approved});
 }
 return catalogIndexes.get(items);
}
let snapshotPromise=null,refreshGeneration=0,activeRefresh=null;
const diskCatalog=catalogCache();
let autofilling=false;
function loadSnapshot(){
 if(!snapshotPromise)snapshotPromise=fetch("/guide-snapshot.json",{signal:AbortSignal.timeout(10000)}).then(res=>{
  if(!res.ok)throw new Error("Guide snapshot unavailable");
  return res.json();
 }).then(items=>items.flatMap(expandRandomAffixes).map(generalUseItem).filter(isCatalogGear)).catch(err=>{snapshotPromise=null;throw err;});
 return snapshotPromise;
}
const options=(e,arr)=>e.replaceChildren(...arr.map(([v,t])=>node("option",{value:v,text:t})));
let catalog=[],settings=defaults(),picks=[],status="Reviewed snapshot · "+REVIEWED_AT,refreshing=false,slot="",activeIndex=null,search="",sort="score",visibleLimit=100,research=false,pendingIds=null,locks=[],lockNotice="";
const autoFillExclusions=new Map();
let wishes=new Map();
function profile(){return rogueModeProfile(PROFILES[settings.profile],settings)}
function clamp(x,min,max){return Math.min(max,Math.max(min,Number.isFinite(+x)?+x:min))}
let storage;
try{storage=window.localStorage}catch{}
const raceFactionFilter=$("race-current-faction");
try{raceFactionFilter.checked=storage?.getItem("gm-race-current-faction")==="true"}catch{}
raceFactionFilter.addEventListener("change",()=>{
 try{storage?.setItem("gm-race-current-faction",String(raceFactionFilter.checked))}catch{}
 renderCharacter();
});
const viewToggle=$("legacy-view");
function updateViewLabel(){
 viewToggle.textContent=document.documentElement.classList.contains("legacy-view")?"Stylized view":"Legacy view";
}
updateViewLabel();
viewToggle.addEventListener("click",()=>{
 const legacy=document.documentElement.classList.toggle("legacy-view");
 updateViewLabel();
 try { storage?.setItem("gm-view",legacy?"legacy":"horde"); } catch {}
});
const library=setLibrary(storage);
// Legacy saved filters could select weights that never exist on an item.
function requiredItemStat(key){
 return ({overcapHit:"hit",overcapExp:"exp",overcapDefense:"def"})[key]??key;
}
let currentId,currentName,savedBuild,inferHandMode=false;
function restore(saved){
 autoFillExclusions.clear();
 if(Array.isArray(saved.autoFillExclusions))for(const item of saved.autoFillExclusions){
  if(Number.isSafeInteger(item?.id)&&item.id>0&&typeof item.name==="string")autoFillExclusions.set(item.id,item.name);
 }
 const s=saved.settings||{};const pid=Object.hasOwn(PROFILES,s.profile)?s.profile:"paladin-ret";const p=PROFILES[pid];const d=defaults(p);
 settings={...d,profile:pid,race:Object.hasOwn(p.races,s.race)?s.race:d.race,talent:Math.round(clamp(s.talent??d.talent,0,p.talent.max)),extraHit:clamp(s.extraHit??0,0,p.spellCaster?p.spellHit:8),rank:Math.round(clamp(s.rank??d.rank,0,14)),rep:Math.round(clamp(s.rep??d.rep,0,5)),raidsEnabled:s.raidsEnabled===true,raids:Array.isArray(s.raids)?s.raids.filter(x=>Object.hasOwn(RAIDS,x)):d.raids,avoidT05:s.avoidT05===true,avoidT05Bosses:s.avoidT05Bosses===true,avoidBoeWorldEpics:s.avoidBoeWorldEpics===true,...savedSourceFilters(s),armor:Array.isArray(s.armor)?s.armor.filter(x=>p.armor.includes(x)):d.armor,front:s.front===undefined?d.front:s.front===true,weaponRawStats:s.weaponRawStats===true,trinketRawStats:s.trinketRawStats===true,quality:[1,2,3,4].includes(+s.quality)?+s.quality:d.quality,requiredStat:Object.hasOwn(statNames,s.requiredStat)?requiredItemStat(s.requiredStat):"",hitMode:s.hitMode==="world"?"world":"raid",tankPreset:tankPreset(p,s.tankPreset),bonusDefense:clamp(s.bonusDefense??d.bonusDefense,0,140),excludeBlockFromAvoidance:s.excludeBlockFromAvoidance===true,customWeights:sanitizeWeightOverrides(rogueModeProfile(p,s),s.customWeights,tankPreset(p,s.tankPreset),s)};
 settings.showSetBonusEP=s.showSetBonusEP===true;
 settings.enchants=savedEnchants(s.enchants,p.slots.length);
 if(p.hunterSpec==="mm"&&["arcane","aimed","multi"].includes(s.shotOrder))settings.shotOrder=s.shotOrder;
 if(pid==="rogue-daggers")settings.rogueMode=s.rogueMode==="sub"?"sub":"ass";
 if(supportsDefenseCapMode(p))settings.defenseCapMode=s.defenseCapMode===true;
 if(p.maelstromSpellHit)settings.maelstromRank=Math.round(clamp(s.maelstromRank??d.maelstromRank,0,5));
 if(p.hunterSpec)settings.hunterTalents=validHunterRanks(s.hunterTalents)?{...s.hunterTalents}:hunterPreset(p.hunterSpec);
 // Older Ret and Arms sets stored their relic or ranged item immediately after the two-hander.
 if(p.preferTwoHand&&!saved.handSlots&&saved.picks?.length===p.slots.length-1){
  const off=p.slots.indexOf("Off Hand");
  saved={...saved,picks:[...saved.picks.slice(0,off),null,...saved.picks.slice(off)],locks:(Array.isArray(saved.locks)?saved.locks:[]).map(j=>j>=off?j+1:j)};
 }
 inferHandMode=false;
 if(supportsTwoHandMode(p)){
  const main=p.slots.indexOf("Main Hand"),off=p.slots.indexOf("Off Hand");
  const hasSavedMode=typeof s.twoHandMode==="boolean";
  settings.twoHandMode=hasSavedMode?s.twoHandMode:d.twoHandMode&&!saved.picks?.[off];
  inferHandMode=!hasSavedMode&&!saved.picks?.[off]&&!!saved.picks?.[main];
 }
 const cached=profileCatalogs.get(catalogProfileId(pid));
 catalog=cached?.items||seedForProfile(pid);
 status=cached?.status||"Starter gear · "+REVIEWED_AT;
 refreshing=false;
 pendingIds=Array.isArray(saved.picks)?saved.picks.slice(0,p.slots.length):null;
 const {byId}=catalogIndex();
 picks=pendingIds?pendingIds.map(id=>byId.get(id)||null):[];
 if(pendingIds?.every((id,j)=>!id||picks[j]))pendingIds=null;
 locks=Array.isArray(saved.locks)?[...new Set(saved.locks.filter(j=>Number.isInteger(j)&&j>=0&&j<p.slots.length&&Number.isSafeInteger(saved.picks?.[j])))]:[];
}
function buildData(){return {handSlots:true,name:currentName,settings:inferHandMode?{...settings,twoHandMode:undefined}:settings,picks:pendingIds||picks.map(i=>i?.id??null),locks:[...locks],autoFillExclusions:[...autoFillExclusions].map(([id,name])=>({id,name}))};}
function save(){
 if(!currentId)return;
 const build=buildData(),snapshot=JSON.stringify(build);
 if(snapshot===savedBuild&&!library.hasUnsaved())return;
 library.put(currentId,build);
 savedBuild=snapshot;
}
function activate(id){
 const build=library.get(id);
 if($("set-dialog").open)$("set-dialog").close();
 if($("weight-preset-dialog").open)$("weight-preset-dialog").close();
 currentId=id;
 wishes=library.wishlist(id);
 currentName=build.name;
 restore(build);
 savedBuild=JSON.stringify(buildData());
 slot="";activeIndex=null;search="";$("query").value="";lockNotice="";
 library.activate(settings.profile,id,PROFILES[settings.profile].className);
}
function remembered(pid,race){
 const active=library.last(pid);
 if(active&&library.get(active))return active;
 const fresh=defaults(PROFILES[pid]);
 if(race&&Object.hasOwn(PROFILES[pid].races,race))fresh.race=race;
 return library.create({settings:fresh,picks:[]}, "Set 1");
}
function rememberedSpec(className){
 const spec=library.lastSpec(className);
 if(typeof spec==="string"&&Object.hasOwn(PROFILES,spec)&&PROFILES[spec].className===className)return spec;
 const visited=Object.keys(PROFILES).filter(id=>PROFILES[id].className===className&&library.last(id));
 return visited.length===1?visited[0]:undefined;
}
function importShared(){
 const shared=readSharedBuild(location.hash);
 if(!shared||!Object.hasOwn(PROFILES,shared.settings.profile))return false;
 const id=library.create(shared,String(shared.name||"Shared set").slice(0,60));
 activate(id);
 history.replaceState(null,"",location.pathname+location.search);
 return true;
}
function load(){
 const legacy=library.legacy();
 if(legacy&&Object.hasOwn(PROFILES,legacy.settings?.profile)&&!library.list(legacy.settings.profile).length){
  const id=library.create(legacy,"Set 1");
  library.activate(legacy.settings.profile,id);
 }
 if(importShared())return;
 const pid=library.profile();
 activate(remembered(Object.hasOwn(PROFILES,pid)?pid:"paladin-ret"));
}
function showSets(){
 const ids=library.list(settings.profile);
 options($("gear-set-choice"),ids.map(id=>[id,library.get(id)?.name||"Gear Set"]));
 $("gear-set-choice").value=currentId;
}
function openSet(id){activate(id);configure();changed();refresh();}
function switchSet(id){save();openSet(id);}
window.addEventListener("hashchange",()=>{save();if(importShared()){configure();changed();refresh();}});
$("gear-set-choice").addEventListener("change",event=>switchSet(event.target.value));
const setDialog=$("set-dialog"),setName=$("set-name");
let editingSet=false;
function showSetForm(edit){
 editingSet=edit;
 $("set-confirm").hidden=true;
 $("set-form").hidden=false;
 $("set-delete").hidden=!edit;
 $("set-dialog-title").textContent=edit?"Edit gear set":"New gear set";
 $("set-save").textContent=edit?"Save changes":"Create set";
 if(!setDialog.open){
  const names=new Set(library.list(settings.profile).map(id=>library.get(id)?.name));
  let number=names.size+1;
  while(names.has("Set "+number))number++;
  setName.value=edit?currentName:"Set "+number;
  setDialog.showModal();
 }
 $("set-save").disabled=!setName.value.trim();
 setName.focus();setName.select();
}
$("set-new").addEventListener("click",()=>showSetForm(false));
$("set-edit").addEventListener("click",()=>showSetForm(true));
setName.addEventListener("input",()=>{$("set-save").disabled=!setName.value.trim();});
$("set-form").addEventListener("submit",event=>{
 event.preventDefault();
 const name=setName.value.trim();if(!name)return;
 setDialog.close();
 if(editingSet){currentName=name;save();showSets();renderWishlist();return;}
 switchSet(library.create({settings:{...settings,enchants:[]},picks:[]},name));
});
$("set-delete").addEventListener("click",()=>{
 const last=library.list(settings.profile).length===1;
 $("set-dialog-title").textContent="Delete gear set?";
 $("set-confirm-message").textContent="“"+currentName+"”"+(wishes.size?" and its wishlist":"")+" will be permanently deleted."+
  (last?" This is your only set for this spec. You’ll start with an empty set.":"");
 $("set-form").hidden=true;
 $("set-confirm").hidden=false;
 $("set-back").focus();
});
$("set-back").addEventListener("click",()=>showSetForm(true));
$("set-delete-confirm").addEventListener("click",()=>{
 const next=library.remove(settings.profile,currentId);
 setDialog.close();
 // Skip switchSet's autosave of the outgoing set.
 openSet(next||library.list(settings.profile)[0]||library.create({settings:{...settings,enchants:[]},picks:[]},"Set 1"));
});
for(const dialog of document.querySelectorAll("dialog"))dialog.querySelector("[data-close]")?.addEventListener("click",()=>dialog.close());
$("open-blacklist").addEventListener("click",()=>$("autofill-exclusions").showModal());

function unresolvedLocks(){return !!pendingIds&&locks.some(j=>!picks[j]);}
function isLocked(j){return locks.includes(j);}
function fixedItems(){return picks.map((i,j)=>isLocked(j)?i:null);}
const enchantDialog=$("enchant-dialog"),enchantList=$("enchant-choice");
let enchantDraft;
function gearSlotLabel(p,index){
 const name=p.slots[index],number=p.slots.slice(0,index+1).filter(slot=>slot===name).length;
 return (settings.twoHandMode&&name==="Main Hand"?"Two-Hand":name)+(p.slots.lastIndexOf(name)>p.slots.indexOf(name)?" "+number:"");
}
function editableEnchantSlot(p,index){
 const item=picks[index];
 if(!item||settings.twoHandMode&&p.slots[index]==="Off Hand")return null;
 const choices=new Map();
 for(const enchant of enchantOptions(item,p))if(!choices.has(enchant.effectId))choices.set(enchant.effectId,enchant);
 if(!choices.size)return null;
 const current=selectedEnchant(item,p,settings.enchants?.[index])?.effectId??null;
 return {item,choices,current,label:gearSlotLabel(p,index)};
}
function openEnchant(index){
 const p=profile(),slots=new Map();
 for(const [j] of p.slots.entries()){
  const slot=editableEnchantSlot(p,j);
  if(!slot)continue;
  slot.status=node("small",{class:"enchant-slot-status",id:"enchant-slot-status-"+j});
  slot.button=node("button",{type:"button",class:"enchant-slot-choice","aria-pressed":false,
   "aria-label":slot.label,"aria-describedby":slot.status.id,onClick:()=>selectEnchantSlot(j)},[
   itemArtwork(slot.item,true),node("span",{},[node("strong",{text:slot.label}),slot.status])
  ]);
  slots.set(j,slot);
 }
 if(!slots.has(index))return;
 enchantDraft={set:currentId,index,slots,changes:new Map()};
 $("enchant-slots").replaceChildren(...[...slots.values()].map(slot=>slot.button));
 $("enchant-feedback").textContent="";
 selectEnchantSlot(index);
 hideTip();enchantDialog.showModal();focusEnchantChoice(true);
 slots.get(index).button.scrollIntoView({block:"nearest",inline:"nearest"});
}
function draftEnchantId(index,slot){
 return enchantDraft.changes.has(index)?enchantDraft.changes.get(index):slot.current;
}
function focusEnchantChoice(top=false){
 const checked=enchantList.querySelector("input:checked");
 const input=!top&&checked?.value?checked:enchantList.querySelector("input");
 if(!input)return;
 if(top)enchantList.scrollTop=0;
 else positionEnchantChoice();
 input.focus({preventScroll:true});
}
function positionEnchantChoice(){
 const input=enchantList.querySelector("input:checked");
 if(!input?.value)return;
 const selected=input.closest(".enchant-option");
 const row=selected?.getBoundingClientRect(),bounds=enchantList.getBoundingClientRect();
 if(!row||!bounds.height)return;
 if(row.top<bounds.top)enchantList.scrollTop+=row.top-bounds.top;
 else if(row.bottom>bounds.bottom)enchantList.scrollTop+=row.bottom-bounds.bottom;
}
function selectEnchantSlot(index){
 const slot=enchantDraft.slots.get(index);
 enchantDraft.index=index;
 const context=gearScoringSettings(),enchants=[...(context.enchants??[])];
 for(const [j,id] of enchantDraft.changes)enchants[j]=id;
 const ranked=rankEnchantOptions(profile(),{...context,enchants,enchantEnemyType:savedSimOptions()?.enemyType},picks,index,[...slot.choices.values()]);
 slot.ranked=new Map(ranked.map(entry=>[entry.enchant.effectId,entry]));
 const nameCounts=new Map();
 for(const {enchant:{name}} of ranked)nameCounts.set(name,(nameCounts.get(name)??0)+1);
 const active=draftEnchantId(index,slot);
 const row=entry=>{
  const enchant=entry?.enchant;
  const id=enchant?.effectId??null;
  const title=enchant?enchantLabel(enchant,{disambiguate:nameCounts.get(enchant.name)>1}):"No enchant";
  const description=enchant&&title===enchant.name&&enchant.description!==title?enchant.description:"";
  const estimate=entry?.effect.points>0;
  const points=entry?fmt(entry.ep)+" EP":"";
  return node("label",{class:"itemrow enchant-option","data-enchant-id":id??"","data-enchant-ep":entry?.ep},[
   enchant?itemArtwork(enchant,true):node("span",{class:"enchant-option-empty","aria-hidden":"true",text:"−"}),
   node("span",{class:"enchant-option-info"},[node("strong",{class:"itemname",text:title}),
    ...(description?[node("small",{class:"source",text:description})]:[])]),
   node("span",{class:"enchant-option-ep"+(entry?.ep>0?" positive":""),text:(estimate?"≈ ":"")+points,
    title:estimate?"Includes estimated proc EP":null}),
   node("input",{type:"radio",name:"enchant-option",value:id??"",checked:id===active?true:null})
  ]);
 };
 enchantList.replaceChildren(...ranked.map(row),row(null));
 enchantList.scrollTop=0;
 $("enchant-item").replaceChildren(itemArtwork(slot.item,true),node("div",{},[
  node("small",{class:"source",text:slot.label}),node("strong",{class:"itemname q"+slot.item.quality,text:slot.item.name})
 ]));
 showEnchantPreview();
 updateEnchantSlots();
}
function showEnchantPreview(){
 const {index,slots}=enchantDraft,slot=slots.get(index);
 const ranked=slot.ranked.get(draftEnchantId(index,slot)),enchant=ranked?.enchant;
 $("enchant-effect").textContent=enchant?.description??"No enchant";
 $("enchant-description").textContent=enchant?.detail&&enchant.detail!==enchant.description?enchant.detail:"";
 const source=enchant?.sources?.join(" · ")??"";
 $("enchant-source").replaceChildren(enchant?.evidence?
  node("a",{href:enchant.evidence,target:"_blank",rel:"noopener noreferrer",text:source}):document.createTextNode(source));
 const note=$("enchant-proc-note");
 note.hidden=!ranked?.effect.detail;
 note.replaceChildren(document.createTextNode(ranked?.effect.detail??""));
 if(ranked?.effect.guide)note.append(" ",node("a",{href:ranked.effect.guide,target:"_blank",rel:"noopener noreferrer",text:"Wowhead spec guide"}));
}
function updateEnchantSlots(){
 for(const [index,slot] of enchantDraft.slots){
  const enchant=slot.choices.get(draftEnchantId(index,slot));
  slot.button.setAttribute("aria-pressed",String(index===enchantDraft.index));
  slot.button.classList.toggle("has-enchant",!!enchant);
  slot.button.classList.toggle("pending-enchant",enchantDraft.changes.has(index));
  slot.status.textContent=(enchant?.description??"No enchant")+(enchantDraft.changes.has(index)?" · Unsaved":"");
 }
 $("enchant-apply").disabled=!enchantDraft.changes.size;
}
enchantList.addEventListener("change",event=>{
 const {index,slots,changes}=enchantDraft,next=Number(event.target.value)||null;
 if(next===slots.get(index).current)changes.delete(index);
 else changes.set(index,next);
 $("enchant-feedback").textContent="";
 showEnchantPreview();
 updateEnchantSlots();
});
$("enchant-form").addEventListener("submit",event=>{
 event.preventDefault();
 const draft=enchantDraft;
 if(!draft||draft.set!==currentId||!draft.changes.size)return;
 const p=profile(),enchants=p.slots.map((_,index)=>settings.enchants?.[index]??null);
 for(const [index,next] of draft.changes){
  if(picks[index]?.id!==draft.slots.get(index).item.id||next&&!selectedEnchant(picks[index],p,next)){
   $("enchant-feedback").textContent="This set changed. Reopen Enchant gear to update it.";
   return;
  }
  enchants[index]=next;
 }
 settings.enchants=savedEnchants(enchants,enchants.length);
 for(const [index,next] of draft.changes)draft.slots.get(index).current=next;
 draft.changes.clear();
 updateEnchantSlots();
 $("enchant-feedback").textContent="Enchants saved.";
 render();
 focusEnchantChoice();
});
enchantDialog.addEventListener("close",()=>{
 if(enchantDialog.open)return;
 const index=enchantDraft?.index;
 enchantDraft=undefined;
 $("gear").querySelector('[data-gear-slot="'+index+'"] .slot-enchant')?.focus({preventScroll:true});
});
function eligible(i){return canPlanItem(i,profile(),settings)}
function normalizePicks(){
 const {byId}=catalogIndex();
 if(inferHandMode){
  const main=picks[profile().slots.indexOf("Main Hand")];
  if(main){settings.twoHandMode=main.slot==="Two-Hand";inferHandMode=false;configureHands();renderWeightControls();}
 }
 const next=normalizeEquipped(picks.map(i=>byId.get(i?.id)||null),profile(),settings,Date.now(),locks,true);
 pendingIds=pendingAfterEdit(pendingIds,picks,next);
 if(!pendingIds){
  const lost=locks.filter(j=>!next[j]);
  if(lost.length){lockNotice="Removed "+lost.length+" locked item(s) no longer valid in the current catalog or character.";locks=locks.filter(j=>next[j]);}
 }
 picks=next;
}
function characterIcon(option){
 if(option.secondaryIcon){
  const first=characterIcon({...option,secondaryIcon:null}),second=characterIcon({icon:option.secondaryIcon});
  first.setAttribute("style","position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:0;clip-path:polygon(0 0,100% 0,0 100%);box-shadow:none");
  second.setAttribute("style","position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:0;clip-path:polygon(100% 0,100% 100%,0 100%);box-shadow:none");
  return node("span",{class:"character-icon",style:"position:relative;overflow:hidden","aria-hidden":"true"},[first,second]);
 }
 return node("img",{class:"character-icon",src:"https://wow.zamimg.com/images/wow/icons/medium/"+option.icon+".jpg",alt:"",width:28,height:28,onerror:event=>{const img=event.currentTarget;if(!img.dataset.fallback){img.dataset.fallback="1";img.src="https://wow.zamimg.com/images/wow/icons/medium/inv_misc_questionmark.jpg";}}});
}
function renderCharacter(){
 const choices=characterChoices(settings);
 for(const field of ["class","spec","race","faction"]){
  const group=choices[field];
  const visibleOptions=field==="race"&&raceFactionFilter.checked?
   group.choices.filter(option=>option.description===choices.faction.selected):group.choices;
  const control=$("character-"+field);
  const trigger=control.querySelector("summary");
  const list=trigger?control.querySelector(".character-picker-options"):control;
  if(trigger){
   const selected=group.choices.find(option=>option.value===group.selected);
   trigger.replaceChildren(characterIcon(selected),node("span",{id:"character-"+field+"-value",text:selected.label}));
  }
  list.replaceChildren(...visibleOptions.map(option=>{
   const selected=group.selected===option.value;
   return node("button",{type:"button",class:"character-choice"+(selected?" selected":""),"aria-pressed":selected,title:option.description?option.label+" · "+option.description:option.label,"data-value":option.value,onClick:()=>applyCharacter(field,option.value)},[characterIcon(option),node("span",{text:option.label})]);
  }));
 }
}
function applyCharacter(field,value){
 const control=$("character-"+field);
 const trigger=control.querySelector("summary");
 if(trigger){
  trigger.focus({preventScroll:true});
  control.open=false;
 }
 const next=selectCharacter(settings,field,value,PROFILES,field==="class"?rememberedSpec(value):undefined);
 if(!next||next.profile===settings.profile&&next.race===settings.race)return;
 if(next.profile===settings.profile&&locks.length&&(unresolvedLocks()||locks.some(j=>!lockedItemAllowed(picks[j],PROFILES[next.profile],{...settings,...next})))){
  lockNotice="Unlock incompatible or unresolved items before changing character.";render();return;
 }
 if(next.profile!==settings.profile){
  switchSet(remembered(next.profile,next.race));
 }else{
  settings.race=next.race;renderCharacter();changed();
 }
 // Keep keyboard focus in the updated control group.
 if(!trigger)control.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
}
function syncCraftedFilter(){
 const avoiding=settings.craftedMode!=="include";
 $("avoidEpicCrafted").checked=avoiding;
 $("all-crafted-option").hidden=!avoiding;
 $("avoidAllCrafted").checked=settings.craftedMode==="avoidAll";
}
function renderHunterTalents(){
 const p=profile();
 $("hunter-talents").hidden=!p.hunterSpec;
 $("shot-order-control").hidden=p.hunterSpec!=="mm";
 $("shot-order").value=settings.shotOrder??"arcane";
 $("single-talent").hidden=!!p.hunterSpec||p.role==="healer";
 $("extraHit").hidden=p.role==="healer";$("extraHit").previousElementSibling.hidden=p.role==="healer";$("hit-mode").closest("label").hidden=p.role==="healer";
 $("front").closest("label").hidden=!!p.hunterSpec||!!p.spellCaster||p.role==="healer";
 if(!p.hunterSpec)return;
 const tree=hunterTrees[Number($("hunter-tree").value)];
 const ranks=settings.hunterTalents;
 $("hunter-points").textContent=spentRanks(ranks);
 $("hunter-pet-talents").textContent=ranks.loneWolf?"Lone Wolf estimate assumes no active pet.":"Pet talent bonuses: +"+3*(ranks.unleashedFury||0)+"% damage from Unleashed Fury, +"+2*(ranks.ferocity||0)+"% crit from Ferocity.";
 $("hunter-ranks").replaceChildren(...tree.talents.map(t=>{
  const rank=ranks[t.key]||0;
  const adjust=delta=>{
   const next={...ranks,[t.key]:rank+delta};
   const button=node("button",{type:"button",text:delta>0?"+":"−","aria-label":(delta>0?"Add":"Remove")+" a point in "+t.name,onClick:()=>{
    settings.hunterTalents=next;
    renderHunterTalents();changed();
   }});
   button.disabled=!validHunterRanks(next);
   return button;
  };
  const link=node("a",{href:"https://www.wowhead.com/forever/spell="+t.spell,target:"_blank",rel:"noopener noreferrer",text:t.name,title:"Tier "+(t.row+1)+" · "+(5*t.row)+" earlier points required"});
  return node("div",{class:"hunter-rank"},[link,adjust(-1),node("output",{text:rank+"/"+t.max}),adjust(1)]);
 }));
}
$("hunter-tree").addEventListener("change",renderHunterTalents);
$("hunter-preset").addEventListener("click",()=>{settings.hunterTalents=hunterPreset(profile().hunterSpec);renderHunterTalents();changed();});
$("hunter-clear").addEventListener("click",()=>{settings.hunterTalents={};renderHunterTalents();changed();});
function configureHands(){
 const p=profile(),twoHand=settings.twoHandMode===true;
 $("def-cap-wrap").hidden=!supportsDefenseCapMode(p);
 $("def-cap-mode").setAttribute("aria-pressed",String(settings.defenseCapMode===true));
 $("rogue-mode-wrap").hidden=settings.profile!=="rogue-daggers";
 const sub=settings.rogueMode==="sub";
 $("rogue-mode").textContent=sub?"Sub":"Ass";
 $("rogue-mode").setAttribute("aria-label",sub?"Subtlety active. Switch to Assassination.":"Assassination active. Switch to Subtlety.");
 $("two-hand-wrap").hidden=!supportsTwoHandMode(p);
 $("two-hand-mode").setAttribute("aria-pressed",String(twoHand));
 const slots=p.slots.flatMap((name,j)=>{
  if(twoHand&&name==="Off Hand")return [];
  const label=twoHand&&name==="Main Hand"?"Two-Hand":p.slots.indexOf(name)===p.slots.lastIndexOf(name)?name:name+" "+p.slots.slice(0,j+1).filter(v=>v===name).length;
  return [["slot-"+j,label]];
 });
 options($("slot"),[["","All slots"],...slots]);$("slot").value=activeIndex===null?slot:"slot-"+activeIndex;
}
$("rogue-mode").addEventListener("click",()=>{
 if(settings.profile!=="rogue-daggers")return;
 settings.rogueMode=settings.rogueMode==="sub"?"ass":"sub";
 configureHands();renderWeightControls();changed();
});
$("def-cap-mode").addEventListener("click",()=>{
 if(!supportsDefenseCapMode(profile()))return;
 settings.defenseCapMode=!settings.defenseCapMode;
 $("def-cap-mode").setAttribute("aria-pressed",String(settings.defenseCapMode));
 lockNotice="";changed();
});
$("two-hand-mode").addEventListener("click",()=>{
 const p=profile();
 if(!supportsTwoHandMode(p))return;
 const enabled=!settings.twoHandMode;
 const next={...settings,twoHandMode:enabled};
 const hand=j=>["Main Hand","Off Hand"].includes(p.slots[j]);
 const removes=j=>picks[j]&&hand(j)&&!allowsWeaponMode(picks[j],p,next);
 if(locks.some(removes)||pendingIds?.some((id,j)=>id&&!picks[j]&&hand(j))){
  lockNotice="Restore or unlock your equipped hand slots before changing weapon mode.";render();return;
 }
 for(let j=0;j<p.slots.length;j++)if(removes(j)){picks[j]=null;if(pendingIds)pendingIds[j]=null;}
 if(enabled&&slot==="Off Hand"){activeIndex=null;slot="";}
 inferHandMode=false;settings.twoHandMode=enabled;lockNotice="";configureHands();renderWeightControls();changed();
});
function configure(){
 showSets();
 const p=profile();
 renderCharacter();
 if(p.hunterSpec){
  options($("hunter-tree"),hunterTrees.map((tree,j)=>[String(j),tree.name]));
  $("hunter-tree").value=p.hunterSpec==="bm"?"0":p.hunterSpec==="sv"?"2":"1";
 }
 renderHunterTalents();
 $("talent").max=p.talent.max;
 $("extraHit").max=p.spellCaster?p.spellHit:8;
 $("maelstrom-control").hidden=!p.maelstromSpellHit;
 if(p.maelstromSpellHit)$("maelstrom").value=settings.maelstromRank;
 for(const k of ["talent","extraHit","rank","rep","quality","requiredStat"]){$(k).value=settings[k]}
 for(const k of ["front","avoidT05","avoidT05Bosses","avoidBoeWorldEpics","allowDarkmoonCards","avoidRareDungeonEpics","raidsEnabled","weaponRawStats","trinketRawStats"])$(k).checked=settings[k];
 $("talent-label").textContent=displayText(p.talent.name)+" talent";
 $("hit-mode").checked=settings.hitMode==="world";$("bonus-defense-wrap").hidden=p.role!=="tank";$("bonus-defense").value=settings.bonusDefense;
 const checks=(id,values,key)=>$(id).replaceChildren(...values.map(v=>{const input=node("input",{type:"checkbox"});input.checked=settings[key].includes(v);input.addEventListener("change",()=>{settings[key]=input.checked?[...new Set([...settings[key],v])]:settings[key].filter(x=>x!==v);changed()});return node("label",{class:"check"},[input,document.createTextNode(v)])}));
 syncCraftedFilter();
 checks("types",TYPES.filter(t=>t!=="Crafted"),"types");checks("armor",p.armor,"armor");
 options($("requiredStat"),[["","Any stat"],...Object.entries(statNames).filter(([key])=>requiredItemStat(key)===key).map(([key,label])=>[key,key==="weaponSkill"?"Weapon skill":label])]);$("requiredStat").value=settings.requiredStat;
 configureHands();
 renderWeightControls();
}
function renderWeightControls(){
 refreshWeightPresetChoices();
 $("show-set-bonus-ep").checked=settings.showSetBonusEP;
 const p=profile(),preset=tankPreset(p,settings.tankPreset),defaults=defaultStatWeights(p,preset),weights=effectiveStatWeights(p,settings);
 $("tank-presets").hidden=!preset;
 if(preset){$("tank-presets").replaceChildren(...TANK_PRESETS.map(mode=>node("button",{type:"button",class:"tank-preset"+(preset===mode?" selected":""),text:mode[0].toUpperCase()+mode.slice(1),"aria-pressed":preset===mode,onClick:()=>{settings.tankPreset=mode;settings.customWeights={};renderWeightControls();changed();}})));}
 const weightName=k=>{
  if(p.hunterSpec&&k==="dps")return p.meleeHunter?"Melee weapon DPS":"Ranged weapon DPS";
  if(p.dualWield&&k==="dps")return "Main-hand weapon DPS";
  if(k==="offhandDps")return "Off-hand weapon DPS";
  if(k==="overcapHit")return settings.hitMode==="world"?"Hit after 5% (inactive)":p.dualWield?"Hit after ability cap":statNames[k];
  return statNames[k]||k;
 };
 const entries=Object.entries(weights),custom=Object.keys(sanitizeWeightOverrides(p,settings.customWeights,preset,settings)).length>0;
 $("weights").replaceChildren(...entries.flatMap(([k,v])=>[
  node("span",{text:weightName(k)}),node("b",{text:fmt(v),class:v!==defaults[k]?"custom-weight":""})
 ]));
 $("weight-mode").textContent=(preset?" · "+preset[0].toUpperCase()+preset.slice(1):"")+(custom?" · Custom":"");
 function weightField(k,v,name,baseline){
  const id="weight-"+k;
  const input=node("input",{type:"number",id,"data-weight-key":k,value:v,min:Math.min(0,baseline),max:MAX_STAT_WEIGHT,step:"any",required:"","aria-label":name+" weight",title:"Default: "+baseline});
  const adjust=direction=>{input.value=String(stepWeight(input.valueAsNumber,direction,MAX_STAT_WEIGHT));};
  input.addEventListener("keydown",event=>{
   if(event.key==="ArrowUp"||event.key==="ArrowDown"){event.preventDefault();adjust(event.key==="ArrowUp"?1:-1);}
  });
  const arrow=(direction)=>node("button",{type:"button",class:"weight-arrow",text:direction===1?"▴":"▾","aria-label":(direction===1?"Increase ":"Decrease ")+name+" weight by 0.1",title:direction===1?"Increase by 0.1":"Decrease by 0.1",onClick:()=>adjust(direction)});
  return node("div",{class:"weight-field"},[
   node("label",{for:id,text:name}),
   node("div",{class:"weight-stepper"},[input,node("div",{class:"weight-arrows"},[arrow(1),arrow(-1)])])
  ]);
 }
 $("weight-fields").replaceChildren(...entries.map(([k,v])=>weightField(k,v,weightName(k),defaults[k]??0)));
 const abilities=tierOneAbilityWeights(p,settings.customWeights,settings);
 $("ability-fields").replaceChildren(...Object.entries(tierOneAbilityWeights(p,{},settings)).map(([key,ability])=>
  weightField(key,abilities[key].ep,ability.name+" (EP)",ability.ep)));
 for(const input of $("ability-fields").querySelectorAll("[data-weight-key]")){
  if(!abilities[input.dataset.weightKey].custom)input.dataset.automatic=input.value;
 }
 $("weight-reset").disabled=!custom;
 $("weight-feedback").textContent=custom?"Custom weights active.":preset?"Preset weights active.":"Default weights active.";
}
function selectedWeightPreset(){
 const id=$("weight-preset-choice").value;
 return library.weightPresets(settings.profile).find(preset=>preset.id===id);
}
function refreshWeightPresetChoices(selected=$("weight-preset-choice").value){
 const picker=$("weight-preset-choice");
 const entries=library.weightPresets(settings.profile);
 options(picker,[["","Choose a preset"],...entries.map(({id,name})=>[id,name])]);
 picker.value=entries.some(entry=>entry.id===selected)?selected:"";
 $("weight-preset-load").disabled=$("weight-preset-delete").disabled=!picker.value;
}
function weightEditorDraft(){
 const form=$("weight-form");
 if(!form.reportValidity())return null;
 const inputs=[...form.querySelectorAll("[data-weight-key]")];
 return {tankPreset:settings.tankPreset,weights:Object.fromEntries(inputs
  .filter(input=>input.dataset.automatic!==input.value)
  .map(input=>[input.dataset.weightKey,input.valueAsNumber]))};
}
function applyWeightPreset(preset){
 const p=profile();
 settings.tankPreset=tankPreset(p,preset.tankPreset);
 settings.customWeights=sanitizeWeightOverrides(p,preset.weights,settings.tankPreset,settings);
 renderWeightControls();
 refreshWeightPresetChoices(preset.id);
 changed();
 $("weight-feedback").textContent="Applied “"+preset.name+"”.";
}
let weightDialogState;
function openWeightPresetDialog(mode){
 const selected=selectedWeightPreset();
 let draft;
 if(mode==="save"||mode==="export"&&!selected){
  draft=weightEditorDraft();
  if(!draft)return;
 }
 weightDialogState={mode,profile:settings.profile,selected,draft,imported:null};
 $("weight-dialog-title").textContent={
  save:"Save stat weight preset",import:"Import stat weights",export:"Export stat weights",delete:"Delete stat weight preset"
 }[mode];
 $("weight-dialog-status").textContent="";
 $("weight-import-input").hidden=mode!=="import";
 $("weight-import-preview").hidden=true;
 $("weight-name-wrap").hidden=mode!=="save";
 $("weight-preset-export").hidden=mode!=="export";
 $("weight-delete-message").hidden=mode!=="delete";
 $("weight-dialog-update").hidden=mode!=="save"||!selected;
 const submit=$("weight-dialog-submit");
 submit.hidden=mode==="export";
 submit.textContent=mode==="import"?"Preview import":mode==="delete"?"Delete preset":"Save as new";
 $("weight-preset-name").value=mode==="save"?selected?.name||"":"";
 if(mode==="import"){
  $("weight-import-text").value="";
  $("weight-preset-file").value="";
  $("weight-import-choice-wrap").hidden=true;
 }
 if(mode==="export"){
  $("weight-export-text").value=exportWeightPreset(settings.profile,selected||{...draft,name:(currentName+" weights").slice(0,60)});
 }
 if(mode==="delete")$("weight-delete-message").textContent="Delete “"+selected.name+"” from your preset list?";
 $("weight-preset-dialog").showModal();
 const target={save:"weight-preset-name",import:"weight-import-text",export:"weight-export-text",delete:"weight-dialog-submit"}[mode];
 $(target).focus();
 if(mode==="export")$(target).select();
}
function previewWeightImport(index=0){
 const imported=importWeightPreset($("weight-import-text").value,profile(),settings,index);
 weightDialogState.imported=imported;
 $("weight-preset-name").value=imported.name;
 $("weight-name-wrap").hidden=false;
 $("weight-import-preview").hidden=false;
 $("weight-import-choice-wrap").hidden=(imported.choices?.length??0)<2;
 if(imported.choices){
  options($("weight-import-choice"),imported.choices.map((name,index)=>[String(index),name]));
  $("weight-import-choice").value=String(index);
 }
 const entries=Object.entries(imported.mapped);
 $("weight-preview-stats").replaceChildren(...entries.map(([key,value])=>
  node("span",{text:(statNames[key]||key)+" · "+fmt(value)})));
 $("weight-import-summary").textContent=imported.source+" · "+entries.length+" supported weights."+
  (imported.source==="Gear Monkey"?"":" Unlisted stat weights are set to zero.");
 const skipped=imported.skipped;
 $("weight-import-skipped").hidden=!skipped.length;
 $("weight-import-skipped").textContent=skipped.length?"Skipped "+skipped.slice(0,18).join(", ")+
  (skipped.length>18?" and "+(skipped.length-18)+" more":"")+".":"";
 $("weight-dialog-submit").textContent="Save and apply";
 $("weight-dialog-status").textContent="";
}
$("weight-preset-choice").addEventListener("change",event=>refreshWeightPresetChoices(event.currentTarget.value));
$("weight-preset-load").addEventListener("click",()=>{
 const preset=selectedWeightPreset();
 if(preset)applyWeightPreset(preset);
});
$("weight-preset-save").addEventListener("click",()=>openWeightPresetDialog("save"));
$("weight-preset-import-open").addEventListener("click",()=>openWeightPresetDialog("import"));
$("weight-preset-export-open").addEventListener("click",()=>openWeightPresetDialog("export"));
$("weight-preset-delete").addEventListener("click",()=>openWeightPresetDialog("delete"));
$("weight-import-text").addEventListener("input",()=>{
 weightDialogState.imported=null;
 $("weight-import-preview").hidden=$("weight-name-wrap").hidden=true;
 $("weight-dialog-submit").textContent="Preview import";
 $("weight-dialog-status").textContent="";
});
$("weight-import-choice").addEventListener("change",event=>{
 try{previewWeightImport(Number(event.currentTarget.value));}
 catch(error){$("weight-dialog-status").textContent=error.message;}
});
$("weight-preset-file").addEventListener("change",async event=>{
 const file=event.currentTarget.files?.[0],state=weightDialogState;
 if(!file)return;
 try{
  if(file.size>MAX_WEIGHT_IMPORT_LENGTH*4)throw new Error("The weights file is too large.");
  const content=await file.text();
  if(state!==weightDialogState||!$("weight-preset-dialog").open)return;
  $("weight-import-text").value=content;
  $("weight-import-text").dispatchEvent(new Event("input"));
  previewWeightImport();
 }catch(error){
  if(state===weightDialogState)$("weight-dialog-status").textContent=error.message;
 }
});
$("weight-preset-form").addEventListener("submit",event=>{
 event.preventDefault();
 const state=weightDialogState;
 if(!state||state.profile!==settings.profile)return;
 try{
  if(state.mode==="delete"){
   library.removeWeightPreset(settings.profile,state.selected.id);
   refreshWeightPresetChoices("");
   $("weight-feedback").textContent="Removed “"+state.selected.name+"” from presets.";
  }else if(state.mode==="import"&&!state.imported){
   previewWeightImport();
   $("weight-preset-name").focus();
   return;
  }else if(state.mode==="save"||state.mode==="import"){
   const name=$("weight-preset-name").value.trim();
   if(!name){$("weight-preset-name").focus();throw new Error("Enter a preset name.");}
   const overwrite=event.submitter?.id==="weight-dialog-update"?state.selected?.id:undefined;
   const preset=library.saveWeightPreset(settings.profile,{...(state.imported||state.draft),name},overwrite);
   if(!preset)throw new Error("The preset is no longer available. Reopen the preset editor.");
   if(state.mode==="import")applyWeightPreset(preset);
   else {
    refreshWeightPresetChoices(preset.id);
    $("weight-feedback").textContent="Saved preset “"+preset.name+"”.";
   }
  }else return;
  $("weight-preset-dialog").close();
 }catch(error){$("weight-dialog-status").textContent=error.message;}
});
$("weight-export-copy").addEventListener("click",async()=>{
 const input=$("weight-export-text");
 try{
  await navigator.clipboard.writeText(input.value);
  $("weight-dialog-status").textContent="Weights copied.";
 }catch{
  input.focus();input.select();
  $("weight-dialog-status").textContent="The JSON is selected. Use your browser’s copy command.";
 }
});
$("weight-export-download").addEventListener("click",()=>{
 const url=URL.createObjectURL(new Blob([$("weight-export-text").value],{type:"application/json"}));
 const link=node("a",{href:url,download:"gear-monkey-"+settings.profile+"-weights.json"});
 link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
});
window.addEventListener("storage",event=>{
 if(event.key===library.weightPresetsKey(settings.profile))refreshWeightPresetChoices();
});
function raidControls(){
 const crafts=$("includeRaidCrafts");
 crafts.checked=includesCraftedTierItems(settings);
 crafts.disabled=settings.craftedMode==="avoidAll";
 $("raids").replaceChildren(...Object.entries(RAIDS).map(([raid,date])=>{
  const unlocked=Date.now()>=Date.parse(date),input=node("input",{type:"checkbox"});input.checked=settings.raids.includes(raid);input.disabled=!settings.raidsEnabled;
  input.addEventListener("change",()=>{settings.raids=input.checked?[...new Set([...settings.raids,raid])]:settings.raids.filter(r=>r!==raid);changed()});
  return node("div",{},[node("label",{class:"check"},[input,document.createTextNode(raid)]),...(unlocked?[]:[node("div",{class:"lock",text:"Scheduled unlock: "+new Date(date).toLocaleString()})])]);
 }));
}
function details(i){return formatItemStats(i,statNames,fmt);}
const equipStatColor="color:#00ff00";
const baseGearStats=new Set(["str","agi","int","sta","spirit","armor","dps","blockValue","resist","arcaneRes","fireRes","frostRes","natureRes","shadowRes"]);
function gearStatLine(i){
 const keys=Object.entries(i.stats||{}).filter(([,v])=>v!==0).map(([k])=>k);
 return node("div",{class:"statline"},details(i).split(" · ").flatMap((text,index)=>{
  const key=keys[index];
  const special=key?!baseGearStats.has(key):text==="Special effect"||/\bvs \S/.test(text);
  const part=node("span",{text,style:special?equipStatColor:null});
  return index?[" · ",part]:[part];
 }));
}
// Do not apply gear-list typography to native tooltip text.
function nativeTipNode(tag,text,cls="",style=null){
 const element=node(tag,{class:cls,style});
 element.textContent=tooltipSentenceBreaks(text);
 return element;
}
function tooltipStatLines(text){
 return tooltipDisplayLines(text).filter(line=>line.trim()).map(raw=>{
  const line=nativeTooltipLine(raw.trim()),kind=tooltipStatKind(line);
  const speed=line.match(/^(.+?\bdamage)\s+Speed\s+([\d.]+)$/i);
  if(speed)return node("div",{class:"tip-slot"},[nativeTipNode("span",speed[1]),nativeTipNode("span","Speed "+speed[2])]);
  if(/^Classes:\s*/i.test(line)){
   const names=line.replace(/^Classes:\s*/i,"").split(/,\s*/);
   return node("div",{class:"tip-row"},["Classes: ",...names.flatMap((name,index)=>[...(index?[", "]:[]),nativeTipNode("span",name,"",tooltipClassColors[name]?"color:"+tooltipClassColors[name]:null)])]);
  }
  return nativeTipNode("div",line,"tip-row",kind==="special"?equipStatColor:kind==="source"?"color:#fff":null);
 });
}
const signed=value=>(value>0?"+":"")+fmt(value);
function setValueSuffix(effect,sign=1){
 if(!effect)return "";
 const values=[];
 if(effect.dps!==undefined)values.push(signed(sign*effect.dps)+" reference DPS");
 if(settings.showSetBonusEP)values.push(signed(sign*effect.points)+" EP"+(effect.custom?" (custom)":""));
 return values.length?" · "+values.join(" · "):"";
}
function setChanges(before,after,planned){
 const changes=[];
 function difference(list,other,gear,label,sign){
  for(const effect of list){
   if(other.some(e=>e.set===effect.set&&e.key===effect.key&&e.pieces===effect.pieces))continue;
   const item=gear.find(i=>i&&Number(i.tooltipSetId)===effect.set);
   const name=item?.tooltip?itemTooltip(item,gear).set?.name:effect.key;
   changes.push([label,name,effect.pieces+"-piece"].filter(Boolean).join(" ")+setValueSuffix(effect,sign));
  }
 }
 difference(before,after,picks,"Breaks",-1);
 difference(after,before,planned,"Completes",1);
 return changes;
}
function showTip(e,i){
 const tip=itemTooltip(i,picks),t=$("tooltip");
 const line=(text,cls)=>nativeTipNode("div",text,cls||"");
 const set=tip.set;
 const values=set?matchBonusValues(set.bonuses,previewSetEffects(profile(),settings,picks,i)):[];
 function bonusLine(bonus,index){
  return line(bonus.text+setValueSuffix(values[index]),bonus.active?"tip-active":"tip-inactive");
 }
 t.replaceChildren(itemArtwork(i,true,true),node("div",{class:"tip-panel"},[
  nativeTipNode("b",i.name,"q"+i.quality),
  ...(tip.bind?[line(tip.bind)]:[]),
  ...tip.header.map(text=>line(text)),
  node("div",{class:"tip-slot"},[nativeTipNode("span",tip.slot),nativeTipNode("span",tip.type)]),
  ...tooltipBodyGroups(tip.body.join("\n")).flatMap((group,index)=>group.length?[node("div",{class:index===1?"tip-effects":index===2?"tip-source":""},tooltipStatLines(group.join("\n")))]:[]),
  ...(set?[line(set.name+" ("+set.count+"/"+set.total+")","tip-set"),
   ...set.pieces.map(piece=>line(piece.name,piece.equipped?"tip-worn":"tip-inactive")),
   node("div",{class:"tip-bonuses"},set.bonuses.map(bonusLine)),
   node("div",{},tooltipStatLines(tip.tail.join("\n").trim()))]:[]),
  ...(tip.sources.length?[line(tip.sources.join("\n"),"tip-source")]:[])]));
 t.style.display="block";
 positionTip(e);
}
function positionTip(e){
 const t=$("tooltip");
 if(t.style.display!=="block")return;
 const width=document.documentElement.clientWidth,height=document.documentElement.clientHeight;
 const position=e.type==="focus"
  ?itemTooltipPosition(e.currentTarget.getBoundingClientRect(),t.offsetWidth,t.offsetHeight,width,height)
  :pointerTooltipPosition(e.clientX,e.clientY,t.offsetWidth,t.offsetHeight,width,height);
 t.style.left=position.left+"px";t.style.top=position.top+"px";
}
function hideTip(){$("tooltip").style.display="none"}
window.addEventListener("resize",hideTip);
function itemArtwork(i,eager=false,tooltip=false){
 const art=node("span",{class:"item-art item-loading"+(tooltip?" tip-art":""),"aria-hidden":"true","aria-busy":"true"});
 const finish=()=>{art.classList.remove("item-loading");art.removeAttribute("aria-busy");};
 const candidates=itemIconCandidates(i,cachedItemIcons,reviewedItemIcons);let attempt=0;
 const img=node("img",{class:"icon q"+i.quality,alt:"",loading:eager?"eager":"lazy",decoding:"async",onload:finish,onerror:()=>{
  if(++attempt<candidates.length){img.src=candidates[attempt];return;}
  finish();
  art.classList.add("item-art-missing");
 }});
 art.append(img);
 img.src=candidates[attempt];
 return art;
}
function itemLink(i,icon=false,eager=false){
 const a=node("a",{href:"https://www.wowhead.com/forever/item="+(i.baseItemId||i.id),target:"_blank",rel:"noopener noreferrer",class:icon?"":"itemname q"+i.quality,"aria-label":i.name+" on Wowhead Forever"});
 if(icon)a.append(itemArtwork(i,eager));else a.textContent=displayText(i.name);
 a.addEventListener("click",e=>e.stopPropagation());a.addEventListener("mouseenter",e=>showTip(e,i));a.addEventListener("mousemove",positionTip);a.addEventListener("mouseleave",hideTip);a.addEventListener("focus",e=>showTip(e,i));a.addEventListener("blur",hideTip);return a;
}
function sourceText(i,allSources=false){
 const tokenRaid=i.tierOneVariant==="dropped"&&i.routes.find(r=>r.type==="Raid")?.raidDependencies?.[0];
 if(tokenRaid)return tokenRaid;
 const sources=i.routes.filter(r=>allSources||eligible({...i,routes:[r]})).map(r=>r.label);
 if(i.tierOneVariant==="crafted")return ["Crafted",sources[0]?.split(" · ")[0]].filter(Boolean).join(" · ");
 return sources.join(" / ");
}
function updateWishButton(button){
 const entry=wishes.get(Number(button.dataset.wishId));
 const state=entry?.acquired?"acquired":entry?"needed":"new";
 const symbol=entry?.acquired?"✓":entry?"★":"☆";
 const action=entry?"Remove from wishlist":"Add to wishlist";
 button.dataset.state=state;
 button.textContent=symbol+(button.classList.contains("wish-compact")?"":entry?.acquired?" Acquired":entry?" Listed":" Wishlist");
 button.title=action+(entry?.acquired?" (acquired)":"");
 button.setAttribute("aria-label",button.title+" · "+button.dataset.wishName);
}
function wishButton(item,compact=false){
 const button=node("button",{type:"button",class:"wish-button"+(compact?" wish-compact":""),
  "data-wish-id":item.id,"data-wish-name":item.name,onClick:event=>{
   event.stopPropagation();
   if(wishes.has(item.id))changeWishlist({remove:item.id});
   else changeWishlist({add:[item]});
  }});
 updateWishButton(button);
 return button;
}
function changeWishlist(change){
 wishes=library.updateWishlist(settings.profile,currentId,change);
 for(const button of document.querySelectorAll(".wish-button"))updateWishButton(button);
 renderWishlist();
}
const gearingTabs=[$("gear-finder-tab"),$("wishlist-tab")];
function selectGearingTab(selected){
 hideTip();
 for(const tab of gearingTabs){
  const active=tab===selected;
  tab.setAttribute("aria-selected",String(active));
  tab.tabIndex=active?0:-1;
  $(tab.getAttribute("aria-controls")).hidden=!active;
 }
 if(selected===$("wishlist-tab"))renderWishlist();
}
function renderWishlist(){
 const entries=[...wishes.values()],done=entries.filter(i=>i.acquired).length;
 $("wish-count").textContent=entries.length?done+"/"+entries.length:"";
 if($("wishlist").hidden)return;
 const list=$("wish-list"),filter=$("wish-filter").value;
 const focusIndex=[...list.children].findIndex(row=>row.contains(document.activeElement));
 const visible=entries.filter(i=>filter==="all"||i.acquired===(filter==="acquired"));
 $("wish-set").textContent=currentName+" · "+profile().name;
 $("wish-summary").textContent=done+" of "+entries.length+" acquired";
 $("wish-progress").max=entries.length||1;
 $("wish-progress").value=done;
 $("wish-gear").disabled=!picks.some(i=>i&&!wishes.has(i.id));
 $("wish-storage").textContent=library.hasUnsaved()?"Browser storage unavailable. Changes may be lost when you close this tab.":"Saved for this gear set in this browser. Shared links omit your wishlist.";
 $("wish-empty").hidden=visible.length>0;
 $("wish-empty").textContent=!entries.length?"Use ☆ on a gear slot or gearing option to start your wishlist.":filter==="needed"?"All items acquired!":"No items marked acquired yet.";
 const {byId}=catalogIndex();
 list.replaceChildren(...visible.map(({id,name,acquired})=>{
  const item=byId.get(id);
  const source=item&&(sourceText(item,true)||item.sourceLabels?.join(" / ")||"Source pending");
  const info=item?[node("a",{class:"itemname q"+item.quality,href:"https://www.wowhead.com/forever/item="+(item.baseItemId||id),target:"_blank",rel:"noopener noreferrer",text:item.name}),
   node("div",{class:"source",text:[item.slot,source].filter(Boolean).join(" · ")})]:
   [node("span",{text:name}),node("div",{class:"source",text:"Item #"+id+" · Outside current catalog"})];
  const toggle=node("button",{type:"button",id:"wish-check-"+id,class:"wish-check","aria-pressed":acquired,
   "aria-label":"Acquired · "+name,text:acquired?"✓ Acquired":"Mark acquired",title:acquired?"Mark as still needed":"Mark acquired",
   onClick:()=>changeWishlist({itemId:id,acquired:!acquired})});
  const remove=node("button",{type:"button",class:"wish-remove","aria-label":"Remove from wishlist · "+name,title:"Remove from wishlist",text:"×",
   onClick:()=>changeWishlist({remove:id})});
  return node("li",{},[item?itemArtwork(item):node("span",{class:"emptyIcon",text:"?"}),node("div",{},info),node("div",{class:"wish-actions"},[toggle,remove])]);
 }));
 if(focusIndex>=0)(list.children[Math.min(focusIndex,visible.length-1)]?.querySelector(".wish-check")||$("wish-filter")).focus();
}
for(const tab of gearingTabs){
 tab.addEventListener("click",()=>selectGearingTab(tab));
 tab.addEventListener("keydown",event=>{
  const index=gearingTabs.indexOf(tab);
  const next={
   ArrowLeft:(index-1+gearingTabs.length)%gearingTabs.length,
   ArrowRight:(index+1)%gearingTabs.length,
   Home:0,
   End:gearingTabs.length-1
  }[event.key];
  if(!Number.isInteger(next))return;
  event.preventDefault();
  selectGearingTab(gearingTabs[next]);
  gearingTabs[next].focus();
 });
}
$("wish-filter").addEventListener("change",renderWishlist);
$("wish-gear").addEventListener("click",()=>{
 $("wish-filter").value="all";
 changeWishlist({add:picks});
});
window.addEventListener("storage",event=>{
 if(event.key===library.wishlistKey(currentId)){
  wishes=library.wishlist(currentId);
  for(const button of document.querySelectorAll(".wish-button"))updateWishButton(button);
  renderWishlist();
 }
});
function attachMetricTooltip(card,id,lines){
 card.classList.add("metric-with-tooltip");
 card.tabIndex=0;
 card.setAttribute("aria-describedby",id);
 card.append(node("dl",{class:"raw-help metric-tooltip",id,role:"tooltip"},lines.flatMap(([label,value])=>[
  node("dt",{text:label}),node("dd",{text:value})
 ])));
}
function toggleAutoFillExclusion(id,name){
 if(autoFillExclusions.has(id))autoFillExclusions.delete(id);
 else autoFillExclusions.set(id,name);
 render();
}
function renderAutoFillExclusions(){
 $("blacklist-empty").hidden=autoFillExclusions.size>0;
 $("exclusions-list").replaceChildren(...[...autoFillExclusions].map(([id,name])=>
  node("li",{},[node("span",{text:name}),node("button",{type:"button",text:"Remove","aria-label":"Remove "+name+" in Autofill",onClick:()=>toggleAutoFillExclusion(id,name)})])
 ));
}
let rankingCache=null,activeSimulation=null;
const downrankingDialog=$("downranking-dialog"),downrankingFrame=$("downranking-frame");
const downrankingPath=/* DOWNRANKING_PATH */"./downranking/";
let downrankingStats=null,downrankingProfile=null,lastDownrankingUpdate=null;
let downrankingLayout=null;
function syncDownranking(){
 if(!downrankingStats||!downrankingDialog.open)return;
 const {profile:spec,...stats}=downrankingStats;
 const update=JSON.stringify(downrankingStats);
 if(update===lastDownrankingUpdate)return;
 lastDownrankingUpdate=update;
 if(spec!==downrankingProfile){
  downrankingProfile=spec;
  downrankingLayout?.disconnect();
  downrankingFrame.style.removeProperty("--downranking-height");
  downrankingFrame.setAttribute("aria-busy","true");
  $("downranking-loading").hidden=false;
  downrankingFrame.src=downrankingPath+"?spec="+encodeURIComponent(spec)+"#"+new URLSearchParams(stats);
 }else if(downrankingFrame.getAttribute("aria-busy")==="false"){
  downrankingFrame.contentWindow.postMessage({type:"gear-monkey:healer-stats",...stats},location.origin);
 }
}
window.addEventListener("message",event=>{
 if(event.source!==downrankingFrame.contentWindow||event.origin!==location.origin||
    event.data?.type!=="gear-monkey:downranking-ready"||event.data.spec!==downrankingProfile)return;
 const calculator=downrankingFrame.contentDocument;
 const content=calculator.querySelector("main"),credits=calculator.querySelector(".calculator-credits");
 downrankingLayout?.disconnect();
 downrankingLayout=new ResizeObserver(()=>{
  if(!downrankingDialog.open||downrankingFrame.contentDocument!==calculator)return;
  const height=credits.getBoundingClientRect().bottom-content.getBoundingClientRect().top;
  downrankingFrame.style.setProperty("--downranking-height",Math.ceil(height+2)+"px");
 });
 downrankingLayout.observe(content);
 downrankingLayout.observe(credits);
 downrankingFrame.setAttribute("aria-busy","false");
 $("downranking-loading").hidden=true;
 lastDownrankingUpdate=null;
 syncDownranking();
});
$("open-downranking").addEventListener("click",()=>{
 if(!downrankingStats)return;
 downrankingDialog.showModal();
 syncDownranking();
});
function gearScoringSettings(){
 const duration=savedSimOptions()?.duration;
 return Number.isFinite(duration)&&duration>0?{...settings,trinketFightSeconds:duration}:settings;
}
function render(){
 hideTip();normalizePicks();const p=profile(),weightsContext=gearScoringSettings(),s=score(p,weightsContext,picks),hit=s.stats.hit||0,expertise=s.stats.exp||0,exp=expCap(p,settings);
 const fury=p.dualWield?furyHitDetails(p,settings,s.stats,picks):null;
 const cap=fury?.ability??hitModeCap(settings);
 const otherHit=bonusHit(p,settings),totalHit=hit+otherHit;
 const talentEffect=p.talent.dodgePerPoint?fmt(settings.talent*p.talent.dodgePerPoint)+"% dodge":p.talent.effect?fmt(settings.talent)+p.talent.effect:p.talent.offhandHit?fmt(offhandTalentHit(p,settings))+"% off hand hit":p.talent.spellHitPerPoint?fmt(bonusSpellHit(p,settings))+"% Holy spell hit":fmt(settings.talent*p.talent.hitPerPoint)+"% hit";
 if(p.maelstromSpellHit)$("maelstrom-value").textContent=settings.maelstromRank+"/5 · "+p.maelstromSpellHit[settings.maelstromRank]+"% spell hit";
 $("talentVal").textContent=settings.talent+"/"+p.talent.max+" · "+talentEffect;
 $("gearHitNeed").textContent=p.role==="healer"?"Not required for healing":fmt(Math.max(0,cap-otherHit))+"% gear to cap";
 $("rankVal").textContent="Rank "+settings.rank+" · "+displayText((p.races[settings.race].faction==="Horde"?rankH:rankA)[settings.rank]);
 $("repVal").textContent=REPS[settings.rep];raidControls();
 const metric=(label,value,sub,bar,description)=>{
  const detail=Array.isArray(sub)?node("small",{title:description},sub):node("small",{text:sub});
  return node("div",{class:"metric"},[node("small",{text:label}),node("strong",{text:value}),detail,
   ...(bar===undefined?[]:[node("div",{class:"meter"},[node("i",{style:"width:"+Math.min(100,bar)+"%"})])])]);
 };
 const tankMetrics=[];
 if(p.role==="tank"){
  const canCountBlock=canBlock(p);
  const showBlock=canCountBlock&&!settings.excludeBlockFromAvoidance;
  const shieldEquipped=picks.some(item=>item?.weapon==="Shield");
  const breakdown=avoidanceBreakdown(p,settings,s.stats,shieldEquipped);
  const avoidance=metric("Avoidance",fmt(breakdown.total)+"%","Passive melee vs. level "+p.level);
  const lines=[
   ["Dodge",fmt(breakdown.dodge)+"%"],
   ...(p.feralForm==="bear"?[]:[["Parry",fmt(breakdown.parry)+"%"]]),
   ["Miss",fmt(breakdown.miss)+"%"]
  ];
  if(showBlock)lines.push([shieldEquipped?"Block":"Block (no shield)",fmt(breakdown.block)+"%"],["Gear block value",fmt(breakdown.blockValue)]);
  attachMetricTooltip(avoidance,"avoidance-breakdown",lines);
  if(canCountBlock){
   const checkbox=node("input",{type:"checkbox",id:"avoidance-exclude-block",onChange:event=>{
    settings.excludeBlockFromAvoidance=event.currentTarget.checked;
    render();
    $("avoidance-exclude-block").focus({preventScroll:true});
   }});
   checkbox.checked=settings.excludeBlockFromAvoidance;
   avoidance.append(node("label",{class:"avoidance-block-toggle"},[checkbox,document.createTextNode("Exclude block")]));
  }
  const totalDefense=defenseTotal(p,settings,s.stats),target=p.defenseCap??440;
   tankMetrics.push(metric("Defense",fmt(totalDefense),(settings.defenseCapMode?(totalDefense>=target?"Cap reached":"Cap: "+fmt(target-totalDefense)+" short"):target+" target")+" · "+fmt(s.stats.def||0)+" gear",settings.defenseCapMode?100*totalDefense/target:undefined),avoidance);
  if(p.feralForm==="bear")tankMetrics.push(metric("Armor",fmt(bearArmor(p,settings,s.stats)),"Dire Bear Form · Thick Hide"));
 }
 const hitMetric=metric(p.spellCaster?"Spell hit":"Hit",fmt(totalHit)+"%",fmt(hit)+"% gear + "+fmt(otherHit)+"% other · "+fmt(cap)+(fury?"% ability cap":"% base cap"),cap?Math.min(100,totalHit/cap*100):0);
 if(fury){
  const autoHit=(current,target)=>fmt(current)+"% / "+fmt(target)+"%";
  const lines=[
   ["Main-hand auto hit",autoHit(totalHit,fury.mainAuto)],
   ["Main-hand weapon skill",fmt(p.level*5+fury.mainSkill)],
   ["Off-hand auto hit",fury.offhandEquipped?autoHit(totalHit+fury.talentHit,fury.offAuto):"No weapon"]
  ];
  if(fury.offhandEquipped)lines.push(["Off-hand weapon skill",fmt(p.level*5+fury.offSkill)]);
  attachMetricTooltip(hitMetric,"warrior-hit-breakdown",lines);
 }
 if(p.talent.spellHitPerPoint)attachMetricTooltip(hitMetric,"shockadin-hit-breakdown",[
  ["Melee hit",fmt(totalHit)+"%"],["Holy spell hit",fmt(totalHit+bonusSpellHit(p,settings))+"%"],["Divine Precision",fmt(bonusSpellHit(p,settings))+"% Holy spell hit"]]);
 if(p.maelstromSpellHit)attachMetricTooltip(hitMetric,"shaman-hit-breakdown",[
  ["Melee hit",fmt(totalHit)+"%"],["Spell hit ("+settings.maelstromRank+"/5 Maelstrom Weapon)",fmt(totalHit+p.maelstromSpellHit[settings.maelstromRank])+"%"]]);
 const spellSchools=p.spellSchools??["Nature",p.className==="Druid"?"Arcane":"Fire"];
 const schoolPower=spellSchools.map(school=>"+"+fmt(s.stats[school.toLowerCase()+"Power"]||0)+" "+school).join(" / ");
 const healer=p.role==="healer"?healerMetrics(p,settings,s.stats):null;
 $("sim-card").hidden=!!healer;
 $("downranking-card").hidden=!healer;
 const waitingForGear=refreshing&&pendingIds?.some((id,index)=>id&&!picks[index]);
 $("open-downranking").disabled=!!waitingForGear;
 downrankingStats=healer?{
  profile:settings.profile,class:p.className.toLowerCase(),level:p.level,
  healing:Math.round(s.healing*100)/100,crit:Math.round(healer.crit*100)/100
 }:null;
 if(!downrankingStats&&downrankingDialog.open)downrankingDialog.close();
 else if(!waitingForGear)syncDownranking();
 const primaryMetrics=healer?[
  metric("Healing power",fmt(s.healing),["Crit ",node("strong",{text:fmt(healer.crit)+"%"})],undefined,"Unbuffed level 60 spell crit with equipped gear"),
  metric("MP5",fmt(healer.mp5),["Spirit regen ",node("strong",{text:fmt(healer.spiritRegen)})],undefined,"Mana per 5 sec from Spirit outside the five-second rule")
 ]:[hitMetric,p.spellCaster?metric("Spell power",fmt(s.stats.sp||0),schoolPower):p.hunterSpec&&!p.meleeHunter?metric("Ranged attack power",fmt(hunterRangedAP(p,settings,s.stats)),"Gear, base stats and talents"):metric("Expertise",fmt(expertise)+"%",fmt(exp)+"% cap",exp?expertise/exp*100:0)];
 $("summary-primary").replaceChildren(...primaryMetrics);
 $("summary-tank").replaceChildren(...tankMetrics);
 $("gear").replaceChildren(...p.slots.map((name,index)=>{
  if(settings.twoHandMode&&name==="Off Hand")return null;
  const i=picks[index],label=gearSlotLabel(p,index);
  const locked=isLocked(index);
  const active=activeIndex===index;
  const waiting=!i&&refreshing&&Number.isSafeInteger(pendingIds?.[index]);
  const actions=i?[wishButton(i,true)]:[];
  if(i||locked){
   const lockLabel=(locked?"Unlock ":"Lock ")+label;
   actions.push(node("button",{type:"button",class:"slot-lock"+(locked?" is-locked":""),text:locked?"🔒":"🔓","data-slot-lock":"","aria-pressed":locked,"aria-label":lockLabel,title:locked?"Unlock "+label+" to allow changes":"Lock "+label+" — keep this item during Autofill"}));
  }
  if(i&&!locked)actions.push(node("button",{type:"button",text:"×","data-slot-remove":"","aria-label":"Remove "+i.name,title:"Remove "+i.name}));
  const weaponDetails=i?.weapon&&i.weapon!=="Shield"&&formatItemStats(withEnchant(i,p,settings.enchants?.[index]),statNames,fmt,true);
  const enchant=selectedEnchant(i,p,settings.enchants?.[index]);
  const enchantButton=i&&enchantOptions(i,p).length?node("button",{
   type:"button",class:"slot-enchant"+(enchant?" applied":""),text:enchant?.description??"Add enchant",
   title:enchant?.description??"Add enchant","aria-label":(enchant?"Edit enchant for ":"Add enchant to ")+label,
   onClick:event=>{event.stopPropagation();openEnchant(index);}
  }):null;
  return node("div",{class:"slot"+(active?" active":"")+(!i?" empty":"")+(locked?" locked-slot":""),"data-gear-slot":index},[i?itemLink(i,true,true):node("div",{class:waiting?"emptyIcon item-loading":"emptyIcon",text:waiting?"":"+"}),node("div",{},[node("button",{type:"button",class:"slotlabel","aria-pressed":active,"aria-label":"Filter Gearing options by "+label,text:label+(locked?" · Locked":"")}),i?itemLink(i):node("span",{class:"slot-prompt",text:waiting?"Loading item…":locked?"Waiting for saved item":"Empty"}),...(weaponDetails?[node("div",{class:"statline",text:weaponDetails})]:[]),...(enchantButton?[enchantButton]:[]),...(locked&&i&&!eligible(i)?[node("div",{class:"source",text:"Owned · outside current filters"})]:[])]),node("div",{class:"slot-actions"},actions)]);
 }).filter(Boolean));
 const activeSets=equippedSetBonuses(picks,s.effects);
 const tierIds=new Set(Object.keys(tierOneAbilityWeights(p,{},settings)).map(key=>key.slice(4,-2)));
 $("tier-passives").replaceChildren(...[...tierIds].map(id=>{
  const passive=previewSetEffects(p,settings,picks,{tierOne:true,tooltipSetId:id},s).filter(e=>e.pieces===2||e.pieces===4);
  const label=catalogIndex().tier.get(id);
  const name=label?itemTooltip(label,picks).set?.name:null;
  const preview=passive.map(effect=>{
   const stats=Object.keys(effect.stats).map(key=>statNames[key]||key).join(" / ");
   return effect.pieces+" piece "+stats+setValueSuffix(effect);
  });
  return node("div",{text:[name||"Set "+id,...preview].join(" · ")});
 }));
 $("gear-set-bonuses").hidden=activeSets.length===0;
 $("gear-set-bonuses-list").replaceChildren(...activeSets.map(set=>node("div",{class:"gear-set-bonus"},[
  node("strong",{text:set.name}),
  node("ul",{},set.bonuses.map(bonus=>
   node("li",{text:bonus.pieces+"-piece · "+bonus.text+setValueSuffix(bonus.value),style:equipStatColor})))
 ])));
 $("slot").value=activeIndex===null?slot:"slot-"+activeIndex;
 $("darkmoon-cards-option").hidden=!settings.avoidBoeWorldEpics;
 const now=Date.now(),missingLocks=unresolvedLocks();
 const openRaids=Object.values(RAIDS).filter(date=>now>=Date.parse(date)).length;
 const rankingKey=JSON.stringify([weightsContext,picks.map(i=>i?.id||0),locks,missingLocks,openRaids]);
 if(!rankingCache||rankingCache.catalog!==catalog||rankingCache.key!==rankingKey){
  rankingCache={catalog,key:rankingKey,pool:catalog.filter(i=>canPlanItem(i,p,settings,now)),targets:new Map(),searchText:new WeakMap()};
 }
 const pool=rankingCache.pool;
 const candidates=research?catalog.filter(i=>!i.approved&&isCatalogGear(i)&&canBrowse(i,p,settings)&&(!i.sourceTypes?.length||i.guideSources?.length||i.sourceTypes.some(t=>settings.types.includes(t)||t==="Raid"&&settings.raidsEnabled||t==="WorldBoss"&&settings.types.includes("Drop")))):pool;
 const matches=candidates.filter(i=>{
  if(slot&&!slotFits(i,slot,p))return false;
  if(!search)return true;
  const cache=rankingCache.searchText;
  if(!cache.has(i)){
   cache.set(i,searchText([i.name,sourceText(i),...(i.sourceLabels||[]),...(i.tierOne?[i.tierOneVariant,...i.routes.map(r=>r.label)]:[]),details(i)].join(" ")));
  }
  return cache.get(i).includes(search);
 });
 const targetIndex=activeIndex??(p.dualWield&&["Main Hand","Off Hand"].includes(slot)?p.slots.indexOf(slot):null);
 if(!rankingCache.targets.has(targetIndex)){
  const planner=missingLocks?()=>({value:-Infinity,index:-1,status:"blocked",reason:"Refresh or unlock unresolved saved items first."}):
   createEquipPlanner(p,weightsContext,picks,targetIndex,now,locks,s);
  rankingCache.targets.set(targetIndex,{planner,plans:new Map()});
 }
 const {planner,plans}=rankingCache.targets.get(targetIndex);
 function candidate(i){
  if(!plans.has(i.id))plans.set(i.id,planner(i));
  return plans.get(i.id);
 }
 let baselineDamage;
 const evaluated=matches.map(i=>({i,...candidate(i)}));
 const rankingActive=rankingPreferenceEnabled(pool,p,settings);
 const rankingSlot=slot||(matches.length&&matches.every(i=>i.slot==="Trinket")?"Trinket":"");
 evaluated.sort((a,b)=>compareCandidates(a,b,p,settings,rankingActive,rankingSlot,sort));
 $("count").textContent=matches.length+" matches · "+pool.length+" eligible · "+catalog.length+" catalog gear";
 $("results").replaceChildren(...(evaluated.length?evaluated.slice(0,visibleLimit).map(({i,value,index,status:action,reason,picks:planned,effects,trinketDelta})=>{
  const worn=picks.some(x=>x?.id===i.id),locked=locks.some(j=>picks[j]?.id===i.id)||action==="blocked"&&/locked/.test(reason);
  const equipped=action==="equipped",blocked=research||action==="unavailable"||action==="blocked";
  const labels={equip:"Equip",duplicate:"Equip copy",move:"Move here",replace:"Replace"};
  const why=research?(i.acquisitionNote||"Acquisition requirements still need verification."):reason;
  const unavailable=i.sourceVerification?.status==="unavailable";
  const b=node("button",{text:research?(unavailable?"Unavailable":i.sourceVerification?.status==="observed"?"Source observed":i.sourceVerification?.status==="corroborated"?"Source corroborated":"Unverified source"):locked&&(blocked||equipped)?"Locked":equipped?"Worn":blocked?"Blocked":labels[action]||"Equip",title:why,"aria-label":(labels[action]||action)+" "+i.name+". "+why,onClick:()=>{if(unresolvedLocks())return;const plan=planEquip(i,profile(),gearScoringSettings(),picks,targetIndex,Date.now(),locks);if(plan.index>=0&&plan.picks){pendingIds=pendingAfterEdit(pendingIds,picks,plan.picks);picks=plan.picks;hideTip();render()}}});b.disabled=blocked||equipped||index<0;
  const source=node("div",{class:"source",text:unavailable?i.acquisitionNote:research&&!i.tierOne?(i.sourceVerification?.status==="observed"?"Source observed in Forever · ":i.sourceVerification?.status==="corroborated"?"Source corroborated · ":i.sourceVerification?.status==="lead"?"ForeverDB source lead · ":"Unverified acquisition · ")+((i.sourceLabels||[]).join(" / ")||"Source pending"):sourceText(i)});
  const excluded=autoFillExclusions.has(i.id);
  const exclusionButton=node("button",{type:"button",class:"autofill-toggle",text:excluded?"Remove from blacklist":"Add to blacklist","aria-label":(excluded?"Remove from blacklist: ":"Add to blacklist: ")+i.name,onClick:()=>toggleAutoFillExclusion(i.id,i.name)});
  const hasScoreHint=!locked&&!worn&&!blocked&&Number.isFinite(value)&&planned&&index>=0;
  function showScoreHint(event){
   const target=event.currentTarget;
   if(target.hasAttribute("data-ep"))return;
   const damage=p.role==="healer"||p.feralForm==="bear"?null:
    referenceDamage(p,weightsContext,planned)-(baselineDamage??=referenceDamage(p,weightsContext,picks));
   const comparison=picks[index]?.name||"empty "+p.slots[index];
   const after=score(p,weightsContext,planned);
   const powers=powerChanges(p,settings,s.stats,after.stats);
   const ehp=p.role==="tank"?[p.level,63].map(level=>{
    const beforeValue=tankEffectiveHealth(p,settings,s.stats,level),afterValue=tankEffectiveHealth(p,settings,after.stats,level);
    return beforeValue===null||afterValue===null?null:afterValue-beforeValue;
   }):null;
   const trinketHint=i.slot==="Trinket"&&Math.abs(trinketDelta)>=.1?
    "\nTrinket effects "+(trinketDelta>0?"+":"−")+fmt(Math.abs(trinketDelta))+" EP ("+fmt(weightsContext.trinketFightSeconds??180)+" sec fight)":"";
   const scoreHint=epTooltipText({value,damage,comparison,powers,ehp},fmt)+trinketHint;
   target.setAttribute("data-ep",scoreHint);
   target.setAttribute("aria-label",scoreHint);
  }
  const setChange=planned?[weaponSetChange(picks,planned),...setChanges(s.effects,effects,planned)].filter(Boolean).join(" / "):"";
  const procDps=rogueProcDps(p,i,p.slots[index],settings);
  const equipOnRow=b.disabled?null:event=>{
   if(!event.target.closest("a, button"))b.click();
  };
  const rankText=locked?"Locked":worn?"Worn":blocked?(research?(unavailable?"Unavailable":"Source unverified"):"Restricted"):Number.isFinite(value)?fmt(value)+" EP":"Restricted";
  const scoreCell=node("div",{class:"score",text:rankText,tabindex:hasScoreHint?0:null,
   onPointerEnter:hasScoreHint?showScoreHint:null,onFocus:hasScoreHint?showScoreHint:null});
  return node("div",{class:"itemrow"+(equipOnRow?" equippable":""),"data-item-slot":slot||gearSlot(i,p),onClick:equipOnRow},[itemLink(i,true),node("div",{},[itemLink(i),wishButton(i),source,...(research&&i.guideSources?.length?[node("a",{href:i.guideSources[0],target:"_blank",rel:"noopener noreferrer",text:"BiS guide"})]:[]),gearStatLine(i),...(setChange?[node("div",{class:"source",text:setChange})]:[]),...(procDps>0?[node("div",{class:"source",text:fmt(procDps)+" estimated proc DPS ("+p.slots[index]+")",title:"Single-target reference rotation, before mitigation."})]:[]),...(rawStatsOnly(i,settings)?[node("div",{class:"source",text:"Raw stats only"})]:[])]),node("div",{},[scoreCell,b,...(research?[]:[exclusionButton]),...(blocked?[node("div",{class:"source",text:why})]:[])])]);
 }):[node("div",{class:"blank",text:"No items match these filters. Try widening your source, faction, quality or reputation limits."})]));
 if(!evaluated.length&&search){
  const exact=catalog.find(i=>searchText(i.name)===search&&i.classes.includes(p.className)&&gearSlot(i,p));
  if(exact)$("results").replaceChildren(node("div",{class:"blank"},[itemLink(exact),document.createTextNode(" · "+displayText(hiddenItemHint(exact,p)))]));
 }
 $("more").hidden=evaluated.length<=visibleLimit;renderCatalogStatus();
 $("autofill").disabled=autofilling||unresolvedLocks();
 $("autofill").textContent=autofilling?"Optimizing gear…":"✦ Autofill best gear";$("clear").disabled=unresolvedLocks();
 renderAutoFillExclusions();
 renderWishlist();
 $("unlock-all").disabled=locks.length===0;
 $("lock-note").textContent=(locks.length?locks.length+" locked slot"+(locks.length===1?"":"s")+". ":"")+(unresolvedLocks()?"Refresh data to restore saved locks, or unlock them to continue.":lockNotice||"Use a slot’s padlock to keep that item during Autofill.");
 if(activeSimulation&&activeSimulation.key!==simulationSetKey()){
  activeSimulation.controller.abort();
  activeSimulation=null;
  $("sim-results").hidden=true;
  $("sim-set").textContent="Sim DPS";
  simAdvanced?.refresh();
 }
 save();
 if(library.hasUnsaved())$("lock-note").textContent+=" Browser storage unavailable. Copy your share link before closing this tab.";
}
function renderCatalogStatus(){
 $("status").textContent=status+(refreshing?" · Updating in background…":"")+" · "+catalog.length+" gear records · "+catalogIndex().approved+" with supported acquisition routes";
 $("refresh").disabled=refreshing;
}
function searchText(value){return displayText(value).toLowerCase().replace(/['’]/g,"");}
function hiddenItemHint(item,p){
 if(!allowsWeaponMode(item,p,settings))return item.slot==="Two-Hand"?"Enable two hander mode to see this weapon.":"Turn off two hander mode to see this item.";
 if(slot&&!slotFits(item,slot,p))return "Select All slots or "+gearSlot(item,p)+" to see this item.";
 if(research&&item.approved)return "Turn off Research items to see verified gear.";
 if(item.tierOne&&item.tierOneVariant!=="crafted"&&item.approved&&!settings.raidsEnabled)return "Enable raids to see this Tier 1 item.";
 if(item.routes.length&&item.routes.every(r=>r.type==="Crafted"&&r.raidDependencies?.length)){
  if(settings.craftedMode==="avoidAll"||settings.craftedMode==="avoidEpic"&&item.quality===4)return "Check the crafted item exclusions under Acquisition.";
  if(item.tierOneVariant==="crafted"&&!includesCraftedTierItems(settings))return "Turn on Include crafted Tier items under Acquisition.";
  const raids=[...new Set(item.routes.flatMap(r=>r.raidDependencies))];
  if((!settings.raidsEnabled&&item.tierOneVariant!=="crafted")||(settings.raidsEnabled&&!raids.some(raid=>settings.raids.includes(raid))))return "Enable "+raids.join(" or ")+" for the required crafting materials.";
 }
 const tokenRaid=item.tierOneToken&&item.routes.find(route=>route.type==="Raid")?.raidDependencies[0];
 if(tokenRaid&&!settings.raids.includes(tokenRaid))return "Enable "+tokenRaid+" to see this Tier 1 item.";
 if(!item.approved&&!item.tierOneToken)return "Its acquisition is unverified. Check Research items.";
 const reputation=item.routes.find(route=>route.repFaction&&route.rep>settings.rep);
 if(reputation&&item.routes.every(route=>route.rep>settings.rep)){
  return "This source requires "+REPS[reputation.rep]+" with "+reputation.repFaction+". Raise Maximum reputation to include it.";
 }
 if(item.routes.length&&item.routes.every(r=>worldEpicExcluded(item,settings,r))){
  return isDarkmoonCard(item)?"Turn on Allow Darkmoon Cards under Acquisition.":"Turn off Avoid world epics to include this item.";
 }
 if(item.routes.length&&item.routes.every(r=>!settings.types.includes(r.type)&&r.type!=="Raid"))return "Enable the "+[...new Set(item.routes.map(r=>r.type))].join(" or ")+" source filter.";
 if(settings.requiredStat&&!(item.stats[settings.requiredStat]>0))return "Change the required stat filter to Any stat.";
 if(item.quality<settings.quality)return "Lower the minimum quality filter.";
 if(item.armor&&!settings.armor.includes(item.armor))return "Enable "+item.armor+" in the armor filter.";
 if(item.faction!=="Both"&&item.faction!==p.races[settings.race].faction)return "Available to the "+item.faction+" faction.";
 return "Check this set’s source, rank, reputation and raid filters.";
}
let searchTimer;
function changed(){clearTimeout(searchTimer);visibleLimit=100;hideTip();render()}
function setSlotFilter(next){
 slot=next.slot;activeIndex=next.activeIndex;
 if($("gear-finder").hidden)selectGearingTab($("gear-finder-tab"));
 changed();$("results").scrollTop=0;
}
const characterPickers=document.querySelectorAll(".character-picker");
const characterPickerRegion=picker=>picker.closest(".character-race-controls")??picker;
for(const picker of characterPickers){
 const trigger=picker.querySelector("summary");
 characterPickerRegion(picker).addEventListener("focusout",event=>{
  if(event.relatedTarget&&!event.currentTarget.contains(event.relatedTarget))picker.open=false;
 });
 picker.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&picker.open){
   event.preventDefault();
   trigger.focus({preventScroll:true});
   picker.open=false;
   return;
  }
  if(event.key!=="ArrowDown"&&event.key!=="ArrowUp")return;
  event.preventDefault();
  const options=[...picker.querySelectorAll(".character-picker-options button")];
  const current=options.indexOf(event.target);
  const next=current===-1
   ?options.indexOf(picker.querySelector('[aria-pressed="true"]'))
   :current+(event.key==="ArrowDown"?1:-1);
  picker.open=true;
  options[Math.max(0,Math.min(options.length-1,next))]?.focus();
 });
}
document.addEventListener("click",event=>{
 for(const picker of characterPickers){
  if(picker.open&&!characterPickerRegion(picker).contains(event.target))picker.open=false;
 }
});
load();configure();
for(const id of ["avoidEpicCrafted","avoidAllCrafted"])$(id).addEventListener("change",()=>{
 settings.craftedMode=$("avoidEpicCrafted").checked?($("avoidAllCrafted").checked?"avoidAll":"avoidEpic"):"include";
 syncCraftedFilter();changed();
});
bindGearSlots($("gear"),index=>{
 const restoreFocus=document.activeElement?.matches("#gear .slotlabel");
 setSlotFilter(toggleSlotSelection(profile(),activeIndex,index));
 if(restoreFocus)$("gear").querySelector('[data-gear-slot="'+index+'"] .slotlabel').focus({preventScroll:true});
},index=>{
 if(isLocked(index)||unresolvedLocks())return;
 const next=picks.slice();next[index]=null;pendingIds=pendingAfterEdit(pendingIds,picks,next);picks=next;lockNotice="";hideTip();render();
},index=>{
 if(isLocked(index))locks=locks.filter(j=>j!==index);
 else if(picks[index])locks=[...locks,index];
 lockNotice="";hideTip();render();
});
$("maelstrom").addEventListener("input",()=>{settings.maelstromRank=Number($("maelstrom").value);changed();});
for(const k of ["talent","extraHit","rank","rep"]){$(k).addEventListener("input",()=>{settings[k]=clamp($(k).value,0,k==="extraHit"?Number($("extraHit").max):k==="talent"?profile().talent.max:k==="rank"?14:5);changed()})}
for(const k of ["front","avoidT05","avoidT05Bosses","avoidBoeWorldEpics","allowDarkmoonCards","avoidRareDungeonEpics","raidsEnabled","weaponRawStats","trinketRawStats"])$(k).addEventListener("change",()=>{settings[k]=$(k).checked;changed()});
$("includeRaidCrafts").addEventListener("change",event=>{
 settings.includeCraftedTierItems=event.currentTarget.checked;
 changed();
});
for(const k of ["quality","requiredStat"])$(k).addEventListener("change",()=>{settings[k]=k==="quality"?+$(k).value:$(k).value;changed()});
$("slot").addEventListener("change",()=>{const v=$("slot").value;const j=v.startsWith("slot-")?Number(v.slice(5)):null;setSlotFilter({slot:j===null?v:profile().slots[j],activeIndex:j});});
$("sort").addEventListener("change",()=>{sort=$("sort").value;changed()});$("query").addEventListener("input",()=>{search=searchText($("query").value.trim());clearTimeout(searchTimer);searchTimer=setTimeout(changed,40)});
$("shot-order").addEventListener("change",()=>{settings.shotOrder=$("shot-order").value;renderWeightControls();changed();});
$("hit-mode").addEventListener("change",()=>{settings.hitMode=$("hit-mode").checked?"world":"raid";lockNotice="";renderWeightControls();changed();});
$("bonus-defense").addEventListener("change",()=>{settings.bonusDefense=clamp($("bonus-defense").value,0,140);$("bonus-defense").value=settings.bonusDefense;changed();});
$("weight-form").addEventListener("submit",event=>{
 event.preventDefault();
 const draft=weightEditorDraft();
 if(!draft)return;
 settings.customWeights=sanitizeWeightOverrides(profile(),draft.weights,settings.tankPreset,settings);
 settings.showSetBonusEP=$("show-set-bonus-ep").checked;
 renderWeightControls();changed();
 $("weight-feedback").textContent="Weights applied.";
});
$("weight-reset").addEventListener("click",()=>{settings.customWeights={};renderWeightControls();changed();$("weight-feedback").textContent="Default weights restored.";});
$("reset").addEventListener("click",()=>{settings={...resetGearFilters(settings),showSetBonusEP:settings.showSetBonusEP};slot="";activeIndex=null;search="";$("query").value="";configure();render()});
$("unlock-all").addEventListener("click",()=>{locks=[];lockNotice="All slots unlocked.";render()});
$("clear").addEventListener("click",()=>{
 if(unresolvedLocks())return;
 pendingIds=null;
 picks=fixedItems();
 settings.enchants=[];
 lockNotice=locks.length?"Cleared unlocked gear and all enchants.":"";
 render();
});
$("autofill").addEventListener("click",async()=>{
 if(autofilling||unresolvedLocks())return;
 const requestedCatalog=catalog,requestedId=currentId,requestedBuild=JSON.stringify(buildData()),scoring=gearScoringSettings();
 // Sending just the eligible pool reduces the structured-clone work.
 const p=profile(),now=Date.now();
 const request={items:requestedCatalog.filter(i=>canPlanItem(i,p,settings,now)),profile:settings.profile,
  settings:structuredClone(scoring),now,fixed:fixedItems(),excluded:[...autoFillExclusions.keys()]};
 autofilling=true;$("autofill").disabled=true;$("autofill").textContent="Optimizing gear…";
 try{
  const result=await runAutofill(request,()=>optimize(request.items,p,request.settings,request.now,request.fixed,request.excluded));
  if(currentId!==requestedId||catalog!==requestedCatalog||JSON.stringify(buildData())!==requestedBuild||scoring.trinketFightSeconds!==gearScoringSettings().trinketFightSeconds){
   lockNotice="Gear or filters changed during Autofill. Run it again for the current set.";return;
  }
  pendingIds=null;
  const {byId}=catalogIndex();
  picks=result.picks.map(i=>byId.get(i?.id)||null);
  const missing=settings.defenseCapMode&&supportsDefenseCapMode(p)?Math.max(0,(p.defenseCap??440)-defenseTotal(p,settings,score(p,settings,picks).stats)):0;
  lockNotice=[missing>0?"Defense cap not reached: "+fmt(missing)+" Defense short with current filters and locks.":"",result.bounded?"Gear set optimized with a bounded search.":""].filter(Boolean).join(" ");
  slot="";activeIndex=null;$("slot").value="";
 }catch(err){lockNotice=err.message;}
 finally{autofilling=false;render();}
});
let simAdvanced;
$("sim-advanced-dialog").addEventListener("close",()=>$("sim-advanced").focus({preventScroll:true}));
function savedSimOptions(){return library.simOptions(currentId,simPresetId(settings));}
function simulationSetKey(){
 return JSON.stringify([currentId,simPresetId(settings),settings.race,settings.front,
  pendingIds||picks.map(item=>item?.id??null),settings.enchants??[],savedSimOptions()]);
}
$("sim-advanced").addEventListener("click",async()=>{
 const button=$("sim-advanced");
 button.disabled=true;
 try{
  if(!simAdvanced){
   const {createSimAdvanced}=await import("./simulation-advanced.mjs");
   simAdvanced=createSimAdvanced($("sim-advanced-dialog"),{
    current:()=>{
     const p=profile(),slots=p.slots;
     const itemId=slot=>{const item=picks[slots.indexOf(slot)];return item?.baseItemId??item?.id;};
     const channel=p.hunterSpec&&!p.meleeHunter?"ranged":p.spellCaster||p.role==="healer"?"spell":"melee";
     const resource=p.className==="Warrior"||p.feralForm==="bear"?"rage":p.className==="Rogue"||p.feralForm==="cat"?"energy":"mana";
     return {id:currentId,spec:simPresetId(settings),className:p.className.toLowerCase(),race:settings.race,role:p.role,
      equipment:{main:itemId("Main Hand"),off:itemId("Off Hand"),neck:itemId("Neck")},
      consumableOrder:{channel,resource,weights:effectiveStatWeights(p,settings)},options:savedSimOptions()};
    },
    presets:spec=>library.simPresets(spec),
    savePreset:(spec,name,options)=>library.saveSimPreset(spec,name,options),
    save:(context,options)=>{
     if(context.id!==currentId||context.spec!==simPresetId(settings))return false;
     const saved=library.saveSimOptions(settings.profile,currentId,context.spec,options);
     if(saved)render();
     return saved;
    },
    result:()=>({result:activeSimulation?.result,running:activeSimulation?.running,progress:activeSimulation?.progress,error:activeSimulation?.error}),
    trace:(result,signal)=>{
     if(activeSimulation?.result!==result||!activeSimulation.resultInput)throw new Error("Run Sim DPS for the current set first.");
     return runSimulationTrace(activeSimulation.resultInput,signal,result);
    },
    spellbook:(options,signal)=>runSimulationSpellbook(simulationInput(settings,profile(),picks,pendingIds,options,true),signal),
    run:()=>$("sim-set").click()
   });
  }
  button.disabled=false;
  if(profile().role!=="healer")await simAdvanced.open();
 }catch(error){$("sim-link-feedback").textContent=error.message;}
 finally{button.disabled=false;}
});
const simNumber=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
function showSimMetrics(entries=[]){
 $("sim-metrics").replaceChildren(...entries.map(([label,value,deviation])=>{
  const amount=node("dd",{text:simNumber.format(value)});
  if(deviation!=null)amount.append(" ",node("span",{
   class:"sim-deviation",title:"DPS standard deviation across simulated fights",text:"± "+simNumber.format(Math.round(deviation))
  }));
  return node("div",{},[node("dt",{text:label}),amount]);
 }));
}
$("sim-set").addEventListener("click",async()=>{
 const button=$("sim-set"),feedback=$("sim-feedback");
 if(activeSimulation?.running){
  activeSimulation.controller.abort();
  showSimMetrics(activeSimulation.result?.metrics);
  feedback.textContent="Simulation canceled.";
  activeSimulation.error=feedback.textContent;
  return;
 }
 const sim={key:simulationSetKey(),controller:new AbortController(),running:true,result:activeSimulation?.result,resultInput:activeSimulation?.resultInput};
 activeSimulation=sim;
 $("sim-results").hidden=false;
 showSimMetrics(sim.result?.metrics);
 try{
  const input=simulationInput(settings,profile(),picks,pendingIds,savedSimOptions());
  const percent=new Intl.NumberFormat(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
  button.textContent="Cancel sim";
  feedback.textContent="Loading WoWSims…";
  simAdvanced?.refresh();
  const result=await runSetSimulation(input,{
   signal:sim.controller.signal,
   onRetry:()=>{feedback.textContent="Refreshing WoWSims…";},
   onProgress:({iterations,errorPct,averageDps})=>{
    if(activeSimulation===sim&&!sim.controller.signal.aborted){
     sim.progress={iterations,errorPct,averageDps};
     if(Number.isFinite(averageDps)){
      const estimate=$("sim-metrics").querySelector("[data-running-dps]");
      if(estimate)estimate.textContent=simNumber.format(averageDps);
      else $("sim-metrics").replaceChildren(node("div",{},[
       node("dt",{text:"DPS (running avg)"}),node("dd",{"data-running-dps":"",text:simNumber.format(averageDps)})
      ]));
     }
     feedback.textContent=fmt(iterations)+" iterations · ±"+percent.format(errorPct)+"% so far · Target ±"+percent.format(simulationTargetErrorPct)+"%";
     simAdvanced?.progress();
    }
   },
   onRunning:()=>{
    if(activeSimulation===sim&&!sim.controller.signal.aborted)feedback.textContent="Running toward ±"+percent.format(simulationTargetErrorPct)+"% on the average…";
   }
  });
  if(activeSimulation!==sim||sim.controller.signal.aborted)return;
  sim.result=result;
  sim.resultInput=input;
  showSimMetrics(result.metrics);
  const scenario=input.role==="healer"?"Healing targets":result.targets+" enemy target"+(result.targets===1?"":"s");
  const precision=result.precision;
  const precisionMetric=input.role==="tank"?"TPS":input.role==="healer"?"HPS":"DPS";
  const accuracy=precision?" · ±"+percent.format(precision.errorPct)+"% on average "+precisionMetric+(precision.reachedTarget?"":" (iteration limit reached)"):"";
  const setup=input.custom?"Saved simulation settings":"WoWSims defaults";
  feedback.textContent=simNumber.format(result.iterations)+" iterations"+accuracy+" · "+Math.round(result.duration)+" sec average · "+scenario+" · "+setup+" · "+result.version+(result.cached?" · Cached result":"");
 }catch(err){
  if(activeSimulation===sim&&!sim.controller.signal.aborted){showSimMetrics(sim.result?.metrics);sim.error=err.message;feedback.textContent=err.message;}
 }finally{
  sim.running=false;
  if(activeSimulation===sim){button.textContent="Sim DPS";simAdvanced?.refresh();}
 }
});
async function openWowSims(event,feedback){
 event.preventDefault();
 feedback.replaceChildren();
 let tab;
 try{
  const p=profile();
  const gearOnly=settings.profile==="druid-resto";
  const input=gearOnly?null:simulationInput(settings,p,picks,pendingIds,savedSimOptions());
  const link=gearOnly?wowSimsLink(settings.profile,p,picks,pendingIds,settings.enchants):Promise.all([
   import("./simulation-advanced.mjs").then(module=>module.simEditorData()),import("./simulation-link.mjs")
  ]).then(([[presets,metadata],module])=>module.simulationComparisonLink(input,p.className,presets,metadata.comparison,metadata.consumables,new Set(metadata.onUseTrinkets)));
  tab=window.open("about:blank","_blank");
  if(tab)tab.opener=null;
  const href=await link;
  if(tab&&!tab.closed)tab.location.replace(href);
  else feedback.append(node("a",{href,target:"_blank",rel:"noopener noreferrer",text:"Open this set in WoWSims"}));
 }catch(error){
  tab?.close();
  feedback.textContent=error.message;
 }
}
$("open-wowsims-card").addEventListener("click",event=>openWowSims(event,$("sim-link-feedback")));
$("open-wowsims-share").addEventListener("click",event=>openWowSims(event,$("share-feedback")));
$("share").addEventListener("click",async()=>{
 const url=buildLink(location.href,buildData());
 $("share-link").value=url;
 $("share-feedback").textContent="";
 $("wowsims-export-panel").hidden=true;
 $("wowsims-export-text").value="";
 $("wowsims-feedback").textContent="";
 $("share-dialog").showModal();$("share-link").select();
 await copyLink();
});
async function copyLink(){
 try{await navigator.clipboard.writeText($("share-link").value);$("share-feedback").textContent="Link copied.";}
 catch{$("share-link").focus();$("share-link").select();$("share-feedback").textContent="Select and copy the build link.";}
}
$("copy-link").addEventListener("click",copyLink);
async function copyWowSims(){
 const field=$("wowsims-export-text"),feedback=$("wowsims-feedback");
 try{await navigator.clipboard.writeText(field.value);feedback.textContent="WoWSims gear JSON copied.";}
 catch{field.focus();field.select();feedback.textContent="Copy the selected JSON manually.";}
}
$("export-wowsims").addEventListener("click",async()=>{
 const field=$("wowsims-export-text"),panel=$("wowsims-export-panel");
 try{
  field.value=wowSimsExport(profile(),picks,pendingIds,settings.enchants);
  panel.hidden=false;
  $("share-feedback").textContent="";
  await copyWowSims();
 }catch(err){
  panel.hidden=true;
  field.value="";
  $("share-feedback").textContent=err.message;
 }
});
$("copy-wowsims").addEventListener("click",copyWowSims);
function installCatalog(pid,items,label,checkedAt=0){
 const ids=pendingIds||picks.map(i=>i?.id??null);
 catalog=items;status=label;
 const {byId}=catalogIndex(items);
 picks=ids.map(id=>byId.get(id)||null);
 pendingIds=ids.every((id,j)=>!id||picks[j])?null:ids;
 profileCatalogs.set(catalogProfileId(pid),{items,status:label,checkedAt});
 render();
}
function validLiveItems(data){
 if(data?.version!=="Forever"||!Array.isArray(data.items)||!data.items.length)throw new Error("Invalid catalog");
 const items=data.items.flatMap(expandRandomAffixes).map(generalUseItem).filter(i=>i.version==="Forever"&&["wowhead-forever-cache","reviewed-discovery"].includes(i.dataOrigin)&&Array.isArray(i.routes)&&i.stats&&isCatalogGear(i));
 if(!items.length)throw new Error("Empty gear database");
 return items;
}
function catalogLabel(data,checkedAt){
 return "Checked "+new Date(checkedAt).toLocaleString()+" · Item cache snapshot "+(data.latestUpstreamAt?.slice(0,10)||"unknown");
}
async function refresh(manual=false){
 const pid=catalogProfileId(settings.profile),cached=profileCatalogs.get(pid);
 if(!manual&&activeRefresh?.pid===pid){refreshing=true;renderCatalogStatus();return;}
 if(!manual&&cached?.checkedAt&&Date.now()-cached.checkedAt<refreshInterval){
  if(activeRefresh){activeRefresh.controller.abort();refreshGeneration++;activeRefresh=null;}
  refreshing=false;renderCatalogStatus();return;
 }
 if(activeRefresh)activeRefresh.controller.abort();
 const generation=++refreshGeneration,controller=new AbortController();
 const current=()=>generation===refreshGeneration&&catalogProfileId(settings.profile)===pid;
 activeRefresh={pid,generation,controller};refreshing=true;renderCatalogStatus();
 let haveLive=!!cached?.checkedAt;
 // Only download the all-class backup when the profile API is slow or fails.
 let snapshotTimer,snapshotTask;
 function fallback(){
  if(cached||haveLive||!current())return;
  return snapshotTask??=loadSnapshot().then(snapshot=>{
   if(!current()||haveLive)return;
   const included=snapshot.filter(i=>fitsProfile(i,PROFILES[pid]));
   if(included.length){
    const merged=[...new Map([...seedForProfile(pid),...included].map(i=>[i.id,i])).values()];
    installCatalog(pid,merged,"Reviewed gear snapshot · "+REVIEWED_AT);
   }
  }).catch(()=>{});
 }
 try{
  if(!haveLive){
   const disk=await diskCatalog.read(pid);
   if(!current())return;
   if(disk){
    try{
     const items=validLiveItems(disk),checkedAt=Date.parse(disk.checkedAt);
     if(Number.isFinite(checkedAt)&&Date.now()-checkedAt<7*24*60*60*1000){
      haveLive=true;
      installCatalog(pid,items,catalogLabel(disk,checkedAt)+" · saved locally",checkedAt);
      if(!manual&&Date.now()-checkedAt<refreshInterval)return;
     }
    }catch{}
   }
  }
  if(!current())return;
  if(!cached&&!haveLive)snapshotTimer=setTimeout(fallback,3000);
  const staticCatalog=/* STATIC_CATALOG */false;
  const url=staticCatalog
   ? "/catalog/"+plannerCatalogSchema+"/"+encodeURIComponent(pid)+".json"
   : "/api/catalog?schema="+plannerCatalogSchema+"&profile="+encodeURIComponent(pid)+(manual?"&refresh="+Date.now():"");
  const res=await fetch(url,{cache:manual?"no-store":"default",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)])});
  if(!res.ok)throw new Error("HTTP "+res.status);
  const data=await res.json();if(!current())return;
  if(staticCatalog)data.checkedAt=new Date().toISOString();
  const next=validLiveItems(data),checkedAt=Date.parse(data.checkedAt)||Date.now();
  haveLive=true;
  installCatalog(pid,next,catalogLabel(data,checkedAt),checkedAt);
  void diskCatalog.write(pid,data);
 }catch(err){
  await fallback();
  if(current())status="Refresh unavailable · retaining current catalog";
 }finally{
  clearTimeout(snapshotTimer);
  if(current()){activeRefresh=null;refreshing=false;render();}
 }
}
$("research").addEventListener("change",()=>{research=$("research").checked;changed()});
$("more").addEventListener("click",()=>{visibleLimit+=100;render()});
$("refresh").addEventListener("click",()=>refresh(true));
// Check the local timestamp once a minute without refetching a fresh catalog.
render();refresh();setInterval(()=>refresh(),60*1000);
// Catch up after a sleeping or backgrounded browser tab becomes visible.
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});

