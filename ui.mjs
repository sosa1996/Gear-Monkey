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
  const set=itemTooltip(item,items).set;
  if(!set)continue;
  const key=item.tooltipSetId||set.name;
  if(!sets.has(key))sets.set(key,{name:set.name,bonuses:new Map()});
  const group=sets.get(key);
  for(const bonus of set.bonuses){
   if(bonus.active)group.bonuses.set(bonus.text,{pieces:bonus.required,text:bonus.effect});
  }
 }
 return [...sets.values()].filter(set=>set.bonuses.size).map(set=>({
  name:set.name,bonuses:[...set.bonuses.values()].sort((a,b)=>a.pieces-b.pieces)
 }));
}

export function formatTooltipStats(text){
 return String(text).replace(/(^|[\s:])\+(?=\d)/g,"$1");
}

// Keep arbitrary decimal input valid while the arrows adjust by exactly 0.1.
export function stepWeight(value,direction,max){
 const n=Number.isFinite(value)?value:0;
 return Math.min(max,Math.max(0,Number((n+Math.sign(direction)*0.1).toPrecision(15))));
}

// Compare whole source names so similarly named quests and locations stay distinct.
function sourceParts(label){
 return new Set(label.toLowerCase().replace(/\s+/g," ").replace(/[\u2019\u2018]/g,"'")
  .replace(/\b(honored|revered|exalted|friendly|neutral) with /g,"$1 \u00b7 ")
  .replace(/:\s*requires\s+/g," \u00b7 ").replace(/\s+vendor:\s*$/,"")
  .split(/[\u00b7()\/]|\s+or\s+/).map(part=>part.trim().replace(/^the\s+|[,.:]+$/g,"")).filter(Boolean));
}
function groupSourceLabels(labels){
 const groups=new Map();
 for(const label of labels){
  const detail=label.match(/^(.+?)\s+\u00b7\s+(.+)$/)||label.match(/^(.+?)\s+\(([^()]+)\)$/);
  const name=detail?detail[1]:label;
  if(!groups.has(name))groups.set(name,{label,details:new Set()});
  if(detail)groups.get(name).details.add(detail[2]);
 }
 return [...groups].map(([name,{label,details}])=>{
  if(details.size<2)return label;
  const both=details.delete("both factions");
  return name+" \u00b7 "+[...details].join(" / ")+(both?" (both factions)":"");
 });
}
function tooltipSourceLines(item,lines){
 const labels=item.routes?.length?item.routes.map(r=>r.label):item.sourceLabels||[];
 const entries=labels.filter(Boolean).flatMap(label=>label.split(/(?<=\))\s+\/\s+(?=[^/]+\()/)).map(label=>({label:label.trim(),parts:sourceParts(label)}));
 const sources=entries.filter((entry,index)=>entry.parts.size&&!entries.some((other,n)=>
  (other.parts.size>entry.parts.size||other.parts.size===entry.parts.size&&n<index)&&
  [...entry.parts].every(part=>other.parts.has(part))));
 const used=new Set();
 const seen=new Set();
 const body=[];
 for(const line of lines){
  const match=line.match(/^(Dropped by|Sold by):\s*(.+)$/i);
  if(!match){body.push(line);continue;}
  const names=sourceParts(match[2]);
  const key=match[1].toLowerCase()+":"+match[2].toLowerCase();
  if(seen.has(key))continue;
  seen.add(key);
  const source=sources.find(entry=>[...names].every(name=>entry.parts.has(name))&&!used.has(entry));
  if(!source){body.push(line);continue;}
  used.add(source);
  // Keep the drop chance next to the boss and add its dungeon to the same line.
  const parts=source.label.split(/\s*\u00b7\s*/);
  if(source.parts.size===names.size)body.push(line);
  else if(parts.length===2&&parts[1].toLowerCase()===match[2].toLowerCase())body.push(line+" ("+parts[0]+")");
  else body.push(source.label);
 }
 return {lines:body,sources:groupSourceLabels(sources.filter(entry=>!used.has(entry)).map(entry=>entry.label))};
}

