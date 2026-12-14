// The Wowhead Forever Undermine guide lists this inventory. Costs reflect
// the confirmed Forever listings for Pix Xizzix, not Season of Discovery.
// https://www.wowhead.com/forever/guide/currency/tarnished-undermine-real-overview
const pixCosts=new Map([
 [50,[272427,272428,272429,272430,272431,272432,272433,272434,272435,272436]],
 [75,[272406,272407,272408,272409,272411,272413,272414,272415]],
 [100,[272393,272394,272395,272396,272397,272398,272399,272401,272402,272403,272404,272405,272410]],
 [125,[272437,272438,272439,272440]],
].flatMap(([price,ids])=>ids.map(id=>[id,price])));
const darkmoon=new Map([
 [11308,"https://foreverdb.net/item/11308-sylvan-shortbow"],
 [19302,"https://foreverdb.net/item/19302-darkmoon-ring"],
 [19303,"https://foreverdb.net/item/19303-darkmoon-necklace"],
]);

export function reviewedVendorSource(item,db){
 const price=pixCosts.get(item.id),eventEvidence=darkmoon.get(item.id);
 if(!price&&!eventEvidence)return null;
 const id=price?227853:14846,name=price?"Pix Xizzix":"Lhara";
 const row=db.item?.[item.id],level=price?60:item.id===11308?44:50;
 if(!row||row[0]!==item.name||row[1]!==item.quality||row[2]!==level||item.requiredLevel!==level||
    row[3]!==item.itemLevel||db.nyi?.["i"+item.id]||db.npc?.[id]?.[0]!==name||
    !db.vend?.[item.id]?.includes(id)||item.rank||item.rep||row[9]>0||row[10]>0||
    row[12]>0||row[13]>0||row[11]!=null&&![0,-1,4294967295].includes(row[11]))return null;
 const evidence=eventEvidence||"https://www.wowhead.com/forever/item="+item.id;
 const label=price?"Pix Xizzix – Booty Bay · "+price+" Tarnished Undermine Reals":"Lhara – Darkmoon Faire (when active)";
 return {
  lead:{kind:"vendor",id,name,areas:[price?"Booty Bay":"Darkmoon Faire"],url:evidence,corroborated:true},
  route:{type:"Vendor",label,verified:true,evidence,confidence:"forever-vendor-listing",vendorId:id,
   rank:0,rep:0,faction:item.faction||"Both",raidDependencies:[],tier05Boss:false,tier05QuestReward:false,boeWorldEpic:false}
 };
}
