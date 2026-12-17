export const talentClasses=["druid","hunter","mage","paladin","priest","rogue","shaman","warlock","warrior"];

export function simAdvancedData(core,trees){
 const talents=Object.fromEntries(talentClasses.map(className=>{
  const source=trees[className];
  if(source?.length!==3||source.some(tree=>!tree.talents?.length))throw new Error("Missing WoWSims talent trees for "+className);
  return [className,source.map(tree=>({name:tree.name,talents:tree.talents.map(entry=>{
   const location=entry.prereqLocation;
   const requires=location?tree.talents.findIndex(talent=>talent.location.rowIdx===location.rowIdx&&talent.location.colIdx===location.colIdx):null;
   if(requires===-1)throw new Error("Missing prerequisite for "+entry.fieldName);
   const name=entry.fancyName||entry.fieldName.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/^./,char=>char.toUpperCase());
   return {name,row:entry.location.rowIdx,max:entry.maxPoints,requires};
  })}))];
 }));
 const labels=entries=>Object.fromEntries(entries.filter(entry=>entry.id>0&&entry.name).map(entry=>[entry.id,entry.name]));
 const consumables=core.consumables.map(({id,name,type,lvl,potionClasses,classAllowlist,groupKey})=>({id,name,type,lvl,potionClasses,classAllowlist,groupKey}));
 return {talents,consumables,spells:labels(core.spellIcons),items:labels([...core.itemIcons,...core.items,...core.consumables])};
}
