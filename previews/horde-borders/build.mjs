import {copyFile, cp, mkdir, readFile, writeFile} from "node:fs/promises";
import "../../build.mjs";

// Package the same planner, including its versioned modules, on a separate origin.
const preview = new URL("./dist/", import.meta.url);
const original = new URL("../../dist/", import.meta.url);
await mkdir(preview, {recursive: true});
await cp(original, preview, {recursive: true});
for (const asset of ["horde.css", "frame.webp", "original-monkey.png"]) {
  await copyFile(new URL(asset, import.meta.url), new URL(asset, preview));
}
const html = await readFile(new URL("index.html", original), "utf8");
const face = await readFile(new URL("./monkey-face.svg", import.meta.url), "utf8");
const logo = /(<div class="logo" aria-hidden="true">)<svg\b[^>]*>[\s\S]*?<\/svg>/;
if (!logo.test(html)) throw new Error("Planner header logo could not be found.");
await writeFile(new URL("index.html", preview), html
  .replace(logo, (_, wrapper) => wrapper + face)
  .replace("</head>", '<link rel="stylesheet" href="./horde.css"></head>'));
