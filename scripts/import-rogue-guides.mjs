import fs from 'node:fs';
// Run from repository root after saving the three Wowhead guides and six
// faction-specific Zockify pre-raid pages as rogue-*.local.html.
const raw=JSON.parse(fs.readFileSync('forever-cache.local.json'));
const current={22005:226829,22008:226826,22003:226831,22002:226832,22004:226830,22006:226828,22007:226827,22009:226825};
const lists={},routes={};
const add=(id,r)=>{(routes[id]??=[]).push(r);};
for(const spec of ['combat','assassination','subtlety']){
 const url=`https://www.wowhead.com/forever/guide/classes/rogue/${spec}/bis-gear`;
 const html=fs.readFileSync(`rogue-${spec}.local.html`,'utf8');
 const dictionaries={};
 for(const match of html.matchAll(/WH\.Gatherer\.addData\((\d+), 16, (\{[^\n]*\})\);/g)){
  Object.assign(dictionaries[match[1]]??={},JSON.parse(match[2]));
 }
 const types={npc:1,object:2,item:3,quest:5,spell:6,zone:7,faction:8,skill:15};
 const plain=text=>text.replace(/\[(npc|object|item|quest|spell|zone|faction|skill)=(\d+)[^\]]*\]/g,(_,type,id)=>dictionaries[types[type]]?.[id]?.name_enus||`${type} ${id}`).replace(/\[[^\]]*\]/g,'').replace(/\\r\\n/g,' ').trim();
 const ids=new Set();
 for(const row of html.replaceAll('\\/','/').matchAll(/\[tr[^\]]*\]([\s\S]*?)\[\/tr\]/g)){
  const cells=[...row[1].matchAll(/\[td[^\]]*\]([\s\S]*?)\[\/td\]/g)].map(m=>m[1]);
  if(cells.length<3)continue;
  for(const match of cells[1].matchAll(/\[item=(\d+)/g)){
   const id=current[match[1]]||+match[1],item=raw.find(i=>i.itemId===id);
   if(!item||!/<table width="100%">/.test(item.tooltipHtml||''))continue;
   ids.add(id);
   const source=cells[2],label=plain(source),base={label,evidence:url,...(id===260205?{faction:'Alliance'}:{})};
   // Stormshroud Pants acquisition is disputed in the updated Assassination guide.
   if(id===15057)continue;
   if(/World BoE/i.test(source))add(id,{...base,type:'Drop',label:'World drop · bind on equip',boeWorldEpic:true});
   else if(/\[skill=(165|164|197)\]/.test(source))add(id,{...base,type:'Crafted',label:plain(source.match(/\[skill=\d+\]/)[0])});
   else if([286613,284101].includes(id)&&/\[npc=/.test(source))add(id,{...base,type:'Drop'});
   else if(/\[quest=/.test(source))add(id,{...base,type:'Quest',questVerified:true,...(/Darkmantle/.test(item.name)?{classNames:['Rogue']}:{}),tier05QuestReward:/Darkmantle/.test(item.name),label:label.replace(/Vendor:.*/, '').trim()});
   else if(/\[npc=227853\]/.test(source))add(id,{...base,type:'Vendor',label:'Pix Xizzix · Tarnished Undermine Real'});
   else if(/Exalted|Revered|Honored/.test(source)){
    const faction=/Highlander|Protector|Stormstrike|Electrified|Honor Guard/.test(item.name)?'Alliance':/Defiler|Legionnaire|Frostbite|Glacial|Deathguard/.test(item.name)?'Horde':'Both';
    add(id,{...base,type:'Reputation',rep:/Exalted/.test(source)?5:/Revered/.test(source)?4:3,faction});
   }
  }
 }
 lists[url]=[...ids].sort((a,b)=>a-b);
 for(const faction of ['alliance','horde']){
  const page=fs.readFileSync(`rogue-${spec}-${faction}.local.html`,'utf8');
  if(!page.replace(/<[^>]+>/g,'').includes(`${spec[0].toUpperCase()+spec.slice(1)} Rogue Pre-Raid BiS`))throw Error('Wrong pre-raid page');
  const selected=new Set();
  const section=page.slice(page.indexOf('<h2'),page.indexOf('How the Pre-Raid BiS Lists Work'));
  for(const m of section.matchAll(/class="z-icon-link__name">([^<]+)</g)){
   const name=m[1].replaceAll('&#039;',"'").replaceAll('&#39;',"'").replaceAll('&amp;','&');
   for(const item of raw.filter(i=>i.name===name))if(!/^(Pattern|Plans|Recipe|Schematic):/.test(item.name)&&/<table width="100%">/.test(item.tooltipHtml||''))selected.add(current[item.itemId]||item.itemId);
  }
  lists[`https://www.zockify.com/forever/bis/?class=rogue&faction=${faction}&phase=pre-raid&spec=${spec}`]=[...selected].sort((a,b)=>a-b);
 }
}
const marker='// BEGIN GENERATED ROGUE GUIDES';
let data=fs.readFileSync('guide-data.mjs','utf8').split(marker)[0];
data+=`${marker}\n// Reviewed 2026-12-10. Legacy Darkmantle IDs resolve to current Forever rewards.\nObject.assign(guideItems,${JSON.stringify(lists,null,2)});\n`;
for(const [id,values] of Object.entries(routes))data+=`guideAcquisition[${id}]=[...(guideAcquisition[${id}]||[]),...${JSON.stringify(values)}];\n`;
fs.writeFileSync('guide-data.mjs',data);
console.log(Object.fromEntries(Object.entries(lists).map(([url,ids])=>[url,ids.length])));
