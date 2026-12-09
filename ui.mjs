// DOM event names are case-sensitive: onClick must register "click".
export function createNode(tag,props={},children=[],doc=document){
 const element=doc.createElement(tag);
 for(const [key,value] of Object.entries(props)){
  if(key==="text")element.textContent=value;
  else if(key==="class")element.className=value;
  else if(key.startsWith("on")&&typeof value==="function")element.addEventListener(key.slice(2).toLowerCase(),value);
  else if(value!==null&&value!==undefined)element.setAttribute(key,String(value));
 }
 for(const child of children)element.append(child);
 return element;
}
