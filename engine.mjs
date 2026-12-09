// Gear Monkey: spec-independent eligibility and set optimization.
export const RAIDS = Object.freeze({
  "The Barrow Deeps": "2026-12-09T23:00:00Z",
  "Hyjal Summit": "2026-12-09T23:00:00Z",
  "Onyxia's Lair": "2026-12-09T23:00:00Z"
});
export const TYPES = ["Dungeon","Quest","Crafted","Vendor","Drop","Reputation","PvP"];
export const REPS = ["No reputation grind","Neutral","Friendly","Honored","Revered","Exalted"];
export const PROFILES = {
  "paladin-ret": {
    className:"Paladin", name:"Retribution", level:60,
    races:{Human:{faction:"Alliance",hit:0},Dwarf:{faction:"Alliance",hit:1},Undead:{faction:"Horde",hit:0}},
    armor:["Cloth","Leather","Mail","Plate"],
    slots:["Head","Neck","Shoulder","Back","Chest","Wrist","Hands","Waist","Legs","Feet","Finger","Finger","Trinket","Trinket","Two-Hand","Relic"],
    weapons:["Axe","Mace","Sword","Polearm"], talent:{name:"Precision",max:3,hitPerPoint:1},
    meleeHit:8,spellHit:17,expertiseBehind:6.5,expertiseFront:14,
    weights:{str:2.4,agi:1.9,int:1.5,ap:1,sp:1.9,crit:37.6,haste:36.9,dps:14,pen:.5},
    hitWeight:71.4,expertiseWeight:52.9,
    // Additional spell hit has residual value, but the guide provides no reliable separate weight.
    overcapHitWeight:14.28,weaponSkillWeight:32,
    // 20% residual hit is a tunable modeling assumption, not a published guide weight.
    source:"https://www.wowhead.com/forever/guide/classes/paladin/retribution/stat-priority-pve-dps",
    // Set bonuses/procs require separate verified simulation models. Do not invent AP values.
    setBonuses:[{key:"soulforge",pieces:6,stats:{sp:23}}]
  }
};
export function defaults(profile=PROFILES["paladin-ret"]){
  return {profile:"paladin-ret",race:Object.keys(profile.races)[0],talent:3,extraHit:0,rank:8,rep:3,
    raidsEnabled:false,raids:Object.keys(RAIDS),avoidT05:false,avoidT05Bosses:false,avoidBoeWorldEpics:false,types:[...TYPES],armor:[...profile.armor],
    front:false,quality:2,requiredStat:"",weaponRawStats:false,trinketRawStats:false};
}
export function hitCap(p,f){return Math.max(0,p.meleeHit-f.talent*p.talent.hitPerPoint-p.races[f.race].hit-f.extraHit)}
export function expCap(p,f){return f.front?p.expertiseFront:p.expertiseBehind}
// Separate acquisition filters. Old cache/seed records may only have item-level flags.
const t05QuestName=/Falrin.s Vendetta|An Earnest Proposition|Just Compensation|Anthion.s Parting Words|Saving the Best for Last|Tier 0\.5 completion/i;
const t05BossName=/Theldren|Lord Valthalak|Mor Grayhoof|Isalien|Kormok|Jarien|Sothos|Executor Asharell|Tier 0\.5 summon/i;
const questReward=item=>item.tier05===true||/^Beads of Ogre (?:Might|Mojo)$/i.test(item.name||"");
const boeEpic=item=>item.quality===4&&/\bBinds when equipped\b/i.test(item.tooltip||"");
const worldLabel=/\bworld drops?\b|\brare elites?\b/i;
function excludedAcquisitionRoute(item,r,f){
  const quest=r.tier05QuestReward??(questReward(item)||((r.type==="Quest"||r.type==="Vendor")&&t05QuestName.test(r.label||"")));
  const boss=r.tier05Boss??((r.type==="Dungeon"||r.type==="Drop")&&(item.tier05Required===true||t05BossName.test(r.label||"")));
  const world=r.boeWorldEpic??(boeEpic(item)&&r.type==="Drop"&&worldLabel.test(r.label||""));
  return !!(f.avoidT05&&quest||f.avoidT05Bosses&&boss||f.avoidBoeWorldEpics&&world);
}
function excludedAcquisitionItem(item,f){
  if(item.routes?.length)return item.routes.every(r=>excludedAcquisitionRoute(item,r,f));
  // Research-only records never become equippable; filter clear source matches.
  const types=item.sourceTypes||[],labels=item.sourceLabels||[];
  const world=boeEpic(item)&&types.includes("Drop")&&(labels.some(s=>worldLabel.test(s))||types.every(t=>t==="Drop"||t==="Other"));
  return !!(f.avoidT05&&questReward(item)||f.avoidT05Bosses&&item.tier05Required||f.avoidBoeWorldEpics&&world);
}
export function eligibility(item,p,f,now=Date.now()){
  if(!item||item.version!=="Forever"||item.approved!==true||!Number.isSafeInteger(item.id)||!item.name||!item.stats||!p.slots.includes(item.slot))return false;
  if(!Array.isArray(item.classes)||!item.classes.includes(p.className))return false;
  if(item.faction!=="Both"&&item.faction!==p.races[f.race].faction)return false;
  if(item.armor&&!f.armor.includes(item.armor))return false;
  if(item.slot==="Two-Hand"&&!p.weapons.includes(item.weapon))return false;
  if(item.quality<f.quality||f.requiredStat&&!(item.stats[f.requiredStat]>0))return false;
  if(!Array.isArray(item.routes)||!item.routes.length)return false;
  return item.routes.some(r=>{
    if(excludedAcquisitionRoute(item,r,f))return false;
    if(r.verified!==true||!r.label||!Number.isInteger(r.rank)||!Number.isInteger(r.rep)||r.rank<0||r.rank>14||r.rep<0||r.rep>5)return false;
    if(r.rank>f.rank||r.rep>f.rep)return false;
    if(r.faction!=="Both"&&r.faction!==p.races[f.race].faction)return false;
    if(r.classNames&&!r.classNames.includes(p.className))return false;
    if(!Array.isArray(r.raidDependencies))return false;
    if((r.type==="Raid"||r.raidDependencies.length)&&(!f.raidsEnabled||!r.raidDependencies.length))return false;
    if(r.raidDependencies.some(raid=>!Object.hasOwn(RAIDS,raid)||!f.raids.includes(raid)||now<Date.parse(RAIDS[raid])))return false;
    if(r.type!=="Raid"&&!f.types.includes(r.type))return false;
    if(r.type==="Quest"&&r.questVerified!==true)return false;
    return true;
  });
}
const n=(stats,k)=>Number(stats?.[k])||0;
export function bonusHit(p,f){return f.talent*p.talent.hitPerPoint+p.races[f.race].hit+f.extraHit}
export function spellGearCap(p,f){return Math.max(0,(p.spellHit??p.meleeHit)-bonusHit(p,f))}
export function hitValue(p,f,h){const melee=Math.min(hitCap(p,f),Math.max(0,h)),spell=Math.min(spellGearCap(p,f),Math.max(0,h));return melee*p.hitWeight+Math.max(0,spell-melee)*(p.overcapHitWeight||0)}
export function canBrowse(item,p,f){return !!item&&item.version==="Forever"&&item.classes?.includes(p.className)&&p.slots.includes(item.slot)&&(!item.armor||f.armor.includes(item.armor))&&(item.slot!=="Two-Hand"||p.weapons.includes(item.weapon))&&item.quality>=f.quality&&!excludedAcquisitionItem(item,f)&&(!f.requiredStat||item.stats?.[f.requiredStat]>0)&&(!item.faction||item.faction==="Both"||item.faction===p.races[f.race].faction);}


