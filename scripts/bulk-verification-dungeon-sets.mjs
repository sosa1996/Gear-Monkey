// Current Dungeon Set 2 quest rewards and class variants from the Forever
// quest chain and AllTheThings' Forever release. The 58+ chain trades in
// the corresponding Dungeon Set 1 pieces at each stage.
// https://www.wowhead.com/forever/guide/tier-05-dungeon-set-2-quest-locations-rewards
const stages=[
 ["An Earnest Proposition",["Wrist"]],
 ["Just Compensation",["Waist","Hands"]],
 ["Anthion's Parting Words",["Feet","Legs","Shoulder"]],
 ["Saving the Best for Last",["Head","Chest"]],
];
const rewards={
 Druid:[
  [84147,84155,[226796,226788,226782,226775]],
  [84163,84171,[226793,226789,226777,226772,226802,226797,226784,226780]],
  [84179,84187,[226794,226791,226790,226774,226779,226778,226803,226799,226798,226781,226787,226785]],
  [84195,84203,[226792,226795,226773,226776,226801,226804,226786,226783]],
 ],
 Hunter:[
  [84148,84156,[226885]],
  [84164,84172,[226883,226888]],
  [84180,84188,[226881,226882,226884]],
  [84196,84204,[226887,226886]],
 ],
 Mage:[
  [84149,84157,[226929]],
  [84165,84173,[226934,226930]],
  [84181,84189,[226931,226933,226936]],
  [84197,84205,[226935,226932]],
 ],
 Paladin:[
  [84150,97411,[226985,226977,226970]],
  [84166,97412,[226982,226978,226975,226971,226990,226986]],
  [84182,97413,[226983,226980,226979,226974,226972,226969,226991,226988,226987]],
  [84198,97414,[226981,226984,226976,226973,226989,226992]],
 ],
 Priest:[
  [84151,84158,[226953,226949]],
  [84167,84174,[226950,226948,226958,226954]],
  [84183,84190,[226952,226946,226951,226959,226956,226955]],
  [84199,84206,[226947,226945,226957,226960]],
 ],
 Rogue:[
  [84152,84159,[226830]],
  [84168,84175,[226828,226832]],
  [84184,84191,[226831,226827,226826]],
  [84200,84207,[226829,226825]],
 ],
 Shaman:[
  [97447,84160,[227001,227009,227017]],
  [97448,84176,[227014,227010,227006,227008,227022,227018]],
  [97449,84192,[227015,227012,227011,227007,227005,227003,227023,227020,227019]],
  [97450,84208,[227013,227016,227002,227004,227021,227024]],
 ],
 Warlock:[
  [84153,84161,[226907]],
  [84169,84177,[226918,226905,226911]],
  [84185,84193,[226908,226910,226912]],
  [84201,84209,[226909,226906]],
 ],
 Warrior:[
  [84154,84162,[226865,226863]],
  [84170,84178,[226870,226866,226861,226864]],
  [84186,84194,[226871,226868,226867,226857,226859,226858]],
  [84202,84210,[226869,226872,226860,226862]],
 ],
};
const questByItem=new Map();
for(const [className,classRewards] of Object.entries(rewards)){
 classRewards.forEach(([alliance,horde,items],stage)=>{
  for(const item of items)questByItem.set(item,{className,alliance,horde,stage});
 });
}

export function dungeonSetQuestSources(item,db){
 const offer=questByItem.get(item.id),row=db.item?.[item.id];
 if(!offer||!row||row[0]!==item.name||row[1]!==item.quality||
    row[3]!==item.itemLevel||row[9]>0||row[10]>0||row[12]>0||row[13]>0||
    row[11]!=null&&![0,-1,4294967295].includes(row[11])||db.nyi?.["i"+item.id]||!item.tier05||item.raidHints||item.rank||
    item.tier05Required||item.classes?.length!==1||item.classes[0]!==offer.className)return [];
 const [name,slots]=stages[offer.stage];
 if(!slots.includes(item.slot))return [];
 const offers=[];
 for(const [faction,id,flag] of [["Alliance",offer.alliance,"A"],["Horde",offer.horde,"H"]]){
  const quest=db.quest?.[id],flags=String(db.qflag?.[id]||"");
  if(quest?.[0]!==name||quest[2]!==58||!flags.includes(flag)||/[une]/.test(flags)||
     db.qgone?.[id]||db.qreplaced?.[id]||db.nyi?.["q"+id]||
     item.faction&&item.faction!=="Both"&&item.faction!==faction)continue;
  const evidence="https://www.wowhead.com/forever/quest="+id;
  const rep=offer.stage===3?3:0; // Hallowed Brazier requires Honored with Argent Dawn.
  const location=offer.stage===2?"Eastern Plaguelands":faction==="Alliance"?"Ironforge":"Orgrimmar";
  const requirement=rep?" · Honored with Argent Dawn":"";
  offers.push({
   lead:{kind:"quest",id,name,areas:[location],url:evidence,corroborated:true,minLevel:58},
   route:{type:"Quest",label:name+" – "+location+" · Tier 0.5"+requirement,verified:true,evidence,confidence:"forever-tier-05-quest",
    questVerified:true,questId:id,questMinLevel:58,prerequisiteMinLevel:58,classNames:[offer.className],
    faction,rank:0,rep,raidDependencies:[],tier05Boss:false,tier05QuestReward:true,boeWorldEpic:false}
  });
 }
 return offers;
}
