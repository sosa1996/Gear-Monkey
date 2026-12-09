import test from "node:test";
import assert from "node:assert/strict";
import {PROFILES,defaults,RAIDS,eligibility,hitCap,optimize,score,hitValue} from "./engine.mjs";
import {SEED,normalizeAll} from "./catalog.mjs";
const p=PROFILES["paladin-ret"],f=defaults(),future=Date.parse("2027-01-01");
const item=id=>SEED.find(i=>i.id===id);
test("offline seed is reviewed Forever data",()=>{assert.ok(SEED.length>0);assert.ok(SEED.every(i=>i.version==="Forever"&&i.approved===true&&i.routes.every(r=>r.verified&&r.evidence)));for(const id of [279260,279256,273909,273910,273911,280925,22385])assert.equal(item(id),undefined);assert.equal(eligibility({...item(12640),version:"Classic"},p,f),false);assert.equal(eligibility({...item(12640),approved:false},p,f),false)});
test("faction and class quest restrictions",()=>{assert.ok(eligibility(item(270275),p,f));assert.ok(!eligibility(item(19120),p,f));assert.ok(eligibility(item(19120),p,{...f,race:"Undead"}));const q=item(270275);assert.equal(eligibility({...q,routes:[{...q.routes[0],classNames:["Warrior"]}]},p,f),false)});
test("rank, reputation, tier and talent filters",()=>{assert.ok(!eligibility(item(272578),p,{...f,race:"Undead",rank:2}));assert.ok(eligibility(item(272578),p,{...f,race:"Undead",rank:3}));assert.ok(!eligibility(item(19325),p,f));assert.ok(eligibility(item(19325),p,{...f,rep:5}));assert.ok(!eligibility(item(226975),p,{...f,avoidT05:true}));assert.ok(!eligibility(item(22339),p,{...f,avoidT05:true}));assert.equal(hitCap(p,f),5);assert.equal(hitCap(p,{...f,race:"Dwarf"}),4)});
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
 assert.equal(optimize([a,b],p,{...f,expertAssist:true},future).picks.find(Boolean).id,a.id);
 assert.equal(optimize([a,b],p,{...f,expertAssist:false},future).picks.find(Boolean).id,b.id);
});
test("static Soulforge six-piece spell power is counted only at six pieces",()=>{
 const a=Array.from({length:6},()=>({stats:{},setKey:"soulforge"}));
 assert.equal(score(p,f,a.slice(0,5)).score,0);
 assert.ok(Math.abs(score(p,f,a).score-23*p.weights.sp)<1e-8);
});