export function guidePreferenceEnabled(items,p,f,now=Date.now()){
 return p.className==="Paladin"&&p.name==="Retribution"&&!items.some(i=>i.routes?.some(r=>r.raidDependencies?.length&&eligibility({...i,routes:[r]},p,f,now)));
}
const WEAPON_SLOTS=["Two-Hand","One-Hand","Main Hand","Off Hand","Ranged"];
export function rawStatsOnly(i,f={}){
 return !!(f.weaponRawStats&&WEAPON_SLOTS.includes(i.slot)||f.trinketRawStats&&i.slot==="Trinket");
}
export function guideTieRank(i,f={}){
 return rawStatsOnly(i,f)?0:(i.expertRank||0);
}
export function guidePreference(i,p,enabled,f={}){
 return enabled&&([...WEAPON_SLOTS,"Trinket","Relic"].includes(i.slot))?guideTieRank(i,f):0;
}
// The item browser and optimizer must both respect the independent raw-stat overrides.
// AP remains the passive-stat score; expert tiers are ranking preferences, not invented proc AP.
export function compareCandidates(a,b,p,f,enabled,slot,sort="score"){
 const delta=b.value-a.value;
 const byName=()=>a.i.name.localeCompare(b.i.name)||a.i.id-b.i.id;
 const guideOrder=guideTieRank(b.i,f)-guideTieRank(a.i,f);
 if(sort==="name")return byName();
 if(sort==="expert")return guideOrder||delta||byName();
 if(sort==="score"){
  const specialOrder=slot?guidePreference(b.i,p,enabled,f)-guidePreference(a.i,p,enabled,f):0;
  const speedOrder=WEAPON_SLOTS.includes(a.i.slot)&&a.i.slot===b.i.slot&&!rawStatsOnly(a.i,f)&&!rawStatsOnly(b.i,f)?(b.i.speed||0)-(a.i.speed||0):0;
  return specialOrder||delta||guideOrder||speedOrder||byName();
 }
 return (b.i.stats[sort]||0)-(a.i.stats[sort]||0)||delta||byName();
}
function activeSetStats(p,items){
 const s={};
 for(const b of p.setBonuses||[])if(items.filter(i=>i.setKey===b.key).length>=b.pieces)for(const [k,v] of Object.entries(b.stats))s[k]=(s[k]||0)+v;
 return s;
}
export const base=(p,i,weapon=null)=>Object.entries(p.weights).reduce((sum,[k,w])=>sum+n(i.stats,k)*w,0)+(weapon?n(i.stats,"skill:"+weapon)*(p.weaponSkillWeight||0):0);
export function score(p,f,items){
 const equipped=items.filter(Boolean),weapon=equipped.find(i=>i.slot==="Two-Hand")?.weapon||null,s={};
 for(const i of equipped)for(const [k,v] of Object.entries(i.stats))s[k]=(s[k]||0)+v;
 const bonus=activeSetStats(p,equipped);for(const [k,v] of Object.entries(bonus))s[k]=(s[k]||0)+v;
 return {stats:s,score:equipped.reduce((a,i)=>a+base(p,i,weapon),0)+base(p,{stats:bonus},weapon)+hitValue(p,f,n(s,"hit"))+p.expertiseWeight*Math.min(expCap(p,f),n(s,"exp"))};
}
// Compress same-slot options by capped hit/expertise and cross-slot uniqueness before
// dynamic programming. For the same state only the best additive score can win.
export function optimize(items,p,f,now=Date.now()){
 const pool=items.filter(i=>eligibility(i,p,f,now));
 const H=Math.round((p.overcapHitWeight?spellGearCap(p,f):hitCap(p,f))*100),E=Math.round(expCap(p,f)*100);
 const allSlots=[...new Set(p.slots)],groupSlots=new Map();
 for(const i of pool)if(i.uniqueGroup){if(!groupSlots.has(i.uniqueGroup))groupSlots.set(i.uniqueGroup,new Set());groupSlots.get(i.uniqueGroup).add(i.slot);}
 const cross=i=>i.uniqueGroup&&groupSlots.get(i.uniqueGroup)?.size>1?i.uniqueGroup:null;
 const weaponTypes=[...new Set(pool.filter(i=>i.slot==="Two-Hand").map(i=>i.weapon))];
 const guideEnabled=guidePreferenceEnabled(pool,p,f,now),bonuses=p.setBonuses||[];
 const prefer=(a,b)=>!b||a.guide>b.guide||a.guide===b.guide&&(a.b>b.b+1e-8||Math.abs(a.b-b.b)<1e-8&&(a.filled>b.filled||a.filled===b.filled&&a.expert>b.expert));
 let overall=null;
 for(const weapon of weaponTypes.length?[...weaponTypes]:[null]){
  let states=new Map([["start",{h:0,e:0,b:0,groups:[],picks:[],filled:0,expert:0,guide:0,sets:bonuses.map(()=>0)}]]);
  for(const slot of allSlots){
   const count=p.slots.filter(s=>s===slot).length,list=pool.filter(i=>i.slot===slot&&(slot!=="Two-Hand"||!weapon||i.weapon===weapon));
   const opts=new Map();
   function add(group){
    const chosen=group.filter(Boolean),groups=chosen.map(cross).filter(Boolean).sort();
    if(new Set(groups).size!==groups.length)return;
    const h=Math.min(H,chosen.reduce((a,i)=>a+Math.round(n(i.stats,"hit")*100),0)),e=Math.min(E,chosen.reduce((a,i)=>a+Math.round(n(i.stats,"exp")*100),0));
    const b=chosen.reduce((a,i)=>a+base(p,i,weapon),0),filled=chosen.length,expert=chosen.reduce((a,i)=>a+guideTieRank(i,f),0);
    const sets=bonuses.map(set=>Math.min(set.pieces,chosen.filter(i=>i.setKey===set.key).length)),guide=chosen.reduce((a,i)=>a+guidePreference(i,p,guideEnabled,f),0);
    const key=[h,e,groups.join("|"),sets.join("|")].join(","),old=opts.get(key),op={h,e,b,filled,expert,groups,picks:group,sets,guide};
    if(prefer(op,old))opts.set(key,op);
   }
   if(slot!=="Two-Hand"||!weapon)add(Array(count).fill(null));
   for(let a=0;a<list.length;a++){
    add([list[a],...Array(count-1).fill(null)]);
    if(count===2)for(let b=a+1;b<list.length;b++)if(list[a].id!==list[b].id&&(!list[a].uniqueGroup||list[a].uniqueGroup!==list[b].uniqueGroup))add([list[a],list[b]]);
   }
   const next=new Map();
   for(const st of states.values())for(const op of opts.values()){
    if(op.groups.some(g=>st.groups.includes(g)))continue;
    const h=Math.min(H,st.h+op.h),e=Math.min(E,st.e+op.e),b=st.b+op.b,filled=st.filled+op.filled,expert=st.expert+op.expert;
    const groups=[...st.groups,...op.groups].sort(),sets=st.sets.map((v,j)=>Math.min(bonuses[j].pieces,v+op.sets[j])),guide=st.guide+op.guide,k=[h,e,groups.join("|"),sets.join("|")].join(","),old=next.get(k),candidate={h,e,b,filled,expert,groups,picks:st.picks.concat(op.picks),sets,guide};
    if(prefer(candidate,old))next.set(k,candidate);
   }
   states=next;
  }
  for(const st of states.values()){
   const value=st.b+hitValue(p,f,st.h/100)+p.expertiseWeight*st.e/100+bonuses.reduce((a,b,j)=>a+(st.sets[j]>=b.pieces?base(p,{stats:b.stats},weapon):0),0);
   if(!overall||prefer({...st,b:value},{...overall,b:overall.score}))overall={picks:st.picks,score:value,filled:st.filled,expert:st.expert,guide:st.guide};
  }
 }
 return overall||{picks:p.slots.map(()=>null),score:0};
}
