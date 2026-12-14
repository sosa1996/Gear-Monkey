import {readFile,mkdir,readdir,writeFile,rename} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {realItemIcon} from "../catalog.mjs";
const root=new URL("../item cache/",import.meta.url),dir=new URL("icons/",root);
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function validIconJpeg(bytes){
 return bytes.length>=4&&bytes.length<=100000&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217;
}
async function main(){
 await mkdir(dir,{recursive:true});
 const [reviewed,direct]=await Promise.all(["reviewed-discoveries.json","wowhead-direct.json"].map(async file=>JSON.parse(await readFile(new URL(file,root),"utf8"))));
 const names=[...new Set([...reviewed.map(i=>i.icon),...direct.records.map(i=>i.iconName)].filter(realItemIcon).map(i=>i.toLowerCase()))];
 const existing=new Set(await readdir(dir));let downloaded=0,attempts=0;
 for(const name of names){
  const file=name+".jpg";if(existing.has(file))continue;
  if(attempts>=100||downloaded>=60)break;
  if(attempts++)await pause(1500);
  try{
   const response=await fetch("https://wow.zamimg.com/images/wow/icons/medium/"+file,{signal:AbortSignal.timeout(15000),headers:{Accept:"image/jpeg","User-Agent":"GearMonkeyItemCache/1.0"}});
   if(response.status===403||response.status===429){console.warn("Icon CDN access limited; preserving local artwork");break;}
   if(!response.ok){console.warn(file+" HTTP "+response.status);continue;}
   const declared=Number(response.headers.get("content-length")||0);
   if(declared>100000||!/^image\/jpeg(?:;|$)/i.test(response.headers.get("content-type")||"")){await response.body?.cancel();continue;}
   const bytes=new Uint8Array(await response.arrayBuffer());
   if(!validIconJpeg(bytes)){console.warn("Invalid JPEG "+file);continue;}
   const tmp=new URL(file+".tmp",dir);await writeFile(tmp,bytes);await rename(tmp,new URL(file,dir));downloaded++;
  }catch(err){console.warn("Icon CDN unavailable; retained saved icons: "+err.message);break;}
 }
 console.log(JSON.stringify({knownIcons:names.length,downloaded,attempts}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
