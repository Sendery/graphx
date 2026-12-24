#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { build, transform } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = path.join(root, "dist", "agent-flow");
const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
/* Las declaraciones que necesita index.d.mts; las del visor autocontenido no se distribuyen. */
const types = ["FlowCanvas.d.ts", "types.d.ts", "layout.d.ts", "signals.d.ts", "keys.d.ts"];
fs.mkdirSync(out, { recursive: true });
execFileSync(process.execPath, [
  path.join(root, "node_modules", "typescript", "bin", "tsc"),
  "-p", path.join(root, "agent-flow", "tsconfig.json"), "--outDir", out,
], { stdio: "inherit" });
fs.renameSync(path.join(out, "index.d.ts"), path.join(out, "index.d.mts"));
for (const name of fs.readdirSync(out)) {
  if (name.endsWith(".d.ts") && !types.includes(name)) fs.rmSync(path.join(out, name));
}

/* El visor autocontenido lleva su propia hoja dentro del JS: quien ya cargaba browser.js y agent-flow.css no añade nada. */
const cssText = { name: "css-text", setup: ({ onLoad }) => onLoad({ filter: /viewer\.css$/ }, async ({ path: file }) => ({
  contents: (await transform(fs.readFileSync(file, "utf8"), { loader: "css", minify: true, target: "es2020" })).code.trim(), loader: "text",
})) };
/* Preact ocupa el sitio de React solo en browser.js: mismas fuentes, un tercio del peso. index.mjs usa el React del anfitrión. */
const alias = { react: "preact/compat", "react-dom/client": "preact/compat/client", "react/jsx-runtime": "preact/jsx-runtime" };
const opt = { absWorkingDir: root, minify: true, target: "es2020", legalComments: "eof", logLevel: "warning" };
await Promise.all([
  build({ ...opt, entryPoints: ["agent-flow/index.ts"], outfile: path.join(out, "index.mjs"),
    jsx: "automatic", bundle: true, format: "esm", external: ["react"] }),
  build({ ...opt, entryPoints: ["agent-flow/standalone.tsx"], outfile: path.join(out, "browser.js"),
    jsx: "automatic", bundle: true, format: "iife", globalName: "GraphXAgentFlow", alias, plugins: [cssText],
    define: { "process.env.NODE_ENV": '"production"' } }),
  build({ ...opt, entryPoints: ["agent-flow/agent-flow.css"], outfile: path.join(out, "agent-flow.css") }),
]);

const license = fs.readFileSync(path.join(root, "node_modules", "preact", "LICENSE"), "utf8").trim();
fs.appendFileSync(path.join(out, "browser.js"), "\n/*!\nPreact\n" + license.replaceAll("*/", "* /") + "\n*/\n");

const names = ["index.mjs", "index.d.mts", ...types, "agent-flow.css", "browser.js"];
const files = Object.fromEntries(names.map((name) =>
  [name, createHash("sha256").update(fs.readFileSync(path.join(out, name))).digest("hex")]));
fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify({ version, files }, null, 2) + "\n");
const size = (name) => Math.round(fs.statSync(path.join(out, name)).size / 1024) + " KB " + name;
console.log(`GraphX Agent Flow ${version} · ${["index.mjs", "agent-flow.css", "browser.js"].map(size).join(" · ")}`);
