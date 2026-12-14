import test from "node:test";
import assert from "node:assert/strict";
import {verifyBulk} from "./bulk-verification-core.mjs";
import {makeSourceSnapshot,attachSourceEvidence} from "./source-evidence.mjs";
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
