import {writeFile,rename} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {readOwnedCache} from "../item cache/load.mjs";
import {playerRecordReason,realItemIcon,tierOneSetId} from "../catalog.mjs";

const SLOTS=[1,2,3,5,6,7,8,9,10,11,12,13,14,15,16,17,20,21,22,23,25,26,28];
const QUALITIES=[0,1,2,3,4,5],LIMIT=1000,WAIT=1500,DAY=86400000;
const ROOT=new URL("../item cache/",import.meta.url);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const urlFor=(slot,q)=>"https://www.wowhead.com/forever/items/slot:"+slot+(q===undefined?"":"/quality:"+q);
const validId=id=>Number.isSafeInteger(id)&&id>0;

// Parse top-level listview objects without evaluating page JavaScript.
export function listviewIds(html){
 const marker=/\b(?:var|let|const)\s+listviewitems\s*=\s*\[/.exec(html);
 if(!marker)throw Error("Wowhead item list unavailable or format changed");
 const ids=new Set();let depth=1,quote="",escaped=false,rowStart=-1,rows=0;
 for(let i=marker.index+marker[0].length;i<html.length;i++){
  const c=html[i];
  if(quote){if(escaped)escaped=false;else if(c==="\\")escaped=true;else if(c===quote)quote="";continue;}
  if(c==="'"||c==='"'||c.charCodeAt(0)===96){quote=c;continue;}
  if(c==="{"&&depth===1)rowStart=i;
  if(c==="{"||c==="[")depth++;
  if(c==="}"||c==="]"){
   depth--;
   if(c==="}"&&depth===1&&rowStart>=0){
    rows++;
    const id=Number(html.slice(rowStart,i+1).match(/^\{\s*(?:"id"|'id'|id)\s*:\s*(\d+)/)?.[1]);
    if(!validId(id))throw Error("Unrecognized Wowhead item row");
    ids.add(id);rowStart=-1;
   }
   if(depth===0){if(c!=="]")throw Error("Malformed Wowhead item list");return {ids:[...ids],rows,truncated:rows>=LIMIT||/1,000 displayed|1000 displayed/i.test(html)};}
  }
 }
 throw Error("Incomplete Wowhead item list");
}
let lastRequest=0;
async function get(url){
 const delay=Math.max(0,WAIT-(Date.now()-lastRequest));
 if(delay)await sleep(delay);
 lastRequest=Date.now();
 const response=await fetch(url,{headers:{"User-Agent":"GearMonkeyItemCache/1.0",Accept:"text/html,application/json"},signal:AbortSignal.timeout(25000)});
 // Never bypass access restrictions. Retain the existing cache if blocked.
 if(response.status===403||response.status===429)throw Error("Wowhead access limited: HTTP "+response.status);
 if(!response.ok)throw Error("HTTP "+response.status+" "+url);
 return response.text();
}
async function discover(){
 const ids=new Set(),incomplete=[];
 for(const slot of SLOTS){
  const page=listviewIds(await get(urlFor(slot)));
  for(const id of page.ids)ids.add(id);
  if(!page.truncated)continue;
  for(const q of QUALITIES){
   const part=listviewIds(await get(urlFor(slot,q)));
   for(const id of part.ids)ids.add(id);
   if(part.truncated)incomplete.push({slot,quality:q});
  }
 }
 return {ids:[...ids],incomplete};
}
export function tooltipRecord(id,tip,now=new Date().toISOString()){
 if(!validId(id)||typeof tip?.name!=="string"||typeof tip?.tooltip!=="string")throw Error("Invalid Forever tooltip "+id);
 const row={itemId:id,name:tip.name,itemExpansion:"Forever",itemUrl:"https://www.wowhead.com/forever/item="+id,iconName:realItemIcon(tip.icon)?tip.icon.toLowerCase():"inv_misc_questionmark",tooltipHtml:tip.tooltip,sourceKeys:[],sourceLabels:[],sourceTypes:[],sourcePhases:[],bossNames:[],lastUpdatedAt:now,origin:"wowhead-direct",dataEnv:16};
 const reason=playerRecordReason(row);
 if(reason)throw Error("Rejected tooltip "+id+": "+reason);
 return row;
}
async function writeState(state){
 const tmp=new URL("wowhead-direct.json.tmp",ROOT),out=new URL("wowhead-direct.json",ROOT);
 await writeFile(tmp,JSON.stringify(state,null,2)+"\n");await rename(tmp,out);
}
// The upstream snapshot predates raid launch and contains armor-only tier
// tooltips. Revisit known IDs and roster IDs even when discovery already saw them.
export function tierOneRefreshIds(raw){
 const ids=new Set();
 for(const row of raw){
  if(!tierOneSetId(row.tooltipHtml)||row.sourceTypes?.includes("Recipe"))continue;
  ids.add(row.itemId);
  for(const match of row.tooltipHtml.matchAll(/<!--si([\d:]+)-->/g))for(const id of match[1].split(":").map(Number))if(validId(id))ids.add(id);
  for(const match of row.tooltipHtml.matchAll(/Item #(\d+)/g))if(validId(Number(match[1])))ids.add(Number(match[1]));
 }
 return [...ids];
}
async function main(){
 const owned=await readOwnedCache(),state=owned.direct,max=Number(process.env.MAX_TOOLTIPS||100);
 if(!Number.isInteger(max)||max<1||max>200)throw Error("MAX_TOOLTIPS must be between 1 and 200");
 const now=new Date().toISOString(),day=now.slice(0,10);
 if(Date.parse(state.blockedUntil)>Date.now()){console.warn("Direct Wowhead discovery paused until "+state.blockedUntil+" after access restriction.");return;}
 const byId=new Map(state.records.map(r=>[r.itemId,r])),checked={...state.checked},pending=new Set((state.pendingIds||[]).filter(validId));
 try{
 const rawIds=new Set(owned.raw.map(x=>x.itemId)),reviewIds=new Set(owned.reviewed.map(x=>x.id));
 const tierIds=tierOneRefreshIds(owned.raw).sort((a,b)=>Number(b>=280000)-Number(a>=280000)||Date.parse(checked[a]||"1970-01-01")-Date.parse(checked[b]||"1970-01-01"));
 let attempted=0;
 for(const id of tierIds.filter(id=>!checked[id]||Date.now()-Date.parse(checked[id])>=DAY).slice(0,max)){
  attempted++;
  try{
   const tip=JSON.parse(await get("https://nether.wowhead.com/tooltip/item/"+id+"?dataEnv=16"));
   const row=tooltipRecord(id,tip,now),old=byId.get(id);
   if(old&&realItemIcon(old.iconName)&&!realItemIcon(row.iconName))row.iconName=old.iconName;
   // Do not replace a fully populated item with an armor-only placeholder.
   if(!/<!--stat\d+-->|<span class="q2">Equip:/i.test(row.tooltipHtml)){checked[id]=now;pending.add(id);continue;}
   byId.set(id,row);checked[id]=now;pending.delete(id);
  }catch(err){if(/access limited/i.test(err.message))throw err;pending.add(id);}
 }
 if(attempted)await writeState({...state,records:[...byId.values()].sort((a,b)=>a.itemId-b.itemId),checked,pendingIds:[...pending]});
 const result=await discover(),incomplete=result.incomplete,index={count:result.ids.length,checkedAt:now};
 for(const id of result.ids)if(!rawIds.has(id)&&!byId.has(id)&&!reviewIds.has(id))pending.add(id);
 for(const id of reviewIds)if(!checked[id]||Date.now()-Date.parse(checked[id])>=DAY)pending.add(id);
 // Retry icons that were absent in a successful tooltip response, at most daily.
 for(const row of state.records)if(!realItemIcon(row.iconName)&&(!checked[row.itemId]||Date.now()-Date.parse(checked[row.itemId])>=DAY))pending.add(row.itemId);
 // Prioritize already-reviewed items missing their artwork.
 const missingIcons=new Set(owned.reviewed.filter(r=>!realItemIcon(r.icon)&&!realItemIcon(byId.get(r.id)?.iconName)).map(r=>r.id));
 const errors=[];
 for(const id of [...pending].sort((a,b)=>Number(missingIcons.has(b))-Number(missingIcons.has(a))).slice(0,Math.max(0,max-attempted))){
  try{
   const tip=JSON.parse(await get("https://nether.wowhead.com/tooltip/item/"+id+"?dataEnv=16"));
   const row=tooltipRecord(id,tip,now),old=byId.get(id);
   if(old&&realItemIcon(old.iconName)&&!realItemIcon(row.iconName))row.iconName=old.iconName;
   if(tierIds.includes(id)&&!/<!--stat\d+-->|<span class="q2">Equip:/i.test(row.tooltipHtml)){checked[id]=now;pending.add(id);continue;}
   if(!old||old.name!==row.name||old.tooltipHtml!==row.tooltipHtml||old.iconName!==row.iconName)byId.set(id,row);
   checked[id]=now;pending.delete(id);
  }catch(err){
   if(/access limited/i.test(err.message))throw err;
   errors.push({id,error:String(err.message).slice(0,200)});
   pending.delete(id);pending.add(id);
  }
 }
 const complete=incomplete.length===0&&pending.size===0&&errors.length===0;
 const next={version:"Forever",lastCompleteScan:complete?now:state.lastCompleteScan||null,index,incomplete,records:[...byId.values()].sort((a,b)=>a.itemId-b.itemId),pendingIds:[...pending],checked,errors};
 const changed=JSON.stringify(next.records)!==JSON.stringify(state.records)||JSON.stringify(next.pendingIds)!==JSON.stringify(state.pendingIds||[])||JSON.stringify(next.incomplete)!==JSON.stringify(state.incomplete||[])||JSON.stringify(next.errors)!==JSON.stringify(state.errors||[])||JSON.stringify(checked)!==JSON.stringify(state.checked||{})||!state.index||state.index.checkedAt.slice(0,10)!==day;
 if(changed){
  await writeState(next);
 }
 console.log(JSON.stringify({discovered:index.count,direct:next.records.length,pending:pending.size,truncated:incomplete.length,errors:errors.length,complete,changed}));
 if(incomplete.length)console.warn("Some Wowhead lists are capped; completeness is not claimed.");
 }catch(err){
  if(!/access limited/i.test(err.message))throw err;
  const blockedUntil=new Date(Date.now()+DAY).toISOString();
  await writeState({...state,records:[...byId.values()].sort((a,b)=>a.itemId-b.itemId),checked,pendingIds:[...pending],lastAttemptAt:now,lastError:err.message,blockedUntil});
  console.warn(err.message+"; retained existing records; direct requests paused for 24 hours.");
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
