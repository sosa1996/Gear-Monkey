import test from "node:test";
import assert from "node:assert/strict";
import {verifyBulk} from "./bulk-verification-core.mjs";
import {makeSourceSnapshot,attachSourceEvidence} from "./source-evidence.mjs";
import {premierPvpSource} from "./bulk-verification-pvp.mjs";
import {reputationVendorIndex} from "./bulk-verification-reputation.mjs";
import {dungeonSetQuestSources} from "./bulk-verification-dungeon-sets.mjs";
import {reviewedVendorSource} from "./bulk-verification-reviewed-vendors.mjs";
import {questRouteReview} from "./quest-route-review.mjs";
const item=(id,name,more={})=>({id,name,slot:"Head",quality:3,itemLevel:55,requiredLevel:50,stats:{str:10},approved:true,...more});
function fixture(){
 return {
 raw:[{itemId:1,name:"Helm"},{itemId:2,name:"Quest Cap"},{itemId:3,name:"[TMP] test"}],
 catalog:[item(1,"Helm"),item(2,"Quest Cap",{approved:false,requiredLevel:null,itemLevel:20,levelScope:"quest-level-unverified"})],
 reviewed:[{id:1,routes:[{verified:true,evidence:"https://www.wowhead.com/forever/item=1"}]}],
 kb:{items:[{id:1,name:"Helm",slot:"Head",item_level:55,required_level:50,quality:3,strength:10},{id:2,name:"Quest Cap",slot:"Head",required_level:0,item_level:20,quality:3,strength:10},{id:4,name:"New Helm",slot:"Head",required_level:50},{id:5,name:"Old Helm",slot:"Head",required_level:50,estimated:1},{id:6,name:"Low Helm",slot:"Head",required_level:5},{id:7,name:"Estimated low helm",slot:"Head",required_level:5,estimated:1}],quests:[{id:10,min_level:45}],sources:[{item_id:2,kind:"quest",source_id:10}]},
 db:{meta:{schema:1},item:{1:["Helm",3,50,55,4,1,1],2:["Quest Cap",3,0,20,4,1,1],8:["Observed Helm",3,50,55,4,1,1]},quest:{10:["Quest",50,45]},rew:{2:[10]},qx:{10:[0,0,[9]]},drop:{8:[[99,500]]},seen:{c99:{8:[1,20]}}},
 reject:r=>r.itemId===3?"non-player-item":null
 };
}
test("statuses are conservative; unknown quest levels are preserved and external candidates never equip",()=>{
 const f=fixture(),copy=JSON.stringify(f.catalog),report=verifyBulk(f);
 assert.deepEqual(report.rows.map(x=>x.status),["reviewed-corroborated","partial","excluded","missing-candidate","unverified","excluded","unverified","missing-candidate"]);
 assert.equal(report.rows[1].scope,"quest-level-unverified");
 assert.equal(report.rows[1].approved,false);
 assert.equal(report.rows[1].leads[0].minLevel,45);
 assert.deepEqual(report.rows[1].leads[1].prerequisites,[9]);
 assert.equal(report.rows[7].approved,false);
 assert.equal(report.summary.coverageComplete,false);
 assert.equal(JSON.stringify(f.catalog),copy);
});
test("conflicts in current stats are flagged but Classic estimates do not override the catalog",()=>{
 const f=fixture();f.kb.items[0].strength=20;
 assert.equal(verifyBulk(f).rows[0].status,"conflict");
 f.kb.items[0].estimated=1;
 assert.notEqual(verifyBulk(f).rows[0].status,"conflict");
});
test("duplicate IDs and unknown feed schema fail safely",()=>{
 const f=fixture();f.raw.push(f.raw[0]);
 assert.throws(()=>verifyBulk(f),/Duplicate/);
 const g=fixture();g.db.meta.schema=99;
 assert.throws(()=>verifyBulk(g),/schema/);
});

