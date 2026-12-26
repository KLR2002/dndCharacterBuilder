#!/usr/bin/env node
// Fails unless the tag is `v` + expo.version in app.json. F-Droid reads the version from app.json at the tag.
// Usage: node scripts/check-release-tag.mjs <tag>   (CI passes the pushed tag name)
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { releaseTagProblem } from "./lib/releaseVersion.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const tag = process.argv[2];
if (!tag) {
  console.error("usage: node scripts/check-release-tag.mjs <tag>");
  process.exit(2);
}

const { expo } = JSON.parse(readFileSync(join(ROOT, "app.json"), "utf8"));
const problem = releaseTagProblem(tag, expo.version);
if (problem) {
  console.error(problem);
  process.exit(1);
}
console.log(`tag ${tag} matches app.json expo.version ${expo.version}`);
