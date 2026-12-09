import {readFile,writeFile} from "node:fs/promises";
import {gzipSync} from "node:zlib";
import {guideItems} from "../guide-data.mjs";
import {withGuideSupplements,normalizeAll,isPublishedGear} from "../catalog.mjs";

const [cachePath,registryPath]=process.argv.slice(2);
if(!cachePath||!registryPath)throw new Error("Pass the Forever cache and source registry JSON paths.");
const [cache,registry]=await Promise.all([cachePath,registryPath].map(async path=>JSON.parse(await readFile(path,"utf8"))));
const expected=new Set(Object.values(guideItems).flat());
const items=normalizeAll(withGuideSupplements(cache),registry).filter(i=>expected.has(i.id)&&isPublishedGear(i));
for(const item of items)expected.delete(item.id);
if(expected.size)throw new Error("Review missing guide IDs before updating the snapshot: "+[...expected].join(", "));
await writeFile(new URL("../guide-snapshot.json.gz",import.meta.url),gzipSync(JSON.stringify(items),{level:9}));
