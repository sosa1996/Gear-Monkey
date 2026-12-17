import {wowSimsAplSchema} from "./wowsims-apl-schema.mjs";

export const talentClasses=["druid","hunter","mage","paladin","priest","rogue","shaman","warlock","warrior"];

export function simAdvancedData(core,trees,protos,leftovers=[]){
 const talents=Object.fromEntries(talentClasses.map(className=>{
  const source=trees[className];
  if(source?.length!==3||source.some(tree=>!tree.talents?.length))throw new Error("Missing WoWSims talent trees for "+className);
  return [className,source.map(tree=>({name:tree.name,talents:tree.talents.map(entry=>{
   const location=entry.prereqLocation;
   const requires=location?tree.talents.findIndex(talent=>talent.location.rowIdx===location.rowIdx&&talent.location.colIdx===location.colIdx):null;
   if(requires===-1)throw new Error("Missing prerequisite for "+entry.fieldName);
   const name=entry.fancyName||entry.fieldName.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/^./,char=>char.toUpperCase());
   return {name,row:entry.location.rowIdx,col:entry.location.colIdx,spellId:entry.spellId,max:entry.maxPoints,requires};
  })}))];
 }));
 const labels=entries=>Object.fromEntries(entries.filter(entry=>entry.id>0&&entry.name).map(entry=>[entry.id,entry.name]));
 const icons=entries=>Object.fromEntries(entries.filter(entry=>entry.id>0&&entry.icon).map(entry=>[entry.id,entry.icon]));
 const consumables=core.consumables.map(({id,name,type,lvl,potionClasses,classAllowlist,raceAllowlist,groupKey,groupName,requiredProfession,reqProfRank,weaponInventoryTypeMask,weaponSubclassMask,itemEffects})=>
  ({id,name,type,lvl,potionClasses,classAllowlist,raceAllowlist,groupKey,groupName,requiredProfession,reqProfRank,weaponInventoryTypeMask,weaponSubclassMask,
   sideExplosive:type===5?itemEffects?.some(effect=>effect.onUse?.cooldownMs>0):undefined}));
 const items=[...leftovers,...core.items];
 const weapons=Object.fromEntries(items.filter(item=>item.weaponType).map(({id,handType,weaponType})=>{
  const twoHand=handType===4;
  const subclass={1:twoHand?1:0,2:15,3:13,4:twoHand?5:4,6:6,8:10,9:twoHand?8:7}[weaponType];
  const inventory=weaponType===7?14:weaponType===5?23:[0,21,13,22,17][handType];
  return [id,{subclass,inventory}];
 }));
 return {talents,consumables,spells:labels(core.spellIcons),items:labels([...core.itemIcons,...items,...core.consumables]),
  spellIcons:icons(core.spellIcons),itemIcons:icons(core.itemIcons),weapons,apl:wowSimsAplSchema(protos)};
}
