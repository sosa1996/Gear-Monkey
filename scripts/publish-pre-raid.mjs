import {mkdir,readFile,writeFile} from "node:fs/promises";
import {defaults,eligibility,optimize,PROFILES} from "../engine.mjs";
import {buildLink} from "../sets.mjs";

const home="https://gear-monkey.github.io/";
const escapeHtml=value=>String(value).replace(/[&<>"']/g,character=>({
 "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
})[character]);

export async function publishPreRaid(output,catalog,now=Date.now()){
 const classes=new Map();
 for(const profile of Object.values(PROFILES)){
  const specs=classes.get(profile.className)??[];
  specs.push(profile);
  classes.set(profile.className,specs);
 }
 const classLinks=[], sections=[];
 for(const [className,specs] of [...classes].sort(([a],[b])=>a.localeCompare(b))){
  const anchor=className.toLowerCase();
  classLinks.push('<a href="#'+anchor+'">'+className+'</a>');
  const builds=specs.map(profile=>{
   const standard=defaults(profile);
   const settings={...standard,raidsEnabled:false,includeCraftedTierItems:false,avoidBoeWorldEpics:true,
    types:standard.types.filter(type=>type!=="PvP")};
   const {picks}=optimize(catalog,profile,settings,now);
   const name=profile.name+" "+className;
   const picksById=picks.map(item=>item?.id??null);
   const href=new URL(buildLink(home,{name:"Pre-raid "+name,settings,picks:picksById})).hash;
   const rows=picks.flatMap((item,index)=>{
    if(!item)return [];
    const sources=item.routes.filter(route=>eligibility({...item,routes:[route]},profile,settings,now));
    const source=[...new Set(sources.map(route=>route.label))].join(" / ");
    const slot=item.slot==="Two-Hand"?"Two-Hand":profile.slots[index];
    const count=profile.slots.filter(label=>label===slot).length;
    const position=count>1?slot+" "+(index-profile.slots.indexOf(slot)+1):slot;
    return ['<tr><th scope="row">'+escapeHtml(position)+'</th><td><a href="https://www.wowhead.com/forever/item='+
     (item.baseItemId||item.id)+'">'+escapeHtml(item.name)+'</a></td><td>'+escapeHtml(source)+'</td></tr>'];
   }).join("\n");
   return '<details><summary>'+escapeHtml(profile.name)+'</summary><div class="build"><p>Example race '+escapeHtml(settings.race)+
    ' · '+picks.filter(Boolean).length+' equipped items</p><p><a class="action" href="/'+escapeHtml(href)+'">Load '+escapeHtml(name)+
    ' in Gear Monkey</a></p><div class="gear-table" role="region" tabindex="0" aria-label="'+escapeHtml(name)+
    ' pre-raid gear"><table><thead><tr><th scope="col">Slot</th><th scope="col">Item</th><th scope="col">Where to get it</th></tr></thead><tbody>'+
    rows+'</tbody></table></div></div></details>';
  }).join("\n");
  sections.push('<section aria-labelledby="'+anchor+'"><h2 id="'+anchor+'">'+className+'</h2>\n'+builds+'\n</section>');
 }
 const template=await readFile(new URL("./pre-raid.html",import.meta.url),"utf8");
 const html=template.replace("<!-- CLASS NAV -->",()=>classLinks.join("\n")).replace("<!-- CLASS BUILDS -->",()=>sections.join("\n"));
 await mkdir(output+"/pre-raid",{recursive:true});
 await writeFile(output+"/pre-raid/index.html",html);
}
