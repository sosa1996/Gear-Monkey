import test from "node:test";
import assert from "node:assert/strict";
import {PROFILES,defaults,RAIDS,eligibility,hitCap,optimize,score,hitValue,canBrowse,guidePreferenceEnabled,guidePreference,rawStatsOnly,compareCandidates} from "./engine.mjs";
import {SEED,normalizeAll} from "./catalog.mjs";
const p=PROFILES["paladin-ret"],f=defaults(),future=Date.parse("2027-01-01");
const item=id=>SEED.find(i=>i.id===id);
test("offline seed is reviewed Forever data",()=>{assert.ok(SEED.length>0);assert.ok(SEED.every(i=>i.version==="Forever"&&i.approved===true&&i.routes.every(r=>r.verified&&r.evidence)));for(const id of [279260,279256,273909,273910,273911,280925,22385])assert.equal(item(id),undefined);assert.equal(eligibility({...item(12640),version:"Classic"},p,f),false);assert.equal(eligibility({...item(12640),approved:false},p,f),false)});
test("faction and class quest restrictions",()=>{assert.ok(eligibility(item(270275),p,f));assert.ok(!eligibility(item(19120),p,f));assert.ok(eligibility(item(19120),p,{...f,race:"Undead"}));const q=item(270275);assert.equal(eligibility({...q,routes:[{...q.routes[0],classNames:["Warrior"]}]},p,f),false)});
test("rank, reputation, tier and talent filters",()=>{assert.ok(!eligibility(item(272578),p,{...f,race:"Undead",rank:2}));assert.ok(eligibility(item(272578),p,{...f,race:"Undead",rank:3}));assert.ok(!eligibility(item(19325),p,f));assert.ok(eligibility(item(19325),p,{...f,rep:5}));assert.ok(!eligibility(item(226975),p,{...f,avoidT05:true}));assert.ok(eligibility(item(22339),p,{...f,avoidT05:true}));assert.ok(!eligibility(item(22339),p,{...f,avoidT05Bosses:true}));assert.equal(hitCap(p,f),5);assert.equal(hitCap(p,{...f,race:"Dwarf"}),4)});
test("raid-only quests and crafts cannot leak",()=>{const r=Object.keys(RAIDS)[0];for(const type of ["Raid","Quest","Crafted"]){const fake={...item(12640),routes:[{...item(12640).routes[0],type,questVerified:true,raidDependencies:[r]}]};assert.equal(eligibility(fake,p,f,future),false);assert.equal(eligibility(fake,p,{...f,raidsEnabled:true,raids:[]},future),false);assert.equal(eligibility(fake,p,{...f,raidsEnabled:true},Date.parse("2026-12-01")),false);assert.equal(eligibility(fake,p,{...f,raidsEnabled:true},future),true)}});
test("optimizer uses eligible gear, no repeated items",()=>{for(const race of Object.keys(p.races))for(const avoidT05 of [true,false]){const filter={...f,race,avoidT05};const result=optimize(SEED,p,filter);const picks=result.picks.filter(Boolean);assert.ok(picks.length>=12);assert.ok(picks.every(i=>eligibility(i,p,filter)));assert.equal(new Set(picks.map(i=>i.id)).size,picks.length);assert.ok(Number.isFinite(result.score));}});

