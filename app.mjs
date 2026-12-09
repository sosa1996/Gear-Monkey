import {createNode as node,bindGearSlots} from "./ui.mjs";
import {PROFILES,RAIDS,TYPES,REPS,defaults,hitCap,expCap,eligibility,score,optimize,bonusHit,spellGearCap,canBrowse,rankingPreferenceEnabled,rawStatsOnly,compareCandidates,normalizeEquipped,planEquip,toggleSlotSelection,characterChoices,selectCharacter,resetGearFilters} from "./engine.mjs";
import {SEED,REVIEWED_AT,isResearchCandidate,isPublishedGear} from "./catalog.mjs";
const $=id=>document.getElementById(id);
const statNames={str:"Strength",agi:"Agility",int:"Intellect",ap:"Attack power",sp:"Spell power",crit:"Crit %",haste:"Haste %",dps:"Weapon DPS",pen:"Spell piercing",hit:"Hit %",exp:"Expertise %",sta:"Stamina",spirit:"Spirit",weaponSkill:"Matching weapon skill",overcapHit:"Hit after 8% (estimate)"};
const rankA=["Unranked","Private","Corporal","Sergeant","Master Sergeant","Sergeant Major","Knight","Knight-Lieutenant","Knight-Captain","Knight-Champion","Lieutenant Commander","Commander","Marshal","Field Marshal","Grand Marshal"];
const rankH=["Unranked","Scout","Grunt","Sergeant","Senior Sergeant","First Sergeant","Stone Guard","Blood Guard","Legionnaire","Centurion","Champion","Lieutenant General","General","Warlord","High Warlord"];
const fmt=x=>(Math.round((Number(x)||0)*100)/100).toLocaleString(undefined,{maximumFractionDigits:2});