const setHeader=/^(.+?)\s+\(\d+\/(\d+)\)(?:[ \t]+(.*))?$/;
export function itemTooltip(item,equipped){
 const {lines,sources}=tooltipSourceLines(item,(item.tooltip||"").split(/\r?\n/).map(line=>line.trim()));
 if(lines[0]===item.name)lines.shift();
 const body=[],header=[];
 const binding=/\b(?:Binds when (?:picked up|equipped|used)|Soulbound|Binds to account)\b/i;
 let bind="",slot=item.slot,type=item.armor||item.weapon||"",inHeader=true;
 for(let line of lines){
  if(inHeader){
   line=line.replace(/^Item Level\s+\d+\s*/i,"");
   const match=line.match(binding);
   if(match){bind=match[0];line=line.replace(bind,"").trim();}
   if(!line)continue;
   const slotAt=item.slot&&line.match(/(?:^|\s)(Head|Neck|Shoulder|Back|Chest|Robe|Wrist|Hands|Waist|Legs|Feet|Finger|Trinket|Two-Hand|One-Hand|Main Hand|Off Hand|Ranged|Thrown|Relic|Shield|Libram|Idol|Totem)(?:\s+([\w -]+))?$/i);
   if(slotAt){
    const prefix=line.slice(0,slotAt.index).trim();
    if(prefix)header.push(prefix);
    slot=slotAt[1];type=slotAt[2]||type;
    inHeader=false;continue;
   }
   if(/^(?:Unique\b|Crafted$|Sanctified$)/.test(line)){header.push(line);continue;}
   inHeader=false;
  }
  body.push(line);
 }
 while(body.length&&!body[0])body.shift();
 const index=body.findIndex(line=>setHeader.test(line));
 if(index<0)return {bind,slot,type,header,sources,body};
 const [_,name,total,first]=body[index].match(setHeader);
 const tail=body.slice(index+1);
 const names=first?[first]:[];
 while(names.length<Number(total)&&tail.length){
  if(/^\(\d+\)\s*Set|^Sell Price:|^Dropped by:/i.test(tail[0]))break;
  const line=tail.shift();if(line)names.push(line);
 }
 const members=item.setMembers?.length===Number(total)?item.setMembers:names.map(name=>({name,ids:[]}));
 const unidentified=new Map();
 const pieces=members.map(member=>({name:member.name,equipped:false}));
 for(const piece of equipped){
  if(!piece)continue;
  if(item.tooltipSetId&&piece.tooltipSetId&&item.tooltipSetId!==piece.tooltipSetId)continue;
  // A related ID can itself be the primary ID of another piece in the set.
  let index=members.findIndex(member=>piece.id!=null&&member.ids[0]===piece.id);
  if(index<0)index=members.findIndex(member=>member.ids.includes(piece.id));
  if(index<0&&piece.tooltip?.split("\n").some(line=>line.trim().match(setHeader)?.[1]===name)){
   index=members.findIndex(member=>member.name===piece.name);
  }
  if(index<0&&item.tooltipSetId&&item.tooltipSetId===piece.tooltipSetId){
   // Some upstream armor rosters only identify a piece as "Item #...".
   const key=piece.id??piece.name;
   index=unidentified.get(key)??members.findIndex((member,n)=>/^Item #\d+$/.test(member.name)&&!pieces[n].equipped);
   if(index>=0)unidentified.set(key,index);
  }
  if(index>=0)pieces[index]={name:piece.name,equipped:true};
 }
 const count=pieces.filter(piece=>piece.equipped).length;
 const bonuses=[];
 while(tail.length){
  if(!tail[0]){tail.shift();continue;}
  const bonus=tail[0].match(/^\((\d+)\)\s*Set\s*:\s*(.*)/i);
  if(!bonus)break;
  const required=Number(bonus[1]);
  bonuses.push({text:tail.shift(),effect:bonus[2].trim(),required,active:count>=required});
 }
 return {bind,slot,type,header,sources,body:body.slice(0,index),set:{name,total:Number(total),count,pieces,bonuses},tail};
}