test("full import discovers new IDs, not the original allowlist",()=>{
 const raw=(id,name,type,label,stats="+10 Strength",phase=1)=>({itemId:id,name,itemExpansion:"Forever",sourceTypes:[type],sourceLabels:[label],sourcePhases:[phase],tooltipHtml:'<b class="q3">'+name+'</b><br>Item Level 60<br><table width="100%"><tr><td>Head</td><th><span class="q1">Plate</span></th></tr></table><br>Requires Level 55<br>'+stats});
 const rows=normalizeAll([raw(999991,"New Dungeon Helm","Dungeon","Scholomance"),raw(999992,"Unknown Quest Helm","Quest","Quest Rewards"),raw(999993,"New Raid Helm","Raid","Hyjal Summit"),raw(999994,"Future Helm","Dungeon","Scholomance","+100 Strength",2)]);
 assert.equal(rows.length,4);const by=id=>rows.find(i=>i.id===id);
 assert.ok(eligibility(by(999991),p,f,future));assert.equal(by(999991).stats.str,10);
 assert.ok(!eligibility(by(999992),p,f,future));assert.ok(!eligibility(by(999993),p,f,future));
 assert.ok(eligibility(by(999993),p,{...f,raidsEnabled:true},future));assert.ok(!eligibility(by(999994),p,f,future));
});
test("hit has full value only until total melee cap, then residual until spell cap",()=>{
 assert.equal(hitCap(p,f),5);
 assert.ok(Math.abs(hitValue(p,f,5)-357)<1e-8);
 assert.ok(Math.abs(hitValue(p,f,6)-371.28)<1e-8);
 assert.ok(Math.abs(hitValue(p,f,5.5)-364.14)<1e-8);
 assert.equal(hitValue(p,f,14),hitValue(p,f,20));
 assert.ok(Math.abs(hitValue(p,{...f,talent:0},6)-428.4)<1e-8);
});
test("swap scores account for hit removed from previous slot",()=>{
 const a={stats:{hit:4}},b={stats:{hit:1}},c={stats:{hit:2}};
 const delta=score(p,f,[a,c]).score-score(p,f,[a,b]).score;
 assert.ok(Math.abs(delta-p.overcapHitWeight)<1e-8);
});
test("optimizer and scorer agree on full-set score",()=>{
 const result=optimize(SEED,p,f,future);
 assert.ok(Math.abs(result.score-score(p,f,result.picks).score)<1e-7);
});

test("recipe tooltips and obsolete Soulforge copies cannot become equipment",()=>{
 const raw=(id,name,types)=>({itemId:id,name,itemExpansion:"Forever",sourceTypes:types,sourceLabels:["Scholomance"],sourcePhases:[1],tooltipHtml:'<b class="q3">'+name+'</b><br>Item Level 60<br><table width="100%"><tr><td>Head</td><th><span class="q1">Plate</span></th></tr></table><br>Requires Level 55<br>+10 Strength'});
 assert.equal(normalizeAll([raw(999991,"Pattern: Helm",["Dungeon","Recipe"]),raw(22093,"Soulforge Spaulders",["Quest"]),raw(999992,"63 Green Frost Belt",["Dungeon"])]).length,0);
});
test("expert-assisted special slots prioritize guide evidence without fabricating AP",()=>{
 const template=SEED.find(i=>i.slot==="Two-Hand");
 const a={...template,id:999989,name:"Guide weapon",expertRank:5,stats:{dps:40}},b={...template,id:999990,name:"Higher passive AP",expertRank:0,stats:{dps:90}};
 assert.equal(optimize([a,b],p,f,future).picks.find(Boolean).id,a.id);
 assert.equal(optimize([a,b],p,{...f,weaponRawStats:true},future).picks.find(Boolean).id,b.id);
});
test("static Soulforge six-piece spell power is counted only at six pieces",()=>{
 const a=Array.from({length:6},()=>({stats:{},setKey:"soulforge"}));
 assert.equal(score(p,f,a.slice(0,5)).score,0);
 assert.ok(Math.abs(score(p,f,a).score-23*p.weights.sp)<1e-8);
});