test("ForeverDB master JSON uses nested drop pairs and verified vendor sightings; empty samples are not evidence",()=>{
 const f=fixture();
 f.db.drop[2]=[[99,500],[100,250]];
 f.db.seen.c99[2]=[0,20];f.db.seen.c100={2:[1,5]};
 f.db.npc={99:["Not observed"],100:["Observed boss"],101:["Vendor"]};
 f.db.vend={1:[101]};f.db.vendx={101:{1:{n:1}}};
 f.db.src={_names:{0:"questie"},quest:{10:1}};
 const rows=verifyBulk(f).rows;
 assert.equal(rows[0].sourceStatus,"observed");
 assert.equal(rows[1].sourceStatus,"observed");
 assert.equal(rows[1].leads.find(x=>x.id===99).observed,false);
 assert.equal(rows[1].leads.find(x=>x.id===100).observed,true);
 assert.equal(rows[1].leads.find(x=>x.source==="forever-db"&&x.kind==="quest").corroborated,true);
 assert.equal(rows[7].sourceStatus,"observed");
 assert.equal(rows[1].approved,false);
});

test("source evidence does not grant eligibility without validated ordinary dungeon route and current item signature",()=>{
 const f=fixture(),i=f.catalog[1];
 Object.assign(i,{levelScope:"in-scope",requiredLevel:50,itemLevel:55,faction:"Both",routes:[],classes:["Warrior"],tooltip:"Quest Cap\nRequires Level 50",acquisitionNote:"Acquisition source or its restrictions require verification."});
 Object.assign(f.kb.items[1],{required_level:50,item_level:55});f.db.item[2]=["Quest Cap",3,50,55,4,1,1];
 f.db.drop[2]=[[100,250]];f.db.seen.c100={2:[1,5]};f.db.npc={100:["Observed boss"]};f.db.ind={c100:[21]};f.db.dng={21:["Scholomance"]};
 const report=verifyBulk(f),snapshot=makeSourceSnapshot(f.catalog,report),row=snapshot.items[2];
 assert.equal(row.status,"observed");
 assert.equal(row.route.type,"Dungeon");
 assert.equal(attachSourceEvidence(f.catalog,snapshot)[1].approved,true);
 assert.equal(attachSourceEvidence([ {...i,tooltip:"Changed tooltip"} ],snapshot)[0].approved,false);
 f.db.dng[21]=["Molten Core"];
 const raid=makeSourceSnapshot(f.catalog,verifyBulk(f));
 assert.equal(raid.items[2].route,null);
 assert.equal(attachSourceEvidence(f.catalog,raid)[1].approved,false);
 assert.equal(attachSourceEvidence(f.catalog,raid)[1].sourceVerification.status,"observed");
});

test("recorded reward links are recovered even when absent in the merged reward index",()=>{
 const f=fixture();f.db.rew={};f.db.qinfo={10:{ch:[2]}};
 const row=verifyBulk(f).rows[1];
 assert.equal(row.sourceStatus,"observed");
 assert.equal(row.leads.find(x=>x.source==="forever-db"&&x.kind==="quest").observed,true);
});
test("quest routes retain faction, class, race and minimum level across prerequisites",()=>{
 const db={quest:{10:["A reward",50,45],9:["A prerequisite",55,50]},qx:{10:[77,1,[9]],9:[1,1]},qinfo:{10:{ch:[2]},9:{lv:55}},qflag:{10:"Ac",9:"Ac"},qg:{10:["c5"],9:["c5"]},qe:{10:["c5"],9:["c5"]},npc:{5:["Quest giver"]},ind:{},area:{}};
 const kb={quests:[{id:10,required_level:45,faction:"Alliance",classes:"Warrior",zone:"Azshara"},{id:9,required_level:50,faction:"Alliance",classes:"Warrior",zone:"Azshara"}]};
 const lead={id:10,kind:"quest",observed:true},result=questRouteReview(db,kb,lead);
 assert.equal(result.reason,null);assert.equal(result.route.faction,"Alliance");
 assert.deepEqual(result.route.raceNames,["Human"]);assert.deepEqual(result.route.classNames,["Warrior"]);
 assert.equal(result.route.prerequisiteMinLevel,50);
 db.ind={c5:[17]};db.area={17:["Hyjal Summit"]};
 assert.deepEqual(questRouteReview(db,kb,lead).route.raidDependencies,["Hyjal Summit"]);
 db.area[17]=["Molten Core"];assert.equal(questRouteReview(db,kb,lead).route,null);
 db.ind={};db.qx[9][13]=[356,1];assert.deepEqual(questRouteReview(db,kb,lead).route.requiredSkills,[{id:356,level:1}]);
});
test("complete quest evidence promotes an existing matching tooltip and preserves the level threshold",()=>{
 const f=fixture(),i=f.catalog[1];Object.assign(i,{faction:"Both",classes:["Warrior"],routes:[],tooltip:"Quest Cap",acquisitionNote:"Quest minimum level or prerequisite chain needs verification."});
 Object.assign(f.db,{qinfo:{10:{ch:[2]}},qx:{10:[0,0]},qg:{10:["c5"]},npc:{5:["Quest giver"]}});
 Object.assign(f.kb.quests[0],{zone:"Azshara",required_level:45,faction:"Both"});
 const report=verifyBulk(f),snap=makeSourceSnapshot(f.catalog,report,{db:f.db,kb:f.kb});
 assert.equal(snap.items[2].route.type,"Quest");
 assert.equal(attachSourceEvidence(f.catalog,snap)[1].approved,true);
 assert.equal(attachSourceEvidence(f.catalog,snap)[1].levelScope,"quest-level");
 f.db.quest[10][2]=20;f.kb.quests[0].required_level=20;
 assert.equal(makeSourceSnapshot(f.catalog,verifyBulk(f),{db:f.db,kb:f.kb}).items[2].route,null);
});

