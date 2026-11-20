// Set the version in package.json and all three manifests:
//   npm run set-version 1.2.1
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) {
  console.error("usage: npm run set-version <major.minor.patch>");
  process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = ["package.json", "chrome/manifest.json", "edge/manifest.json", "firefox/manifest.json"];

for (const file of files) {
  const path = join(root, file);
  const text = readFileSync(path, "utf8");
  // replace only the top-level "version" line so the file's layout stays as it is
  const updated = text.replace(/^(\s*"version":\s*")[^"]+(")/m, `$1${version}$2`);
  if (updated === text && !text.includes(`"version": "${version}"`)) {
    console.error(`${file}: no "version" field found`);
    process.exit(1);
  }
  writeFileSync(path, updated);
  console.log(`${file}: ${version}`);
}