test("T0.5 quest rewards and summon-boss loot filters work independently",()=>{
 const q=item(226975),beads=item(22150),boss=item(22339),normal=item(12936);
 for(const avoidT05 of [false,true])for(const avoidT05Bosses of [false,true]){
  const filter={...f,avoidT05,avoidT05Bosses};
  assert.equal(eligibility(q,p,filter),!avoidT05);
  assert.equal(eligibility(beads,p,filter),!avoidT05);
  assert.equal(eligibility(boss,p,filter),!avoidT05Bosses);
  assert.ok(eligibility(normal,p,filter));
  const result=optimize(SEED,p,filter,future);
  assert.ok(result.picks.filter(Boolean).every(i=>eligibility(i,p,filter,future)));
 }
});
test("T0.5 boss-only exclusion respects independent ordinary sources",()=>{
 const boss=item(22339),alternate={...boss,routes:[{...boss.routes[0],tier05Boss:true},{...boss.routes[0],label:"Ordinary dungeon boss",tier05Boss:false}]};
 assert.ok(eligibility(alternate,p,{...f,avoidT05Bosses:true}));
});
test("new catalog flags Falrin rewards and Theldren loot independently",()=>{
 const raw=(id,name,type,label,tail)=>({itemId:id,name,itemExpansion:"Forever",sourceTypes:[type],sourceLabels:[label],sourcePhases:[1],tooltipHtml:'<b class="q3">'+name+'</b><br>Item Level 60<br><table width="100%"><tr><td>Head</td><th><span class="q1">Plate</span></th></tr></table><br>Requires Level 55<br>+10 Strength<br>'+tail});
 const rows=normalizeAll([raw(999995,"Theldren Helm","Dungeon","Blackrock Depths","Dropped by: Theldren"),raw(999996,"Ordinary Helm","Dungeon","Blackrock Depths","Dropped by: Lord Roccor"),raw(999997,"Beads of Ogre Mojo","Quest","Quest Rewards","")]);
 const boss=rows[0],normal=rows[1],beads=rows[2];
 assert.ok(boss.tier05Required&&boss.routes.every(r=>r.tier05Boss));
 assert.ok(eligibility(boss,p,{...f,avoidT05:true}));
 assert.ok(!eligibility(boss,p,{...f,avoidT05Bosses:true}));
 assert.ok(eligibility(normal,p,{...f,avoidT05:true,avoidT05Bosses:true}));
 assert.ok(beads.tier05);
});
test("BoE world epic filter excludes only epic bind-on-equip world drops",()=>{
 const template=item(12640);
 const mk=(id,quality,bind,type,label)=>({...template,id,quality,tooltip:bind,routes:[{...template.routes[0],type,label}]});
 const world=mk(990001,4,"Binds when equipped","Drop","World drop"),rare=mk(990002,3,"Binds when equipped","Drop","World drop"),bop=mk(990003,4,"Binds when picked up","Drop","World drop"),crafted=mk(990004,4,"Binds when equipped","Crafted","Blacksmithing"),dungeon=mk(990005,4,"Binds when equipped","Dungeon","Scholomance");
 const filter={...f,avoidBoeWorldEpics:true};
 assert.ok(eligibility(world,p,f));assert.ok(!eligibility(world,p,filter));assert.ok(!canBrowse(world,p,filter));
 for(const i of [rare,bop,crafted,dungeon]){assert.ok(eligibility(i,p,filter));assert.ok(canBrowse(i,p,filter));}
 assert.ok(eligibility({...world,routes:[...world.routes,...dungeon.routes]},p,filter));
 const result=optimize([world,rare,bop,crafted,dungeon],p,filter);
 assert.ok(result.picks.filter(Boolean).every(i=>i.id!==world.id));
});
test("world epic metadata is derived from source and binding, not quality alone",()=>{
 const raw=(id,name,quality,bind,type,label)=>({itemId:id,name,itemExpansion:"Forever",sourceTypes:[type],sourceLabels:[label],sourcePhases:[1],tooltipHtml:'<b class="q'+quality+'">'+name+'</b><br>Item Level 60<br>'+bind+'<br><table width="100%"><tr><td>Head</td><th><span class="q1">Plate</span></th></tr></table><br>Requires Level 55<br>+10 Strength'});
 const rows=normalizeAll([raw(990010,"Epic world helm",4,"Binds when equipped","Drop","World drops"),raw(990011,"Blue world helm",3,"Binds when equipped","Drop","World drops"),raw(990012,"Epic dungeon helm",4,"Binds when equipped","Dungeon","Scholomance")]);
 assert.equal(rows[0].routes[0].boeWorldEpic,true);assert.equal(rows[1].routes[0].boeWorldEpic,false);assert.equal(rows[2].routes[0].boeWorldEpic,false);
});

