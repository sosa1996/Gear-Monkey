import {wowSimsAplSchema,wowSimsComparisonSchema} from "./wowsims-apl-schema.mjs";
import {tooltipText} from "../simulation-tooltip-text.mjs";

export const talentClasses=["druid","hunter","mage","paladin","priest","rogue","shaman","warlock","warrior"];

function consumableTooltip(item,spells){
 if(!item)return undefined;
 return {quality:item.q,level:item.l,requiredLevel:item.r,bind:item.b,unique:item.u,flavor:item.f,
  effects:(item.e??[]).map(([trigger,id,cooldown])=>{
   const spell=spells[id];
   const text=tooltipText(spell?.d?.length?spell.d:spell?.a)||spell?.n;
   return {trigger,text,cooldown};
  }).filter(effect=>effect.text)};
}

function consumablePower(item,tooltip){
 const text=tooltip?.effects.map(effect=>effect.text).join(" ")??"";
 const effect={};
 for(const [,min,max,resource] of text.matchAll(/(?:Restores|\band) (\d+)(?: to (\d+))? (mana|health|life|energy|rage)/gi)){
  effect[resource.toLowerCase()==="life"?"health":resource.toLowerCase()]=(Number(min)+Number(max??min))/2;
 }
 const average=(regex)=>{
  const match=text.match(regex);
  return match?(Number(match[1])+Number(match[2]??match[1]))/2:0;
 };
 if(!effect.rage)effect.rage=average(/Increases Rage by (\d+)(?: to (\d+))?/i);
 effect.absorb=average(/Absorbs (\d+)(?: to (\d+))?/i);
 const combinedStats=key=>{
  const base=item.unitStats?.[key]??item[key]??[];
  const applied=item.temporaryEnchant;
  const bonus=applied?.unitStats?.[key]??applied?.[key]??[];
  return Array.from({length:Math.max(base.length,bonus.length)},(_,index)=>(base[index]??0)+(bonus[index]??0));
 };
 return {stats:combinedStats("stats"),pseudo:combinedStats("pseudoStats"),against:item.mobTypeStats??[],effect,
  weaponDamage:item.temporaryEnchant?.weaponDamage??0,stun:Boolean(item.stun),
  damage:item.damages?average(/(?:Inflicts|deal(?:s|ing)?|suffer) (\d+)(?: to (\d+))?(?: [a-z]+)? damage/i):0};
}

export function simAdvancedData(core,trees,protos,leftovers,tooltips,extraTooltips,auraSource){
 const spellDetails={...extraTooltips.spells,...tooltips.spells};
 const itemDetails={...extraTooltips.items,...tooltips.items};
 const talents=Object.fromEntries(talentClasses.map(className=>{
  const source=trees[className];
  if(source?.length!==3||source.some(tree=>!tree.talents?.length))throw new Error("Missing WoWSims talent trees for "+className);
  return [className,source.map(tree=>({name:tree.name,talents:tree.talents.map(entry=>{
   const location=entry.prereqLocation;
   const requires=location?tree.talents.findIndex(talent=>talent.location.rowIdx===location.rowIdx&&talent.location.colIdx===location.colIdx):null;
   if(requires===-1)throw new Error("Missing prerequisite for "+entry.fieldName);
   const name=entry.fancyName||entry.fieldName.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/^./,char=>char.toUpperCase());
   const spell=spellDetails[entry.spellId];
   const descriptions=Array.from({length:entry.maxPoints},(_,rank)=>spell?.x?.[rank]??spell?.d);
   const effects=descriptions.map((text,rank)=>tooltipText(text,entry.spellId,rank+1));
   if(effects.some(effect=>!effect))throw new Error("Missing WoWSims talent tooltip for "+className+" "+name);
   const weaponEffects=descriptions.some(text=>JSON.stringify(text).includes('"v":"mws"'))?descriptions:undefined;
   return {name,row:entry.location.rowIdx,col:entry.location.colIdx,spellId:entry.spellId,max:entry.maxPoints,requires,effects,weaponEffects};
  })}))];
 }));
 const labels=entries=>Object.fromEntries(entries.filter(entry=>entry.id>0&&entry.name).map(entry=>[entry.id,entry.name]));
 const icons=entries=>Object.fromEntries(entries.filter(entry=>entry.id>0&&entry.icon).map(entry=>[entry.id,entry.icon]));
 const consumables=core.consumables.map(item=>{
  const {id,name,type=0,lvl,potionClasses,classAllowlist,raceAllowlist,groupKey,groupName,requiredProfession,reqProfRank,weaponInventoryTypeMask,weaponSubclassMask,itemEffects}=item;
  const tooltip=consumableTooltip(itemDetails[id],spellDetails);
  const onUse=itemEffects?.find(effect=>effect.onUse)?.onUse;
  const sharedCooldown=onUse?.categoryId&&onUse.categoryCooldownMs>0?
   {category:onUse.categoryId,ms:onUse.categoryCooldownMs}:undefined;
  return {id,name,type,lvl,potionClasses,classAllowlist,raceAllowlist,groupKey,groupName,requiredProfession,reqProfRank,weaponInventoryTypeMask,weaponSubclassMask,
   tooltip,power:consumablePower(item,tooltip),sharedCooldown,
   sideExplosive:type===5?itemEffects?.some(effect=>effect.onUse?.cooldownMs>0):undefined};
 });
 const items=[...leftovers,...core.items];
 const weapons=Object.fromEntries(items.filter(item=>item.weaponType).map(({id,handType,weaponType,weaponSpeed})=>{
  const twoHand=handType===4;
  const subclass={1:twoHand?1:0,2:15,3:13,4:twoHand?5:4,6:6,8:10,9:twoHand?8:7}[weaponType];
  const inventory=weaponType===7?14:weaponType===5?23:[0,21,13,22,17][handType];
  return [id,{subclass,inventory,speed:weaponSpeed}];
 }));
 const onUseTrinkets=items.filter(item=>item.type===12&&Object.keys(item.scalingOptions??{}).length&&item.itemEffects?.some(effect=>effect.onUse)).map(item=>item.id);
 return {talents,consumables,onUseTrinkets,spells:labels(core.spellIcons),items:labels([...core.itemIcons,...items,...core.consumables]),
  spellIcons:icons(core.spellIcons),itemIcons:icons(core.itemIcons),weapons,
  auras:simAuras(auraSource,spellDetails,itemDetails,icons([...core.itemIcons,...items])),
  apl:wowSimsAplSchema(protos),comparison:wowSimsComparisonSchema(protos)};
}