const options=(e,arr)=>e.replaceChildren(...arr.map(([v,t])=>node("option",{value:v,text:t})));
let catalog=SEED.slice(),settings=defaults(),picks=[],status="Reviewed snapshot · "+REVIEWED_AT,refreshing=false,slot="",activeIndex=null,search="",sort="score",visibleLimit=100,research=false,pendingIds=null;
function profile(){return PROFILES[settings.profile]}
function clamp(x,min,max){return Math.min(max,Math.max(min,Number.isFinite(+x)?+x:min))}
function load(){
 let saved;try{saved=JSON.parse(decodeURIComponent(location.hash.slice(1))||localStorage.getItem("gm-build-v1")||"null")}catch{}
 if(!saved||typeof saved!=="object")return;
 const s=saved.settings||{};const pid=Object.hasOwn(PROFILES,s.profile)?s.profile:"paladin-ret";const p=PROFILES[pid];const d=defaults(p);
 settings={...d,profile:pid,race:Object.hasOwn(p.races,s.race)?s.race:d.race,talent:Math.round(clamp(s.talent??d.talent,0,p.talent.max)),extraHit:clamp(s.extraHit??0,0,8),rank:Math.round(clamp(s.rank??d.rank,0,14)),rep:Math.round(clamp(s.rep??d.rep,0,5)),raidsEnabled:s.raidsEnabled===true,raids:Array.isArray(s.raids)?s.raids.filter(x=>Object.hasOwn(RAIDS,x)):d.raids,avoidT05:s.avoidT05===true,avoidT05Bosses:s.avoidT05Bosses===true,avoidBoeWorldEpics:s.avoidBoeWorldEpics===true,types:Array.isArray(s.types)?s.types.filter(x=>TYPES.includes(x)):d.types,armor:Array.isArray(s.armor)?s.armor.filter(x=>p.armor.includes(x)):d.armor,front:s.front===true,weaponRawStats:s.weaponRawStats===true,trinketRawStats:s.trinketRawStats===true,quality:[2,3,4].includes(+s.quality)?+s.quality:d.quality,requiredStat:Object.hasOwn(statNames,s.requiredStat)?s.requiredStat:""};
 pendingIds=Array.isArray(saved.picks)?saved.picks.slice():null;picks=pendingIds?pendingIds.map(id=>catalog.find(i=>i.id===id)||null):[];
}
function save(){if(pendingIds)return;try{localStorage.setItem("gm-build-v1",JSON.stringify({settings,picks:picks.map(i=>i?.id??null)}))}catch{}}
function eligible(i){return eligibility(i,profile(),settings)}
function normalizePicks(){
 const byId=new Map(catalog.map(i=>[i.id,i]));
 picks=normalizeEquipped(picks.map(i=>byId.get(i?.id)||null),profile(),settings);
}
function renderCharacter(){
 const choices=characterChoices(settings);
 for(const field of ["class","spec","race","faction"]){
  const group=choices[field];
  $("character-"+field).replaceChildren(...group.choices.map(option=>{
   const selected=group.selected===option.value;
   const image=node("img",{class:"character-icon",src:"https://wow.zamimg.com/images/wow/icons/medium/"+option.icon+".jpg",alt:"",width:28,height:28,onerror:event=>{const img=event.currentTarget;if(!img.dataset.fallback){img.dataset.fallback="1";img.src="https://wow.zamimg.com/images/wow/icons/medium/inv_misc_questionmark.jpg";}}});
   return node("button",{type:"button",class:"character-choice"+(selected?" selected":""),"aria-pressed":selected,title:option.description?option.label+" · "+option.description:option.label,"data-value":option.value,onClick:()=>applyCharacter(field,option.value)},[image,node("span",{text:option.label})]);
  }));
 }
}
function applyCharacter(field,value){
 const next=selectCharacter(settings,field,value);
 if(!next||next.profile===settings.profile&&next.race===settings.race)return;
 if(next.profile!==settings.profile){
  settings={...defaults(PROFILES[next.profile]),...next};pendingIds=null;picks=[];slot="";activeIndex=null;
  configure();changed();refresh(true);
 }else{
  settings.race=next.race;renderCharacter();changed();
 }
 // Keep keyboard focus in the updated control group.
 const selected=$("character-"+field).querySelector('[aria-pressed="true"]');
 selected?.focus({preventScroll:true});
}
function configure(){
 const p=profile();
 renderCharacter();
 for(const k of ["talent","extraHit","rank","rep","quality","requiredStat"]){$(k).value=settings[k]}
 for(const k of ["front","avoidT05","avoidT05Bosses","avoidBoeWorldEpics","raidsEnabled","weaponRawStats","trinketRawStats"])$(k).checked=settings[k];
 $("talent").max=p.talent.max;
 const checks=(id,values,key)=>$(id).replaceChildren(...values.map(v=>{const input=node("input",{type:"checkbox"});input.checked=settings[key].includes(v);input.addEventListener("change",()=>{settings[key]=input.checked?[...new Set([...settings[key],v])]:settings[key].filter(x=>x!==v);changed()});return node("label",{class:"check"},[input,document.createTextNode(v)])}));
 checks("types",TYPES,"types");checks("armor",p.armor,"armor");
 options($("requiredStat"),[["","Any stat"],...Object.entries(statNames)]);$("requiredStat").value=settings.requiredStat;
 options($("slot"),[["","All slots"],...[...new Set(p.slots)].map(x=>[x,x])]);$("slot").value=slot;
 $("weights").replaceChildren(...Object.entries({...p.weights,hit:p.hitWeight,exp:p.expertiseWeight,weaponSkill:p.weaponSkillWeight,overcapHit:p.overcapHitWeight}).flatMap(([k,v])=>[node("span",{text:statNames[k]||k}),node("b",{text:fmt(v)})]));
}
function raidControls(){
 $("raids").replaceChildren(...Object.entries(RAIDS).map(([raid,date])=>{
  const unlocked=Date.now()>=Date.parse(date),input=node("input",{type:"checkbox"});input.checked=settings.raids.includes(raid);input.disabled=!settings.raidsEnabled;
  input.addEventListener("change",()=>{settings.raids=input.checked?[...new Set([...settings.raids,raid])]:settings.raids.filter(r=>r!==raid);changed()});
  return node("div",{},[node("label",{class:"check"},[input,document.createTextNode(raid)]),node("div",{class:"lock",text:unlocked?"Unlocked · only known eligible loot":"Scheduled unlock: "+new Date(date).toLocaleString()})]);
 }));
}
function details(i){
 return Object.entries(i.stats).filter(([k,v])=>v!==0).map(([k,v])=>(["hit","exp","crit","haste"].includes(k)?fmt(v)+"% "+statNames[k].replace(" %",""):"+"+fmt(v)+" "+(statNames[k]||k))).join(" · ")||"Special effect (unscored)";
}
function showTip(e,i){
 const t=$("tooltip");t.replaceChildren(node("b",{class:"q"+i.quality,text:i.name}),node("div",{text:i.tooltip.replace(i.name,"").trim()}),node("div",{class:"extra",text:(i.routes.length?i.routes.map(r=>r.label):i.sourceLabels||[]).join("\n")}));t.style.display="block";
 const rect=e.currentTarget.getBoundingClientRect(),w=t.offsetWidth,h=t.offsetHeight;
 t.style.left=Math.max(8,Math.min(rect.right+10,innerWidth-w-8))+"px";t.style.top=Math.max(8,Math.min(rect.top,innerHeight-h-8))+"px";
}
function hideTip(){$("tooltip").style.display="none"}
function itemLink(i,icon=false){
 const a=node("a",{href:"https://www.wowhead.com/forever/item="+i.id,target:"_blank",rel:"noopener noreferrer",class:icon?"":"itemname q"+i.quality,"aria-label":i.name+" on Wowhead Forever"});
 if(icon){const img=node("img",{class:"icon q"+i.quality,src:"https://wow.zamimg.com/images/wow/icons/medium/"+i.icon+".jpg",alt:i.name,loading:"lazy"});a.append(img)}else a.textContent=i.name;
 a.addEventListener("click",e=>e.stopPropagation());a.addEventListener("mouseenter",e=>showTip(e,i));a.addEventListener("mouseleave",hideTip);a.addEventListener("focus",e=>showTip(e,i));a.addEventListener("blur",hideTip);return a;
}
function sourceText(i){
 return i.routes.filter(r=>{const copy={...i,routes:[r]};return eligible(copy)}).map(r=>r.label).join(" / ");
}
function render(){
 normalizePicks();const p=profile(),s=score(p,settings,picks),hit=s.stats.hit||0,expertise=s.stats.exp||0,need=hitCap(p,settings),exp=expCap(p,settings);
 $("talentVal").textContent=settings.talent+"/"+p.talent.max+" · "+fmt(settings.talent*p.talent.hitPerPoint)+"% hit";
 $("gearHitNeed").textContent=fmt(need)+"% from gear";
 $("rankVal").textContent="Rank "+settings.rank+" · "+(p.races[settings.race].faction==="Horde"?rankH:rankA)[settings.rank];
 $("repVal").textContent=REPS[settings.rep];raidControls();
 const metric=(label,value,sub,bar)=>node("div",{class:"metric"},[node("small",{text:label}),node("strong",{text:value}),node("small",{text:sub}),...(bar===undefined?[]:[node("div",{class:"meter"},[node("i",{style:"width:"+Math.min(100,bar)+"%"})])])]);
 $("summary").replaceChildren(metric("Weighted score",fmt(s.score),"AP equivalent"),metric("Equipped",picks.filter(Boolean).length+"/"+p.slots.length,"reviewed slots"),metric("Total melee hit",fmt(hit+bonusHit(p,settings))+"%",fmt(hit)+"% gear + "+fmt(bonusHit(p,settings))+"% other · "+fmt(Math.max(0,need-hit))+"% short",Math.min(100,(hit+bonusHit(p,settings))/p.meleeHit*100)),metric("Expertise",fmt(expertise)+"%",fmt(exp)+"% cap",expertise/exp*100));
 $("gear").replaceChildren(...p.slots.map((name,index)=>{
  const i=picks[index],label=name+(p.slots.filter(x=>x===name).length>1?" "+(p.slots.slice(0,index+1).filter(x=>x===name).length):"");
  const selected=activeIndex===index;
  const browseLabel=selected?"Show all slots":"Browse "+label;
  const actions=[node("button",{type:"button",class:"slot-toggle",text:selected?"✓":"›","aria-pressed":selected,"aria-label":browseLabel,title:browseLabel})];
  if(i)actions.push(node("button",{type:"button",text:"×","data-slot-remove":"","aria-label":"Remove "+i.name,title:"Remove "+i.name}));
  return node("div",{class:"slot"+(!i?" empty":"")+(selected?" active":""),"data-gear-slot":index,title:browseLabel},[i?itemLink(i,true):node("div",{class:"emptyIcon",text:"+"}),node("div",{},[node("div",{class:"slotlabel",text:label}),i?itemLink(i):node("span",{class:"slot-prompt",text:selected?"Click again to show all":"Choose item"})]),node("div",{class:"slot-actions"},actions)]);
 }));
 $("browser-title").textContent=slot?"Item browser · "+slot:"Item browser";
 $("slot").value=slot;
 const pool=catalog.filter(eligible);
 const candidates=research?catalog.filter(i=>isResearchCandidate(i)&&canBrowse(i,p,settings)&&i.sourceTypes?.some(t=>settings.types.includes(t))):pool;
 const matches=candidates.filter(i=>(!slot||i.slot===slot)&&(!search||(i.name+" "+sourceText(i)+" "+(i.sourceLabels||[]).join(" ")+" "+details(i)).toLowerCase().includes(search)));
 function candidate(i){return planEquip(i,p,settings,picks,activeIndex);}
 const evaluated=matches.map(i=>({i,...candidate(i)}));
 const rankingActive=rankingPreferenceEnabled(pool,p,settings);
 evaluated.sort((a,b)=>compareCandidates(a,b,p,settings,rankingActive,slot,sort));
 $("count").textContent=matches.length+" matches · "+pool.length+" eligible · "+catalog.length+" catalog gear";
 $("results").replaceChildren(...(evaluated.length?evaluated.slice(0,visibleLimit).map(({i,value,index,status:action,reason})=>{
  const equipped=action==="equipped",blocked=research||action==="unavailable"||action==="blocked";
  const labels={equip:"Equip",duplicate:"Equip copy",move:"Move here",replace:"Replace"};
  const why=research?"Named source in the data; exact acquisition requirements are not confirmed.":reason;
  const b=node("button",{text:research?"Unverified source":equipped?"Equipped":blocked?"Blocked":labels[action]||"Equip",title:why,"aria-label":(labels[action]||action)+" "+i.name+". "+why,onClick:()=>{const plan=planEquip(i,profile(),settings,picks,activeIndex);if(plan.index>=0&&plan.picks){pendingIds=null;picks=plan.picks;hideTip();render()}}});b.disabled=blocked||equipped||index<0;
  const source=node("div",{class:"source",text:(research?"Unverified acquisition · "+(i.sourceLabels||[]).join(" / "):sourceText(i))+" "});
  return node("div",{class:"itemrow","data-item-slot":i.slot},[itemLink(i,true),node("div",{},[itemLink(i),source,node("div",{class:"statline",text:details(i)}),...(rawStatsOnly(i,settings)?[node("div",{class:"source",text:"Raw stats only"})]:[])]),node("div",{},[node("div",{class:"score",text:equipped?"In set":blocked?(research?"Source unverified":"Restricted"):Number.isFinite(value)?(value>=0?"+":"")+fmt(value)+" AP":"Restricted"}),b,...(blocked?[node("div",{class:"source",text:why})]:[])])]);
 }):[node("div",{class:"blank",text:"No items match these filters. Try widening your source, faction, quality or reputation limits."})]));
 $("more").hidden=evaluated.length<=visibleLimit;$("status").textContent=status+" · "+catalog.length+" gear records · "+catalog.filter(i=>i.approved).length+" with supported acquisition routes";
 $("refresh").disabled=refreshing;save();
}
function changed(){visibleLimit=100;hideTip();render()}
function setSlotFilter(next){
 slot=next.slot;activeIndex=next.activeIndex;
 changed();$("results").scrollTop=0;
}
load();configure();normalizePicks();
bindGearSlots($("gear"),index=>setSlotFilter(toggleSlotSelection(profile(),activeIndex,index)),index=>{
 pendingIds=null;picks[index]=null;hideTip();render();
});
for(const k of ["talent","extraHit","rank","rep"]){$(k).addEventListener("input",()=>{settings[k]=clamp($(k).value,0,k==="extraHit"?8:k==="talent"?profile().talent.max:k==="rank"?14:5);changed()})}
for(const k of ["front","avoidT05","avoidT05Bosses","avoidBoeWorldEpics","raidsEnabled","weaponRawStats","trinketRawStats"])$(k).addEventListener("change",()=>{settings[k]=$(k).checked;changed()});
for(const k of ["quality","requiredStat"])$(k).addEventListener("change",()=>{settings[k]=k==="quality"?+$(k).value:$(k).value;changed()});
$("slot").addEventListener("change",()=>setSlotFilter({slot:$("slot").value,activeIndex:null}));
$("sort").addEventListener("change",()=>{sort=$("sort").value;changed()});$("query").addEventListener("input",()=>{search=$("query").value.trim().toLowerCase();changed()});
$("reset").addEventListener("click",()=>{settings=resetGearFilters(settings);slot="";activeIndex=null;search="";$("query").value="";configure();render()});
$("clear").addEventListener("click",()=>{pendingIds=null;picks=[];render()});
$("autofill").addEventListener("click",()=>{pendingIds=null;picks=optimize(catalog,profile(),settings).picks;slot="";activeIndex=null;$("slot").value="";render()});
$("share").addEventListener("click",async()=>{let url=new URL(location.href);url.hash=encodeURIComponent(JSON.stringify({settings,picks:picks.map(i=>i?.id??null)}));try{await navigator.clipboard.writeText(url.href);$("share").textContent="Link copied!";setTimeout(()=>$("share").textContent="Copy build link",1800)}catch{location.hash=url.hash;prompt("Copy this build link",url.href)}});
async function refresh(manual=false){
 if(refreshing)return;const requestedProfile=settings.profile;refreshing=true;status="Checking Forever data…";render();
 try{
  const res=await fetch("/api/catalog?schema=3&profile="+encodeURIComponent(requestedProfile)+(manual?"&refresh="+Date.now():""),{cache:manual?"no-store":"default",signal:AbortSignal.timeout(30000)});
  if(!res.ok)throw new Error("HTTP "+res.status);
  const data=await res.json();if(requestedProfile!==settings.profile)return;
  if(data.version!=="Forever"||!Array.isArray(data.items)||data.items.length===0)throw new Error("Invalid catalog");
  const next=data.items.filter(i=>i.version==="Forever"&&i.dataOrigin==="wowhead-forever-cache"&&Array.isArray(i.routes)&&i.stats&&isPublishedGear(i));
  if(!next.length)throw new Error("Empty gear database");catalog=next;
  if(pendingIds){picks=pendingIds.map(id=>catalog.find(i=>i.id===id)||null);pendingIds=null;}
  status="Checked "+new Date(data.checkedAt).toLocaleString()+" · Wowhead data snapshot "+(data.latestUpstreamAt?.slice(0,10)||"unknown");
 }catch(err){status="Refresh unavailable · retaining "+(catalog.length>SEED.length?"last loaded catalog":"offline seed only ("+REVIEWED_AT+")");}
 finally{refreshing=false;if(requestedProfile!==settings.profile)refresh(true);else render()}
}
$("research").addEventListener("change",()=>{research=$("research").checked;changed()});
$("more").addEventListener("click",()=>{visibleLimit+=100;render()});
$("refresh").addEventListener("click",()=>refresh(true));
render();refresh();setInterval(()=>refresh(),6*60*60*1000);