test("raw-stat overrides default off and independently affect Auto-fill",()=>{
 assert.equal(f.weaponRawStats,false);assert.equal(f.trinketRawStats,false);
 const w=SEED.find(i=>i.slot==="Two-Hand"),tr=SEED.find(i=>i.slot==="Trinket"),rel=SEED.find(i=>i.slot==="Relic");
 const mk=(template,id,rank,stats)=>({...template,id,name:"Test "+id,uniqueGroup:String(id),expertRank:rank,stats});
 const wg=mk(w,991001,5,{dps:40}),wr=mk(w,991002,0,{dps:70});
 const tg1=mk(tr,991003,5,{ap:1}),tg2=mk(tr,991004,4,{ap:2}),tr1=mk(tr,991005,0,{ap:100}),tr2=mk(tr,991006,0,{ap:90});
 const rg=mk(rel,991007,5,{ap:1}),rr=mk(rel,991008,0,{ap:100});
 const pool=[wg,wr,tg1,tg2,tr1,tr2,rg,rr];
 for(const weaponRawStats of [false,true])for(const trinketRawStats of [false,true]){
  const settings={...f,weaponRawStats,trinketRawStats},result=optimize(pool,p,settings,future),picked=result.picks.filter(Boolean).map(i=>i.id);
  assert.ok(picked.includes(weaponRawStats?wr.id:wg.id));
  assert.ok(picked.includes(trinketRawStats?tr1.id:tg1.id));assert.ok(picked.includes(trinketRawStats?tr2.id:tg2.id));
  assert.ok(picked.includes(rg.id));assert.ok(!picked.includes(rr.id));
  assert.ok(Math.abs(result.score-score(p,settings,result.picks).score)<1e-7);
 }
});
test("raw-stat overrides remove expert preference and expert/speed tie-breaks in item browser",()=>{
 const w=SEED.find(i=>i.slot==="Two-Hand"),tr=SEED.find(i=>i.slot==="Trinket"),rel=SEED.find(i=>i.slot==="Relic");
 const pair=template=>[{i:{...template,id:991101,name:"Guide pick",expertRank:5,speed:4},value:10},{i:{...template,id:991102,name:"Raw pick",expertRank:0,speed:2},value:30}];
 for(const [template,key,other] of [[w,"weaponRawStats","trinketRawStats"],[tr,"trinketRawStats","weaponRawStats"]]){
  const [guide,raw]=pair(template),slot=template.slot;
  assert.ok(compareCandidates(guide,raw,p,f,true,slot)<0);
  assert.ok(compareCandidates(guide,raw,p,{...f,[other]:true},true,slot)<0);
  const settings={...f,[key]:true};
  assert.equal(rawStatsOnly(guide.i,settings),true);assert.equal(guidePreference(guide.i,p,true,settings),0);
  assert.ok(compareCandidates(guide,raw,p,settings,true,slot)>0);
  assert.ok(compareCandidates(guide,raw,p,settings,true,slot,"expert")>0);
  const tied={...raw,value:10,i:{...raw.i,name:"A raw pick"}};
  assert.ok(compareCandidates(guide,tied,p,settings,true,slot)>0);
 }
 assert.equal(guidePreference({...rel,expertRank:5},p,true,{...f,weaponRawStats:true,trinketRawStats:true}),5);
});
test("raw-stat optimizer does not use expert rank for equal-stat weapon ties",()=>{
 const w=SEED.find(i=>i.slot==="Two-Hand");
 const a={...w,id:991201,name:"First raw weapon",expertRank:0,stats:{dps:50}},b={...w,id:991202,name:"Expert weapon",expertRank:5,stats:{dps:50}};
 assert.equal(optimize([a,b],p,{...f,weaponRawStats:true},future).picks.find(Boolean).id,a.id);
 assert.equal(optimize([a,b],p,f,future).picks.find(Boolean).id,b.id);
 assert.equal(guidePreferenceEnabled([a,b],p,{...f,weaponRawStats:true,trinketRawStats:true},future),true);
});
