const camel=name=>name.replace(/_([a-z0-9])/g,(_,letter)=>letter.toUpperCase());
export const aplProtos=["apl","common","shaman","warlock"];
export const comparisonProtos=["ui","api","db","spell","buffs","druid","hunter","mage","paladin","priest","rogue","warrior",...aplProtos];

// WoWSims' APL messages are ordinary proto3 fields, nested enums and oneofs.
// Keep this browser descriptor focused on the messages reachable from APLRotation.
export function wowSimsAplSchema(sources){
 const {messages,enums}=readSchema(sources,["APLRotation","Profession","Race"]);
 if(!messages.APLAction?.some(([field])=>field==="castSpell")||!messages.APLValue?.some(([field])=>field==="cmp")){
  throw new Error("WoWSims APL descriptors could not be read.");
 }
 return {messages:Object.fromEntries(Object.entries(messages).map(([type,fields])=>[type,fields.map(field=>field.slice(0,4))])),enums};
}

export function wowSimsComparisonSchema(sources){
 const {messages,enums}=readSchema(sources,["IndividualSimSettings"]);
 if(!messages.IndividualSimSettings?.some(([field])=>field==="player")||!messages.Player?.some(([field])=>field==="rotation")){
  throw new Error("WoWSims comparison descriptors could not be read.");
 }
 return {messages,enums};
}

function readSchema(sources,roots){
 const types=new Map(),messages={},enums={};
 for(const source of sources){
  const stack=[];
  const clean=source.replace(/"(?:\\.|[^"\\])*"|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g," ");
  for(const [,raw,separator] of clean.matchAll(/([^{};]*)([{};])/g)){
   const text=raw.trim(),parent=stack.at(-1);
   if(separator==="{"){
    const definition=text.match(/^(message|enum|oneof)\s+(\w+)$/);
    if(!definition){stack.push({kind:"skip"});continue;}
    const [,kind,name]=definition;
    if(kind==="oneof"){stack.push({kind,group:name,owner:parent});continue;}
    const path=parent?.path?parent.path+"."+name:name;
    const value={kind,path,fields:[]};
    types.set(path,value);stack.push(value);
   }else if(separator==="}")stack.pop();
   else if(parent?.kind==="enum"){
    const value=text.match(/^(\w+)\s*=\s*(-?\d+)/);
    if(value)parent.fields.push([value[1],Number(value[2])]);
   }else if(parent?.kind==="message"||parent?.kind==="oneof"){
    const field=text.match(/^(?:(repeated|optional)\s+)?([\w.]+)\s+(\w+)\s*=\s*(\d+)/);
    if(!field)continue;
    const [,modifier,type,name,number]=field;
    (parent.owner??parent).fields.push([camel(name),type,modifier==="repeated",parent.group??null,Number(number)]);
   }
  }
 }
 function resolve(type,owner){
  if(type.startsWith(".proto."))return type.slice(7);
  let path=owner;
  while(path){
   if(types.has(path+"."+type))return path+"."+type;
   path=path.includes(".")?path.slice(0,path.lastIndexOf(".")):"";
  }
  return type;
 }
 function include(path){
  const type=types.get(path);
  if(!type||Object.hasOwn(messages,path)||Object.hasOwn(enums,path))return;
  if(type.kind==="enum"){enums[path]=type.fields;return;}
  const fields=type.fields.map(([name,type,repeated,group,number])=>[name,resolve(type,path),repeated,group,number]);
  messages[path]=fields;
  for(const [,type] of fields)include(type);
 }
 roots.forEach(include);
 return {messages,enums};
}
