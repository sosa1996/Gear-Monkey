import {copyFile, cp, mkdir, readFile, writeFile} from "node:fs/promises";
import "../../build.mjs";

// Package the same planner, including its versioned modules, on a separate origin.
const preview = new URL("./dist/", import.meta.url);
const original = new URL("../../dist/", import.meta.url);
await mkdir(preview, {recursive: true});
await cp(original, preview, {recursive: true});
for (const asset of ["horde.css", "frame.webp", "trophies.webp"]) {
  await copyFile(new URL(asset, import.meta.url), new URL(asset, preview));
}
const html = await readFile(new URL("index.html", original), "utf8");
await writeFile(new URL("index.html", preview), html.replace("</head>",
  '<link rel="stylesheet" href="./horde.css"></head>'));
