// Shared by the browser, the Vercel function and its CDN response.
export const catalogLifetime=4*60*60*1000;
// Cache only public item data; no character builds or settings are written here.
const cacheName="gm-catalog-v19";
export function catalogCache(storage){
 const open=async()=>{try{return await (storage??globalThis.caches)?.open(cacheName);}catch{return null;}};
 const key=pid=>"/__gm_catalog_v19?profile="+encodeURIComponent(pid);
 return {
  async read(pid){try{const cache=await open(),response=await cache?.match(key(pid));return response?await response.json():null;}catch{return null;}},
  async write(pid,data){try{const cache=await open();if(cache)await cache.put(key(pid),new Response(JSON.stringify(data),{headers:{"Content-Type":"application/json"}}));}catch{}}
 };
}
// Worker uses the same engine, not an approximate score or alternate optimizer.
export function runAutofill(payload,fallback,WorkerClass=globalThis.Worker){
 if(!WorkerClass)return Promise.resolve().then(fallback);
 return new Promise((resolve,reject)=>{
  let worker;
  try{worker=new WorkerClass(new URL("./optimizer-worker.mjs",import.meta.url),{type:"module"});}
  catch{Promise.resolve().then(fallback).then(resolve,reject);return;}
  const finish=(fn,value)=>{worker.terminate();fn(value);};
  worker.onmessage=event=>event.data.error?finish(reject,new Error(event.data.error)):finish(resolve,event.data.result);
  worker.onerror=event=>finish(reject,new Error(event.message||"Autofill worker unavailable. Please reload and try again."));
  worker.onmessageerror=()=>finish(reject,new Error("Autofill worker returned an invalid response."));
  try{worker.postMessage(payload);}catch(err){finish(reject,err);}
 });
}
