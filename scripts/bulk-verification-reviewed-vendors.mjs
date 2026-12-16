import {pixXizzixRoutes} from "../guide-data.mjs";

const darkmoon=new Map([
 [11308,"https://foreverdb.net/item/11308-sylvan-shortbow"],
 [19302,"https://foreverdb.net/item/19302-darkmoon-ring"],
 [19303,"https://foreverdb.net/item/19303-darkmoon-necklace"],
]);

export function reviewedVendorSource(item,db){
 const pixRoute=pixXizzixRoutes.get(item.id),eventEvidence=darkmoon.get(item.id);
 if(!pixRoute&&!eventEvidence)return null;
 const id=pixRoute?.vendorId??14846,name=pixRoute?"Pix Xizzix":"Lhara";
 const row=db.item?.[item.id],level=pixRoute?(item.id===228175?55:60):item.id===11308?44:50;
 if(!row||row[0]!==item.name||row[1]!==item.quality||row[2]!==level||item.requiredLevel!==level||
    row[3]!==item.itemLevel||db.nyi?.["i"+item.id]||db.npc?.[id]?.[0]!==name||
    !db.vend?.[item.id]?.includes(id)||item.rank||item.rep||row[9]>0||row[10]>0||
    row[12]>0||row[13]>0||row[11]!=null&&![0,-1,4294967295].includes(row[11]))return null;
 const evidence=pixRoute?.evidence??eventEvidence;
 const label=pixRoute?.label??"Lhara – Darkmoon Faire (when active)";
 return {
  lead:{kind:"vendor",id,name,areas:[pixRoute?"Booty Bay":"Darkmoon Faire"],url:evidence,corroborated:true},
  route:{type:"Vendor",label,verified:true,evidence,confidence:"forever-vendor-listing",vendorId:id,
   rank:0,rep:0,faction:item.faction||"Both",raidDependencies:[],tier05Boss:false,tier05QuestReward:false,boeWorldEpic:false}
 };
}
