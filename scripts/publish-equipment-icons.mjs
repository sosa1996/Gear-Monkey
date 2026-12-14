import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {gunzipSync} from "node:zlib";
import {realItemIcon} from "../catalog.mjs";
import {validIconJpeg} from "./cache-item-icons.mjs";

export function equipmentRequests(items){
 const names=new Set(),byTexture=new Map();
 for(const item of items){
  const icon=item.iconName||item.icon;
  if(realItemIcon(icon))names.add(icon.toLowerCase());
  // Some Wowhead records carry the actual FileDataID as the icon name.
  const fd=Number(item.iconFileDataId||(/^\d+$/.test(String(icon||""))?icon:0)),id=item.itemId||item.baseItemId||item.id;
  if(Number.isSafeInteger(fd)&&fd>0&&Number.isSafeInteger(id)&&id>0){
   if(!byTexture.has(fd))byTexture.set(fd,new Set());
   byTexture.get(fd).add(id);
  }
 }
 return {names,byTexture};
}
// A small index repairs older browser catalogs without duplicating image files.
export function reviewedIconIndex(items,cached){
 const index={};
 for(const item of items){
  const id=item.baseItemId||item.id;
  if(!Number.isSafeInteger(id)||id<=0||!realItemIcon(item.icon))continue;
  const file=item.icon.toLowerCase()+".jpg";
  if(cached.has(file))index[id]=file;
 }
 return index;
}
// The full library stays in Git; only art referenced by current items is published.
export async function publishEquipmentIcons(dir,dest,items,existing=new Set()){
 let manifest;
 try{manifest=JSON.parse(await readFile(join(dir,"equipment-manifest.json"),"utf8"));}
 catch(err){if(err.code==="ENOENT")return [];throw err;}
 if(manifest.format!==1||manifest.product!=="wowf"||!Array.isArray(manifest.shards)||manifest.shards.length<1)throw Error("Invalid equipment icon manifest");
 const {names,byTexture}=equipmentRequests(items),chosen=new Map(),conflicts=new Set(),seen=new Set();
 let count=0;
 function offer(file,data){
  if(existing.has(file)||conflicts.has(file))return;
  if(chosen.has(file)&&chosen.get(file)!==data){chosen.delete(file);conflicts.add(file);return;}
  chosen.set(file,data);
 }
 for(const part of manifest.shards){
  if(!/^equipment-icons-\d{3}\.json\.gz$/.test(part.file))throw Error("Invalid equipment icon shard name");
  const bytes=await readFile(join(dir,part.file));
  if(createHash("sha256").update(bytes).digest("hex")!==part.sha256)throw Error("Equipment icon checksum mismatch: "+part.file);
  const rows=JSON.parse(gunzipSync(bytes,{maxOutputLength:40000000}));
  if(!Array.isArray(rows)||rows.length!==part.count)throw Error("Equipment icon shard count mismatch");
  for(const [fd,name,explicitItem,data] of rows){
   if(!Number.isSafeInteger(fd)||fd<=0||seen.has(fd))throw Error("Invalid or duplicate texture ID "+fd);
   seen.add(fd);count++;
   if(typeof data!=="string")throw Error("Invalid texture payload "+fd);
   if(realItemIcon(name)&&names.has(name.toLowerCase()))offer(name.toLowerCase()+".jpg",data);
   if(names.has(String(fd)))offer(fd+".jpg",data);
   const ids=byTexture.get(fd)||new Set();
   // Explicit mappings are accepted only when the current catalog confirms that same texture.
   for(const id of ids)offer("item-"+id+".jpg",data);
  }
 }
 if(count!==manifest.count)throw Error("Equipment icon library count mismatch");
 for(const [file,data] of chosen){
  const bytes=Buffer.from(data,"base64");
  if(!validIconJpeg(bytes))throw Error("Invalid equipment JPEG "+file);
  await writeFile(join(dest,file),bytes);
 }
 console.log("Equipment icon library: "+count+" stored, "+chosen.size+" published, "+conflicts.size+" ambiguous aliases skipped");
 return [...chosen.keys()];
}
