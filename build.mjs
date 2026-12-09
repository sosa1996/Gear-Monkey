import {mkdir,readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
const names=["index.html","app.mjs","engine.mjs","catalog.mjs","ui.mjs"];
const sources=Object.fromEntries(await Promise.all(names.map(async name=>[name,await readFile(name,"utf8")])));
const version=createHash("sha256").update(JSON.stringify(sources)).digest("hex").slice(0,12);
const rewrite=source=>source.replace(/(["'])\.\/(app|engine|catalog|ui)\.mjs\1/g,(_,quote,name)=>quote+"./"+name+"."+version+".mjs"+quote);
await mkdir("dist",{recursive:true});
for(const name of names){
 const content=rewrite(sources[name]);
 await writeFile("dist/"+name,content);
 if(name.endsWith(".mjs"))await writeFile("dist/"+name.replace(".mjs","."+version+".mjs"),content);
}