test("Forever masks include Skyborne and all-class flags are not class restrictions",()=>{
 const db={quest:{10:["Reward",50,45]},qx:{10:[4294967373,1535]},qinfo:{10:{ch:[2]}},qflag:{10:"Ac"},qg:{10:["c5"]},npc:{5:["Quest giver"]}};
 const kb={quests:[{id:10,required_level:45,faction:"Alliance",zone:"Azshara"}]};
 const r=questRouteReview(db,kb,{id:10,kind:"quest",observed:true}).route;
 assert.equal(r.faction,"Alliance");assert.ok(r.raceNames.includes("High Order Skyborne"));assert.equal(r.classNames,undefined);
});
test("confirmed ordinary vendors and supported raid drops retain faction and raid gates",()=>{
 const f=fixture(),i=f.catalog[1];Object.assign(i,{levelScope:"in-scope",requiredLevel:50,itemLevel:55,faction:"Both",routes:[],classes:["Warrior"],tooltip:"Quest Cap",acquisitionNote:"Acquisition source or its restrictions require verification."});
 Object.assign(f.kb.items[1],{required_level:50,item_level:55});f.db.item[2]=["Quest Cap",3,50,55,4,1,1];
 f.db.vend={2:[100]};f.db.vendx={100:{2:{p:100,s:1}}};f.db.npc={100:["Merchant"]};f.db.nfac={100:"H"};f.db.spm={c100:{5:[100,100]}};f.db.umap={5:["Azshara"]};
 const snap=makeSourceSnapshot(f.catalog,verifyBulk(f));
 assert.equal(snap.items[2].route.type,"Vendor");assert.equal(snap.items[2].route.faction,"Horde");
 assert.equal(attachSourceEvidence(f.catalog,snap)[1].approved,true);
 f.db.vendx[100][2].r=["Requires Exalted"];assert.equal(makeSourceSnapshot(f.catalog,verifyBulk(f)).items[2].route,null);
 f.db.drop[2]=[[100,250]];f.db.seen.c100={2:[1,5]};f.db.ind={c100:[21]};f.db.dng={21:["Hyjal Summit"]};
 const raid=makeSourceSnapshot(f.catalog,verifyBulk(f)).items[2].route;
 assert.equal(raid.type,"Raid");assert.deepEqual(raid.raidDependencies,["Hyjal Summit"]);
});

test("observed world sources are not silently treated as dungeon or non-raid sources",()=>{
 const f=fixture(),i=f.catalog[1];Object.assign(i,{levelScope:"in-scope",requiredLevel:50,itemLevel:55,faction:"Both",routes:[],classes:["Warrior"],tooltip:"Quest Cap",acquisitionNote:"Acquisition source or its restrictions require verification."});
 Object.assign(f.kb.items[1],{required_level:50,item_level:55});f.db.item[2]=["Quest Cap",3,50,55,4,1,1];
 f.db.drop[2]=[[100,250]];f.db.seen.c100={2:[1,5]};f.db.npc={100:["Observed mob"]};
 assert.equal(makeSourceSnapshot(f.catalog,verifyBulk(f)).items[2].route,null);
 f.db.spm={c100:{5:[100,100]}};f.db.umap={5:["Azshara"]};
 assert.equal(makeSourceSnapshot(f.catalog,verifyBulk(f)).items[2].route.type,"Drop");
 f.db.umap[5]=["Molten Core"];assert.equal(makeSourceSnapshot(f.catalog,verifyBulk(f)).items[2].route,null);
});

