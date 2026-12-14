// ForeverDB includes Kovarel's verified reputation inventory in its public
// release. Use the exact item, standing, and quartermaster association.
const side={a:"Alliance",h:"Horde",b:"Both"};
const standingNames={3:"Neutral",4:"Friendly",5:"Honored",6:"Revered",7:"Exalted"};
const battleground=new Set([509,510,729,730,889,890,2798,2799]);
const norm=value=>String(value??"").trim().normalize("NFKC").replace(/[’‘]/g,"'").toLowerCase();
const factionFor=(id,db)=>side[String(db.nfac?.[id]??"").toLowerCase()];
export function reputationVendorIndex(db){
 const byItem=new Map();
 for(const [id,standings] of Object.entries(db.kovrep||{})){
  const factionId=Number(id),factionName=db.rfac?.[id],faction=side[db.rfaci?.[id]?.[0]];
  if(!faction||!factionName)continue;
  const quartermasters=new Set(db.repnpc?.[id]?.q||[]);
  for(const [standing,items] of Object.entries(standings)){
   const rank=Number(standing);
   if(!standingNames[rank])continue;
   for(const item of items){
    for(const vendor of db.vend?.[item]||[]){
     if(!quartermasters.has(vendor)||!db.npc?.[vendor]?.[0]||db.nevent?.[vendor])continue;
     const vendorFaction=factionFor(vendor,db);
     if(vendorFaction&&faction!=="Both"&&vendorFaction!==faction)continue;
     const entries=byItem.get(item)||[];
     entries.push({factionId,factionName,faction:vendorFaction||faction,rank,vendor});
     byItem.set(item,entries);
    }
   }
  }
 }
 return item=>{
  const row=db.item?.[item.id],text=item.tooltip||"";
  if(!row||norm(row[0])!==norm(item.name)||item.rank||db.nyi?.["i"+item.id]||
    row[9]>0||row[10]>0||row[11]!=null&&![0,-1,4294967295].includes(row[11]))return null;
  const lines=text.split("\n").map(line=>line.trim()).filter(line=>/^Requires\b/i.test(line)&&!/^Requires Level \d+$/i.test(line));
  for(const offer of byItem.get(item.id)||[]){
   const {factionId,factionName,faction,rank,vendor}=offer;
   const rep=rank-2,standing=standingNames[rank];
   if(row[12]>0&&row[12]!==factionId||row[13]>0&&row[13]!==rank||item.rep>rep||
     item.faction&&item.faction!=="Both"&&faction!=="Both"&&item.faction!==faction||
     lines.some(line=>norm(line)!==norm("Requires "+factionName+" - "+standing)))continue;
   const vendorName=db.npc[vendor][0];
   const pvp=battleground.has(factionId);
   const evidence="https://foreverdb.net/item/"+item.id;
   const route={type:pvp?"PvP":"Reputation",label:vendorName+" – "+standing+" with "+factionName,
    verified:true,rank:0,rep,faction:item.faction&&item.faction!=="Both"?item.faction:faction,raidDependencies:[],
    evidence,confidence:"foreverdb-reputation-vendor",vendorId:vendor,reputationFactionId:factionId,
    tier05Boss:false,tier05QuestReward:false,boeWorldEpic:false};
   return {route,lead:{kind:pvp?"pvp":"reputation",id:vendor,name:vendorName,url:evidence,corroborated:true}};
  }
  return null;
 };
}
