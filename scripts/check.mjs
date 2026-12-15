// Sanity checks for the three browser builds. No dependencies, run with:
//   node scripts/check.mjs
//
// - manifest.json parses and its version matches package.json
// - every file a manifest or HTML page points at actually exists
// - every .js file parses (node --check)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const browsers = ["chrome", "edge", "firefox"];
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const problems = [];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function manifestRefs(m) {
  const refs = [];
  const add = (v) => v && refs.push(...(Array.isArray(v) ? v : [v]));
  add(m.background?.service_worker);
  add(m.background?.scripts);
  add(m.background?.page);
  for (const cs of m.content_scripts ?? []) {
    add(cs.js);
    add(cs.css);
  }
  add(m.action?.default_popup ?? m.browser_action?.default_popup);
  add(m.options_page ?? m.options_ui?.page);
  add(Object.values(m.icons ?? {}));
  add(Object.values(m.action?.default_icon ?? m.browser_action?.default_icon ?? {}));
  for (const war of m.web_accessible_resources ?? []) {
    add(typeof war === "string" ? war : war.resources);
  }
  return refs.filter((r) => !r.includes("*"));
}

for (const browser of browsers) {
  const dir = join(root, browser);
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  } catch (e) {
    problems.push(`${browser}/manifest.json: ${e.message}`);
    continue;
  }

  if (manifest.version !== pkg.version) {
    problems.push(`${browser}/manifest.json: version ${manifest.version} != package.json ${pkg.version}`);
  }

  for (const ref of manifestRefs(manifest)) {
    if (!existsSync(join(dir, ref))) problems.push(`${browser}/manifest.json: missing ${ref}`);
  }

  const files = walk(dir);
  for (const html of files.filter((f) => f.endsWith(".html"))) {
    const text = readFileSync(html, "utf8");
    for (const [, src] of text.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)) {
      if (/^(https?:|data:|#)/.test(src)) continue;
      if (!existsSync(join(dirname(html), src))) {
        problems.push(`${relative(root, html)}: missing ${src}`);
      }
    }
  }

  for (const js of files.filter((f) => f.endsWith(".js"))) {
    try {
      execFileSync(process.execPath, ["--check", js], { stdio: "pipe" });
    } catch (e) {
      problems.push(`${relative(root, js)}: ${e.stderr.toString().split("\n").slice(0, 5).join(" ")}`);
    }
  }
}

if (problems.length) {
  console.error(problems.map((p) => `  - ${p}`).join("\n"));
  console.error(`\n${problems.length} problem(s) found`);
  process.exit(1);
}
console.log(`chrome, edge and firefox builds look OK (v${pkg.version})`);