test("crafting needs accessible inputs while an Auction House route needs a current verified product listing",()=>{
 const f=fixture(),i=f.catalog[1];
 Object.assign(i,{levelScope:"in-scope",requiredLevel:50,itemLevel:55,faction:"Both",classes:["Warrior"],routes:[],
  tooltip:"Quest Cap\nBinds when equipped",sourceTypes:["Crafted"],acquisitionNote:"Acquisition source or its restrictions require verification."});
 Object.assign(f.kb.items[1],{required_level:50,item_level:55});
 f.db.item[2]=["Quest Cap",3,50,55,4,1,1];
 f.kb.sources.push({item_id:2,kind:"crafted",source_id:100});
 f.db.item[101]=["Crafting material"];
 f.db.rmade={2:[100]};f.db.recipe={100:{s:197,l:200,m:2,re:{101:4},i:[102]}};
 f.db.sla={100:[[197,1,210,240,0]]};
 f.db.meta.build="2026-12-14";
 const listed=["2026-12-13",1,1,1];
 f.db.ahprice={market:{2:listed,101:listed,102:listed}};
 const make=()=>makeSourceSnapshot(f.catalog,verifyBulk(f),{db:f.db,kb:f.kb});
 const snapshot=make();
 assert.equal(snapshot.items[2].route.type,"Crafted");
 assert.equal(snapshot.items[2].status,"corroborated");
 assert.equal(attachSourceEvidence(f.catalog,snapshot)[1].approved,true);
 assert.match(snapshot.items[2].route.label,/Tailoring 200/);
 const stale=["2026-11-20",1,1,1];
 f.db.ahprice.market[102]=stale;
 assert.match(make().items[2].route.label,/Auction House/);
 f.db.ahprice.market[102]=listed;
 delete f.db.ahprice.market[101];
 assert.equal(make().items[2].route.confidence,"foreverdb-crafted-auction-listing");
 f.db.ahprice.market[2]=stale;
 assert.equal(make().items[2]?.route??null,null);
 f.db.ahprice.market[2]=listed;
 f.db.ahprice.market[101]=listed;
 f.db.slagone={100:1};
 assert.equal(make().items[2]?.route??null,null);
 f.db.slagone={};
 i.raidHints=true;
 assert.equal(make().items[2]?.route??null,null);
});

test("recorded instance map coordinates resolve an observed drop without treating ambiguous maps as outdoor loot",()=>{
 const f=fixture();
 f.catalog[1]={...f.catalog[1],itemLevel:55,requiredLevel:50,levelScope:"in-scope",routes:[],acquisitionNote:"Acquisition source or its restrictions require verification."};
 f.db.item[2]=["Quest Cap",3,50,55,4,1,1];
 f.kb.items[1]={...f.kb.items[1],required_level:50,item_level:55};
 f.db.rew={};f.kb.sources=[{item_id:1,kind:"quest",source_id:10}];
 f.db.npc={99:["Dungeon creature"]};
 f.db.drop={2:[[99,450]]};
 f.db.seen={c99:{2:[1,20]}};
 f.db.area={17804:["Blackrock Spire",229,0]};
 f.db.spwz={c99:[[229,101,-480,117]]};
 const verify=()=>makeSourceSnapshot(f.catalog,verifyBulk(f),{db:f.db,kb:f.kb}).items[2];
 assert.equal(verify().route?.type,"Dungeon");
 f.db.spwz.c99.push([0,100,300,23]);
 assert.equal(verify().route,null);
});

