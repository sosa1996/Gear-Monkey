import {tooltipText} from "../simulation-tooltip-text.mjs";

const simFields=["effectId","name","type","stats","unitStats","enchantEffects","enchantType","extraTypes","pseudoStats","weaponDamage","procKind"];

// The WoWSims phase flag also groups recipes that became obtainable on live Forever.
const reviewedLiveRecipes={
 2443:{source:"Smokywood Pastures Special Gift · Winter Veil",url:"https://www.wowhead.com/forever/item=17725"},
 2505:{source:"The Barrow Deeps and Hyjal Summit",url:"https://www.wowhead.com/forever/item=18260"}
};
// The Dawn Waker quest applies the Arcanum of Binding to the Ancient Hilt.
const questOnlyEffects=new Set([8726]);

export function simEnchantData(core){
 if(!Array.isArray(core.enchants)||!core.enchants.length)throw Error("Missing WoWSims database field enchants.");
 return core.enchants.map(row=>Object.fromEntries(simFields.filter(key=>row[key]!==undefined).map(key=>[key,row[key]])));
}

export function plannerEnchantData(core,descriptions,tooltips,extraTooltips={}){
 const zones=new Map(core.zones.map(({id,name})=>[id,name]));
 const spells={...extraTooltips.spells,...tooltips.spells};
 const selectedFields=["effectId","name","icon","quality","type","extraTypes","enchantType","classAllowlist","weaponDamage","procKind"];
 return core.enchants.map(row=>{
  const entry=Object.fromEntries(selectedFields.filter(key=>row[key]!==undefined).map(key=>[key,row[key]]));
  const live=reviewedLiveRecipes[row.effectId];
  entry.available=!questOnlyEffects.has(row.effectId)&&(row.phase===1||!!live);
  const compact=values=>Object.fromEntries((values??[]).flatMap((value,index)=>value?[[index,value]]:[]));
  const stats=compact(row.unitStats?.stats??row.stats),pseudoStats=compact(row.unitStats?.pseudoStats??row.pseudoStats);
  if(Object.keys(stats).length)entry.stats=stats;
  if(Object.keys(pseudoStats).length)entry.pseudoStats=pseudoStats;
  const spell=[...(row.applySpellIds??[]),row.spellId].find(id=>spells[id]?.d);
  const detail=spell?tooltipText(spells[spell].d,spell):"";
  entry.description=descriptions[row.effectId]||row.name;
  if(detail&&detail!==entry.description&&detail!==row.name)entry.detail=detail;
  const locations=new Set((row.sources??[]).flatMap(source=>{
   const {quest,drop,soldBy}=source;
   return [quest?.name,zones.get(drop?.zoneId),soldBy?.npcName].filter(Boolean);
  }));
  if(live){
   locations.add(live.source);
   entry.evidence=live.url;
  }
  if(locations.size)entry.sources=[...locations];
  return entry;
 });
}

export function enchantDataModule(rows,version){
 return "// Generated from WoWSims Forever "+version+".\nexport const enchantData=[\n"+
  rows.map(row=>" "+JSON.stringify(row)).join(",\n")+"\n];\n";
}
