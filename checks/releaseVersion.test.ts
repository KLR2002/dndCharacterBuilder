import test, { after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CHANGELOG_DIR,
  checkReleaseFiles,
  readReleaseFiles,
} from "../scripts/lib/releaseVersion.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

// An invented release. Version 3.1.4 has versionCode 30104, so its changelogs are 301041.txt … 301044.txt.
function release() {
  const version = "3.1.4";
  return {
    app: { expo: { version, android: { versionCode: 30104 } } },
    packageJson: { version },
    packageLock: { version, packages: { "": { version } } },
    changelogs: Object.fromEntries(
      ["301041", "301042", "301043", "301044"].map((n) => [`${n}.txt`, "Invented notes for the release.\n"]),
    ),
  };
}

test("an invented release with consistent files has no problems", () => {
  assert.deepEqual(checkReleaseFiles(release()), []);
});

test("a version that differs between two files names both files and their values", () => {
  const r = release();
  r.packageLock.packages[""].version = "3.1.3";
  const problems = checkReleaseFiles(r);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /package-lock\.json/);
  assert.match(problems[0], /"3\.1\.3"/);
  assert.match(problems[0], /app\.json/);
});

test("a package.json version that differs from app.json is reported", () => {
  const r = release();
  r.packageJson.version = "3.1.5";
  const problems = checkReleaseFiles(r);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /package\.json/);
  assert.match(problems[0], /"3\.1\.5"/);
});

test("a versionCode that is not major·10000 + minor·100 + patch is reported with the expected value", () => {
  const r = release();
  r.app.expo.android.versionCode = 20602;
  // The changelogs are looked up under the versionCode in app.json, so they are reported missing too.
  const problems = checkReleaseFiles(r);
  assert.ok(
    problems.some((p) => /app\.json expo\.android\.versionCode is 20602, expected 30104/.test(p)),
    problems.join("\n"),
  );
});

test("a missing changelog is reported by its path", () => {
  const r = release();
  delete r.changelogs["301043.txt"];
  const problems = checkReleaseFiles(r);
  assert.deepEqual(problems, [`${CHANGELOG_DIR}/301043.txt is missing`]);
});

test("a changelog over 500 characters is reported by its path; 500 characters is allowed", () => {
  const r = release();
  r.changelogs["301042.txt"] = "x".repeat(501);
  const problems = checkReleaseFiles(r);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /301042\.txt/);
  assert.match(problems[0], /501/);

  const boundary = release();
  boundary.changelogs["301042.txt"] = "x".repeat(500);
  assert.deepEqual(checkReleaseFiles(boundary), []);
});

test("changelogs for other versionCodes are not checked", () => {
  const r = release();
  r.changelogs["205011.txt"] = "x".repeat(900);
  assert.deepEqual(checkReleaseFiles(r), []);
});

test("the current release files pass on the current tree", () => {
  assert.deepEqual(checkReleaseFiles(readReleaseFiles(ROOT)), []);
});

// The tag job runs scripts/check-release-tag.mjs in a copy of the repository with invented versions, so the test
// does not need to change at each release.
const tempDirs: string[] = [];
after(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

function tagRepo(version: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "release-tag-"));
  tempDirs.push(dir);
  fs.mkdirSync(path.join(dir, "scripts", "lib"), { recursive: true });
  for (const rel of ["scripts/check-release-tag.mjs", "scripts/lib/releaseVersion.mjs"]) {
    fs.copyFileSync(path.join(ROOT, rel), path.join(dir, rel));
  }
  fs.writeFileSync(path.join(dir, "app.json"), JSON.stringify({ expo: { version } }));
  return dir;
}

function checkTag(dir: string, tag: string) {
  return spawnSync(process.execPath, ["scripts/check-release-tag.mjs", tag], { cwd: dir, encoding: "utf8" });
}

test("a tag that is not v + app.json version fails and names the expected tag", () => {
  const result = checkTag(tagRepo("3.1.4"), "v3.1.3");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /v3\.1\.4/);
  assert.match(result.stderr, /v3\.1\.3/);
});

test("a tag without the v prefix fails", () => {
  assert.equal(checkTag(tagRepo("3.1.4"), "3.1.4").status, 1);
});

test("a tag that is v + app.json version passes", () => {
  const result = checkTag(tagRepo("3.1.4"), "v3.1.4");
  assert.equal(result.status, 0, result.stderr);
});

test("the tag script without a tag argument exits 2", () => {
  const result = spawnSync(process.execPath, ["scripts/check-release-tag.mjs"], {
    cwd: tagRepo("3.1.4"),
    encoding: "utf8",
  });
  assert.equal(result.status, 2);
});