test("named ForeverDB acquisition leads remain available for research without granting equipment access",()=>{
 const f=fixture();
 f.catalog[1]={...f.catalog[1],routes:[],acquisitionNote:"Acquisition source or its restrictions require verification."};
 f.db.npc={99:["Named creature"]};
 f.db.drop={2:[[99,450]]};
 f.db.rew={};
 f.db.seen={};
 const snapshot=makeSourceSnapshot(f.catalog,verifyBulk(f),{db:f.db,kb:f.kb});
 assert.equal(snapshot.items[2].status,"lead");
 assert.equal(snapshot.items[2].route,null);
 const item=attachSourceEvidence(f.catalog,snapshot).find(i=>i.id===2);
 assert.equal(item.approved,false);
 assert.deepEqual(item.sourceLabels,["Named creature"]);
 f.db.nyi={i2:1};
 assert.equal(makeSourceSnapshot(f.catalog,verifyBulk(f),{db:f.db,kb:f.kb}).items[2].status,"unavailable");
});

test("a reward sourced solely to Forever can be corroborated even before the knowledge base has the quest",()=>{
 const f=fixture();
 f.db.src={_names:{0:"client",1:"att",2:"questie",3:"cmangos"},item:{2:1},quest:{10:6}};
 f.kb.sources=[{item_id:1,kind:"quest",source_id:10}];
 const source=()=>verifyBulk(f).rows.find(row=>row.id===2).leads.find(lead=>lead.kind==="quest");
 assert.equal(source().corroborated,true);
 f.db.src.item[2]=9;
 assert.equal(source().corroborated,false);
});

test("current market evidence verifies a required item without ignoring the rest of the quest",()=>{
 const db={quest:{10:["Specific Quest",55,50]},qx:{10:Array(11).fill(null)},qg:{10:["c1"]},npc:{1:["Quest Giver"]},
  qinfo:{10:{rw:[2]}},area:{5:["Westfall"]},item:{3:["Required Material"]},nyi:{}};
 db.qx[10][10]=5;
 db.qx[10][9]=[3];
 const lead={id:10,kind:"quest",observed:true};
 assert.match(questRouteReview(db,null,lead).reason,/item objective/);
 const route=questRouteReview(db,null,lead,{market:new Set([3])}).route;
 assert.equal(route.questMinLevel,50);
 assert.deepEqual(route.requiredItems.map(item=>[item.id,item.method]),[[3,"auction-listing"]]);
 db.nyi.i3=1;
 assert.match(questRouteReview(db,null,lead,{market:new Set([3])}).reason,/item objective/);
});

test("quest groups require every quest and failed alternatives do not leak their restrictions",()=>{
 const db={area:{5:["Westfall"]},quest:{10:["Final Quest",55,40],11:["Group Quest",55,43],12:["Blocked Option",55,55],13:["Second Option",55,49]},
  qx:{},qg:{},qinfo:{},npc:{1:["Quest Giver"]},qflag:{12:"H"}};
 for(const id of [10,11,12,13]){
  db.qx[id]=Array(11).fill(null);db.qx[id][10]=5;
  db.qg[id]=["c1"];db.qinfo[id]={rw:[]};
 }
 db.qx[10][2]=[12,13];db.qx[10][3]=[11];db.qx[12][9]=[99];
 const lead={id:10,kind:"quest",observed:true};
 const route=questRouteReview(db,null,lead).route;
 assert.equal(route.faction,"Both");
 assert.equal(route.prerequisiteMinLevel,49);
 assert.deepEqual(route.prerequisiteQuestIds,[11,13]);
 delete db.qx[11];
 assert.equal(questRouteReview(db,null,lead).route,null);
});

