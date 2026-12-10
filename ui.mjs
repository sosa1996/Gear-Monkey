import {creatureBonus,parseStats} from "./catalog.mjs";
// DOM event names are case-sensitive: onClick must register "click".
export function createNode(tag,props={},children=[],doc=document){
 const element=doc.createElement(tag);
 for(const [key,value] of Object.entries(props)){
  if(key==="text")element.textContent=value;
  else if(key==="class")element.className=value;
  else if(key.startsWith("on")&&typeof value==="function")element.addEventListener(key.slice(2).toLowerCase(),value);
  else if(value!==null&&value!==undefined)element.setAttribute(key,String(value));
 }
 for(const child of children)element.append(child);
 return element;
}

// One persistent listener handles the entire row, including blank space and children.
// Replacing rows during a render does not replace the listener.
export function bindGearSlots(gear,onToggle,onRemove,onLock=()=>{}){
 gear.addEventListener("click",event=>{
  const target=event.target?.closest?event.target:event.target?.parentElement;
  const row=target?.closest("[data-gear-slot]");
  if(!row||!gear.contains(row))return;
  const index=Number(row.getAttribute("data-gear-slot"));
  if(!Number.isSafeInteger(index)||index<0)return;
  if(target.closest("[data-slot-lock]")){
   event.preventDefault();event.stopPropagation();onLock(index);return;
  }
  if(target.closest("[data-slot-remove]")){
   event.preventDefault();event.stopPropagation();onRemove(index);return;
  }
  if(target.closest("a"))return;
  event.preventDefault();event.stopPropagation();onToggle(index);
 });
}

export function weaponSpeed(item){
 const speed=Number(item?.speed)||Number(item?.tooltip?.match(/\bSpeed\s+([\d.]+)/i)?.[1]);
 return Number.isFinite(speed)&&speed>0?speed:0;
}
export function formatItemStats(item,names,format=String,weaponOnly=false){
 const stats=Object.entries(item.stats||{}).filter(([k,v])=>v!==0&&(!weaponOnly||k==="dps")).map(([k,v])=>
  ["hit","exp","crit","haste","block","dodge","parry"].includes(k)?format(v)+"% "+(names[k]||k).replace(" %",""):
  format(v)+" "+(names[k]||k));
 if(!weaponOnly){
  for(const line of (item.tooltip||"").split(/\n|(?=Equip:|Use:|Chance on hit:)/)){
   if(!creatureBonus.test(line))continue;
   const types=[...line.matchAll(/\b(undead|demons?|beasts?|dragonkin|dragons?|elementals?|giants?|humanoids?|mechanicals?|critters?|aberrations?)\b/gi)].map(m=>m[0][0].toUpperCase()+m[0].slice(1).toLowerCase());
   const label=[...new Set(types)].join(" / ");
   const conditional=parseStats(line,false);
   for(const [k,v] of Object.entries(conditional)){
    if(!v)continue;
    const percent=["hit","exp","crit","haste","block","dodge","parry"].includes(k);
    stats.push(format(v)+(percent?"%":"")+" "+(names[k]||k).replace(" %","")+" vs "+label);
   }
  }
 }
 const speed=weaponSpeed(item);
 if(speed>0)stats.push(speed.toFixed(2)+" Weapon speed");
 return stats.join(" · ")||(weaponOnly?"":"Special effect");
}

export function equippedSetBonuses(items){
 const sets=new Map();
 for(const item of items){
  if(!item?.tooltip)continue;
  const header=/^([^\n]+?)[ \t]+\(\d+\/([1-9]\d*)\)(?:[ \t]|$)/m.exec(item.tooltip);
  if(!header)continue;
  const name=header[1].trim();
  if(!sets.has(name))sets.set(name,{pieces:new Set(),bonuses:new Map()});
  const set=sets.get(name);
  set.pieces.add(item.name);
  const effects=item.tooltip.slice(header.index+header[0].length);
  for(const match of effects.matchAll(/^[ \t]*\(([1-9]\d*)\)[ \t]*Set[ \t]*:[ \t]*(.+)$/gim)){
   const pieces=Number(match[1]),text=match[2].trim();
   if(text&&pieces<=Number(header[2]))set.bonuses.set(pieces+" "+text,{pieces,text});
  }
 }
 const active=[];
 for(const [name,set] of sets){
  const bonuses=[...set.bonuses.values()].filter(bonus=>bonus.pieces<=set.pieces.size).sort((a,b)=>a.pieces-b.pieces);
  if(bonuses.length)active.push({name,bonuses});
 }
 return active;
}

export function formatTooltipStats(text){
 return String(text).replace(/(^|[\s:])\+(?=\d)/g,"$1");
}

// Keep arbitrary decimal input valid while the arrows adjust by exactly 0.1.
export function stepWeight(value,direction,max){
 const n=Number.isFinite(value)?value:0;
 return Math.min(max,Math.max(0,Number((n+Math.sign(direction)*0.1).toPrecision(15))));
}
