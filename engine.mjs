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
    overcapHitWeight:0,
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
export const base=(p,i)=>Object.entries(p.weights).reduce((sum,[k,w])=>sum+n(i.stats,k)*w,0);
export function score(p,f,items){
  const s={};for(const i of items.filter(Boolean))for(const [k,v] of Object.entries(i.stats))s[k]=(s[k]||0)+v;
  return {stats:s,score:items.filter(Boolean).reduce((a,i)=>a+base(p,i),0)+p.hitWeight*Math.min(hitCap(p,f),n(s,"hit"))+p.expertiseWeight*Math.min(expCap(p,f),n(s,"exp"))};
}
export function optimize(items,p,f,now=Date.now()){
  const pool=items.filter(i=>eligibility(i,p,f,now));
  const H=Math.round(hitCap(p,f)*100),E=Math.round(expCap(p,f)*100);
  let states=new Map([["0,0,",{h:0,e:0,b:0,groups:[],picks:[],filled:0}]]);
  for(const slot of [...new Set(p.slots)]){
    const list=pool.filter(i=>i.slot===slot), count=p.slots.filter(s=>s===slot).length;
    const options=[Array(count).fill(null)];
    for(let a=0;a<list.length;a++){
      options.push([list[a],...Array(count-1).fill(null)]);
      if(count===2)for(let b=a+1;b<list.length;b++)if(list[a].id!==list[b].id&&(!list[a].uniqueGroup||list[a].uniqueGroup!==list[b].uniqueGroup))options.push([list[a],list[b]]);
    }
    const next=new Map();
    for(const st of states.values())for(const group of options){
      const chosen=group.filter(Boolean),groups=chosen.map(i=>i.uniqueGroup).filter(Boolean);
      if(groups.some(g=>st.groups.includes(g))||new Set(groups).size!==groups.length)continue;
      const h=Math.min(H,st.h+chosen.reduce((a,i)=>a+Math.round(n(i.stats,"hit")*100),0));
      const e=Math.min(E,st.e+chosen.reduce((a,i)=>a+Math.round(n(i.stats,"exp")*100),0));
      const b=st.b+chosen.reduce((a,i)=>a+base(p,i),0);
      const filled=st.filled+chosen.length;
      const allGroups=[...st.groups,...groups].sort();
      const k=[h,e,allGroups.join("|")].join(",");
      const old=next.get(k);
      if(!old||b>old.b+1e-8||(Math.abs(b-old.b)<1e-8&&filled>old.filled))next.set(k,{h,e,b,filled,groups:allGroups,picks:st.picks.concat(group)});
    }
    states=next;
  }
  const value=x=>x.b+p.hitWeight*x.h/100+p.expertiseWeight*x.e/100;
  let best=null;for(const x of states.values())if(!best||value(x)>value(best)+1e-8||(Math.abs(value(x)-value(best))<1e-8&&x.filled>best.filled))best=x;
  return {picks:best.picks,score:value(best)};
}