test("Premier PvP armor uses the exact faction, vendor, rank and upgrade materials",()=>{
 const rare=item(274246,"Premier Lamellar Headguard",{itemLevel:62,requiredLevel:55,faction:"Horde",tooltip:"Binds when picked up\nRequires Level 55"});
 const epic=item(274253,"Premier Warlord's Lamellar Helm",{quality:4,itemLevel:71,requiredLevel:60,faction:"Horde",tooltip:"Binds when picked up\nRequires Level 60"});
 const db={item:{
  274246:[rare.name,3,55,62,4,4,1,0,1],
  274253:[epic.name,4,60,71,4,4,1,0,1],
  275241:["Premier Emboldened Helmet Seal"],
 }};
 const purchase=premierPvpSource(rare,db).route;
 assert.deepEqual([purchase.type,purchase.faction,purchase.rank,purchase.vendorId],["PvP","Horde",0,12792]);
 assert.deepEqual(purchase.currencies,{honor:9000,marks:{id:20560,quantity:15}});
 const upgrade=premierPvpSource(epic,db).route;
 assert.deepEqual([upgrade.rank,upgrade.baseItemId,upgrade.upgradeItemId,upgrade.currencies.honor],[13,274246,275241,2650]);
 assert.equal(premierPvpSource({...rare,faction:"Alliance"},db),null);
 assert.equal(premierPvpSource({...rare,id:16474},db),null);
 delete db.item[275241];
 assert.equal(premierPvpSource(epic,db),null);
});
test("reputation vendors require an exact listing and carry the required standing",()=>{
 const gear=item(274417,"Barkskin Baubles",{faction:"Both",tooltip:"Requires Barkskin Tribe - Revered"});
 const db={kovrep:{2811:{6:[274417]}},rfac:{2811:"Barkskin Tribe"},rfaci:{2811:["b"]},
  repnpc:{2811:{q:[24]}},vend:{274417:[24]},npc:{24:["Dala Fairmaw"]},nfac:{24:"AH"},
  item:{274417:[gear.name,3,50,55,4,1,1,0,0,0,0,-1,2811,6]}};
 const verify=reputationVendorIndex(db),found=verify(gear).route;
 assert.deepEqual([found.type,found.rep,found.faction,found.vendorId],["Reputation",4,"Both",24]);
 assert.equal(verify({...gear,tooltip:"Requires Barkskin Tribe - Honored"}),null);
 db.vend[274417]=[25];
 assert.equal(reputationVendorIndex(db)(gear),null);
});

test("dungeon sets admit the exact reward with class and faction-specific quest gates",()=>{
 const gear=item(226887,"Beastmaster's Cap",{classes:["Hunter"],slot:"Head",itemLevel:60,requiredLevel:null,tier05:true,faction:"Both"});
 const db={item:{226887:[gear.name,3,0,60]},quest:{84196:["Saving the Best for Last",60,58],84204:["Saving the Best for Last",60,58]},qflag:{84196:"A",84204:"H"}};
 const found=dungeonSetQuestSources(gear,db).map(({route:r})=>[r.faction,r.questId,r.questMinLevel,r.rep]);
 assert.deepEqual(found,[["Alliance",84196,58,3],["Horde",84204,58,3]]);
 assert.equal(dungeonSetQuestSources({...gear,faction:"Horde"},db).length,1);
 assert.equal(dungeonSetQuestSources({...gear,classes:["Warrior"]},db).length,0);
 assert.equal(dungeonSetQuestSources({...gear,id:22013},db).length,0);
 db.qgone={84204:1};
 assert.equal(dungeonSetQuestSources({...gear,faction:"Horde"},db).length,0);
});
test("reviewed vendors preserve currency costs and seasonal availability in the source",()=>{
 const gear=item(272398,"Caretaker's Cord",{quality:4,itemLevel:60,requiredLevel:60,faction:"Both"});
 const libram=item(228175,"Libram of Holy Alacrity",{itemLevel:60,requiredLevel:55,faction:"Both"});
 const necklace=item(19303,"Darkmoon Necklace",{itemLevel:55,requiredLevel:50,faction:"Both"});
 const db={item:{272398:[gear.name,4,60,60],228175:[libram.name,3,55,60],19303:[necklace.name,3,50,55]},
  npc:{227853:["Pix Xizzix"],14846:["Lhara"]},vend:{272398:[227853],228175:[227853],19303:[14846]}};
 assert.match(reviewedVendorSource(gear,db).route.label,/100 Tarnished Undermine Reals/);
 assert.match(reviewedVendorSource(libram,db).route.label,/15 Tarnished Undermine Reals/);
 assert.match(reviewedVendorSource(necklace,db).route.label,/Darkmoon Faire \(when active\)/);
 db.vend[272398]=[14846];
 assert.equal(reviewedVendorSource(gear,db),null);
});

test("a corroborated armor total resolves only the matching item and value",()=>{
 const f=fixture();
 const id=272670,name="Premier Lunarhide Shoulders";
 f.catalog.push(item(id,name,{requiredLevel:55,itemLevel:60,slot:"Shoulder",stats:{armor:177}}));
 f.kb.items.push({id,name,slot:"Shoulder",required_level:55,item_level:60,quality:3,armor:127});
 assert.deepEqual(verifyBulk(f).rows.find(row=>row.id===id).conflicts,[]);
 f.catalog.at(-1).stats.armor=126;
 assert.equal(verifyBulk(f).rows.find(row=>row.id===id).status,"conflict");
});

