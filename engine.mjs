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
    setBonuses:[]
  }
};
export function defaults(profile=PROFILES["paladin-ret"]){
  return {profile:"paladin-ret",race:Object.keys(profile.races)[0],talent:3,extraHit:0,rank:8,rep:3,
    raidsEnabled:false,raids:Object.keys(RAIDS),avoidT05:false,types:[...TYPES],armor:[...profile.armor],
    front:false,quality:2,requiredStat:""};
}
export function hitCap(p,f){return Math.max(0,p.meleeHit-f.talent*p.talent.hitPerPoint-p.races[f.race].hit-f.extraHit)}
export function expCap(p,f){return f.front?p.expertiseFront:p.expertiseBehind}
export function eligibility(item,p,f,now=Date.now()){
  if(!item||item.version!=="Forever"||item.approved!==true||!Number.isSafeInteger(item.id)||!item.name||!item.stats||!p.slots.includes(item.slot))return false;
  if(!Array.isArray(item.classes)||!item.classes.includes(p.className))return false;
  if(item.faction!=="Both"&&item.faction!==p.races[f.race].faction)return false;
  if(item.armor&&!f.armor.includes(item.armor))return false;
  if(item.slot==="Two-Hand"&&!p.weapons.includes(item.weapon))return false;
  if(f.avoidT05&&(item.tier05||item.tier05Required))return false;
  if(item.quality<f.quality||f.requiredStat&&!(item.stats[f.requiredStat]>0))return false;
  if(!Array.isArray(item.routes)||!item.routes.length)return false;
  return item.routes.some(r=>{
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
export function canBrowse(item,p,f){return !!item&&item.version==="Forever"&&item.classes?.includes(p.className)&&p.slots.includes(item.slot)&&(!item.armor||f.armor.includes(item.armor))&&(item.slot!=="Two-Hand"||p.weapons.includes(item.weapon))&&item.quality>=f.quality&&(!f.avoidT05||!item.tier05&&!item.tier05Required)&&(!f.requiredStat||item.stats?.[f.requiredStat]>0)&&(!item.faction||item.faction==="Both"||item.faction===p.races[f.race].faction);}


export const base=(p,i,weapon=null)=>Object.entries(p.weights).reduce((sum,[k,w])=>sum+n(i.stats,k)*w,0)+(weapon?n(i.stats,"skill:"+weapon)*(p.weaponSkillWeight||0):0);
export function score(p,f,items){
 const equipped=items.filter(Boolean),weapon=equipped.find(i=>i.slot==="Two-Hand")?.weapon||null,s={};
 for(const i of equipped)for(const [k,v] of Object.entries(i.stats))s[k]=(s[k]||0)+v;
 return {stats:s,score:equipped.reduce((a,i)=>a+base(p,i,weapon),0)+hitValue(p,f,n(s,"hit"))+p.expertiseWeight*Math.min(expCap(p,f),n(s,"exp"))};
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
 let overall=null;
 for(const weapon of weaponTypes.length?[...weaponTypes]:[null]){
  let states=new Map([["0,0,",{h:0,e:0,b:0,groups:[],picks:[],filled:0,expert:0}]]);
  for(const slot of allSlots){
   const count=p.slots.filter(s=>s===slot).length,list=pool.filter(i=>i.slot===slot&&(slot!=="Two-Hand"||!weapon||i.weapon===weapon));
   const opts=new Map();
   function add(group){
    const chosen=group.filter(Boolean),groups=chosen.map(cross).filter(Boolean).sort();
    if(new Set(groups).size!==groups.length)return;
    const h=Math.min(H,chosen.reduce((a,i)=>a+Math.round(n(i.stats,"hit")*100),0)),e=Math.min(E,chosen.reduce((a,i)=>a+Math.round(n(i.stats,"exp")*100),0));
    const b=chosen.reduce((a,i)=>a+base(p,i,weapon),0),filled=chosen.length,expert=chosen.reduce((a,i)=>a+(i.expertRank||0),0);
    const key=[h,e,groups.join("|")].join(","),old=opts.get(key);
    if(!old||b>old.b+1e-8||Math.abs(b-old.b)<1e-8&&(filled>old.filled||filled===old.filled&&expert>old.expert))opts.set(key,{h,e,b,filled,expert,groups,picks:group});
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
    const groups=[...st.groups,...op.groups].sort(),k=[h,e,groups.join("|")].join(","),old=next.get(k);
    if(!old||b>old.b+1e-8||Math.abs(b-old.b)<1e-8&&(filled>old.filled||filled===old.filled&&expert>old.expert))next.set(k,{h,e,b,filled,expert,groups,picks:st.picks.concat(op.picks)});
   }
   states=next;
  }
  for(const st of states.values()){
   const value=st.b+hitValue(p,f,st.h/100)+p.expertiseWeight*st.e/100;
   if(!overall||value>overall.score+1e-8||Math.abs(value-overall.score)<1e-8&&(st.filled>overall.filled||st.filled===overall.filled&&st.expert>overall.expert))overall={picks:st.picks,score:value,filled:st.filled,expert:st.expert};
  }
 }
 return overall||{picks:p.slots.map(()=>null),score:0};
}