function simAuras(source,spells,items,itemIcons){
 const scopeNames={RaidBuff:"raidBuffs",PartyBuff:"partyBuffs",IndividualBuff:"playerBuffs",Debuff:"debuffs"};
 const rows={raidBuffs:[],partyBuffs:[],playerBuffs:[],debuffs:[]};
 const inputs=source.matchAll(/\bmake(Boolean|Tristate|Multistate|Ranked)(RaidBuff|PartyBuff|IndividualBuff|Debuff)Input\(\{([\s\S]*?)\r?\n\}\);/g);
 for(const [,kind,scope,body] of inputs){
  const [,field,,label]=body.match(/fieldName: '([^']+)',\s+label: (["'])(.+?)\2,/)??[];
  if(!field)throw new Error("Missing WoWSims buff or debuff name");
  const ranks=[...body.matchAll(/label: '[^']+ Rank (\d+)'/g)].map(match=>"Rank "+match[1]);
  const max=Number(body.match(/numStates: (\d+)/)?.[1])-1;
  const actions=[...body.matchAll(/ActionId\.from(Spell|Item)Id\((\d+)\)/g)].map(([,type,id])=>[type,Number(id)]);
  rows[scopeNames[scope]].push({field,label,kind,actions,ranks:ranks.length?ranks:undefined,max:Number.isFinite(max)?max:undefined});
 }
 if(Object.values(rows).some(group=>!group.length))throw new Error("Missing WoWSims buffs or debuffs");
 // These controls live alongside the generated inputs in WoWSims.
 rows.raidBuffs.push({field:"battleShout",label:"Battle Shout",kind:"Ranked",actions:[["Spell",11551],["Spell",25289],["Spell",25289]],
  ranks:["Rank 6","Rank 7","Rank 7 with tier 2 bonus"]});
 rows.partyBuffs.push({field:"retributionAura",label:"Retribution Aura",kind:"Boolean",actions:[["Spell",10301]]},
  {field:"retributionAuraSpellPower",label:"Retribution Aura spell power",kind:"Number"});
 rows.playerBuffs.push({field:"thornsSpellPower",label:"Thorns spell power",kind:"Number"});
 rows.debuffs.push({field:"punctureArmor",label:"Puncture Armor",kind:"Ranked",actions:[13204,13286,9485].map(id=>["Item",id]),
  ranks:["Bashguuder","Rivenspike","Vibroblade"]});
 return Object.fromEntries(Object.entries(rows).map(([scope,entries])=>[scope,entries.map(({actions,...aura})=>{
  const variants=actions?.map(([type,id])=>{
   const item=type==="Item"?items[id]:null;
   const spell=item?spells[item.e?.[0]?.[1]]:spells[id];
   const text=tooltipText(spell?.d?.length?spell.d:spell?.a);
   return {icon:(type==="Item"?item?.i??itemIcons[id]:null)??spell?.i,text};
  });
  return {...aura,variants};
 })]));
}