test("an explicit ForeverDB exclusion reaches the audit without approving equipment",()=>{
 const f=fixture();
 f.db.nyi={i2:1};
 const unverified=f.catalog[1];
 const snapshot=makeSourceSnapshot(f.catalog,verifyBulk(f),{db:f.db});
 assert.equal(snapshot.items[2].status,"unavailable");
 const result=attachSourceEvidence(f.catalog,snapshot)[1];
 assert.equal(result.approved,false);
 assert.equal(result.sourceVerification.status,"unavailable");
 assert.match(result.acquisitionNote,/Marked unavailable/);
});

test("recorded loot is retained even when it is absent from the reverse drop table",()=>{
 const f=fixture();
 f.db.npc={99:["Known creature"]};
 f.db.seen={c99:{2:[1,3]},c100:{2:[0,3]}};
 const row=verifyBulk(f).rows.find(r=>r.id===2);
 assert.ok(row.leads.some(s=>s.kind==="drop"&&s.id===99&&s.observed&&s.chance===0));
 assert.ok(!row.leads.some(s=>s.kind==="drop"&&s.id===100));
});
test("a relic's subtype supplies its class when the comparison mask is unrestricted",()=>{
 const f=fixture();
 const i=f.catalog[1],k=f.kb.items[1],id=i.id;
 Object.assign(i,{slot:"Relic",classes:["Druid"]});
 Object.assign(k,{slot:"Idol",class_mask:32767});
 f.db.item[id]=[i.name,3,0,20,4,8,28,0,32767];
 assert.ok(!verifyBulk(f).rows.find(r=>r.id===id).conflicts.some(c=>c.field==="classMask"));
 f.db.item[id][5]=9;
 assert.ok(verifyBulk(f).rows.find(r=>r.id===id).conflicts.some(c=>c.field==="classMask"));
});

test("a reviewed quest objective remains valid when its exact source has an unknown drop rate",()=>{
 const qid=97378,id=277972,source=269057;
 const details=[];
 details[9]=[id];
 const db={quest:{[qid]:["Mirrorscale",50,45]},qx:{[qid]:details},qflag:{[qid]:"H"},
  qinfo:{[qid]:{}},qg:{[qid]:["c1"]},npc:{1:["Quest giver"],[source]:["Mirrorscale"]},
  item:{[id]:["Mirrorscale's Wing"]},drop:{[id]:[[source,0]]}};
 const locations=key=>key==="c1"?["Thunder Bluff"]:[];
 const lead={id:qid,kind:"quest",corroborated:true};
 const result=questRouteReview(db,new Map(),lead,{locations});
 assert.equal(result.route.faction,"Horde");
 assert.equal(result.route.questMinLevel,45);
 assert.equal(result.route.requiredItems[0].sourceId,source);
 db.drop[id][0][0]=1;
 assert.equal(questRouteReview(db,new Map(),lead,{locations}).route,null);
});

test("Sul'thraze uses both exact Forever boss drops and its item creation spell",()=>{
 const f=fixture(),id=9372;
 f.catalog.push(item(id,"Sul'thraze the Lasher",{approved:false,slot:"Two-Hand",quality:4,requiredLevel:50,itemLevel:55,
  levelScope:"in-scope",faction:"Both",routes:[],acquisitionNote:"Acquisition source or its restrictions require verification."}));
 f.db.item[id]=["Sul'thraze the Lasher",4,50,55,2,8,17];
 f.db.item[9379]=["Sang'thraze the Deflector"];
 f.db.item[11086]=["Jang'thraze the Protector"];
 f.db.smake={11654:id};
 f.db.drop={9379:[[8127,6667]],11086:[[7267,1500]]};
 const snapshot=()=>makeSourceSnapshot(f.catalog,verifyBulk(f),{db:f.db});
 assert.deepEqual(snapshot().items[id].route.requiredItemIds,[9379,11086]);
 assert.equal(snapshot().items[id].route.type,"Dungeon");
 delete f.db.drop[11086];
 assert.equal(snapshot().items[id],undefined);
});
