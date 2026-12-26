// The release checks of docs/fdroid/README.md ("Version codes", "Releasing a new version"). checkReleaseFiles and
// releaseTagProblem take plain values, so checks/releaseVersion.test.ts can run them on invented releases. readReleaseFiles
// reads the real files for the test of the current tree and for the tag script.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const CHANGELOG_DIR = "fastlane/metadata/android/en-US/changelogs";
export const CHANGELOG_LIMIT = 500;
const CHANGELOG_BUILDS = 4;

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

/**
 * The versionCode of a major.minor.patch version, or null when the version does not fit the formula.
 * @param {string} version
 * @returns {number | null}
 */
export function versionCodeFor(version) {
  const match = VERSION.exec(version);
  if (!match) return null;
  const [major, minor, patch] = match.slice(1).map(Number);
  if (minor > 99 || patch > 99) return null;
  return major * 10000 + minor * 100 + patch;
}

/**
 * The problems with a release's version files. Each message names the file it is about.
 * @param {{ app: any, packageJson: any, packageLock: any, changelogs: Record<string, string> }} files
 *   `changelogs` maps a file name such as "301041.txt" to its text; files it does not hold are missing.
 * @returns {string[]}
 */
export function checkReleaseFiles({ app, packageJson, packageLock, changelogs }) {
  const problems = [];

  const versions = [
    ["app.json expo.version", app?.expo?.version],
    ["package.json version", packageJson?.version],
    ["package-lock.json version", packageLock?.version],
    ['package-lock.json packages[""].version', packageLock?.packages?.[""]?.version],
  ];
  if (new Set(versions.map(([, value]) => value)).size > 1) {
    const listed = versions.map(([label, value]) => `${label} is ${JSON.stringify(value)}`).join(", ");
    problems.push(`versions disagree: ${listed}`);
  }

  const version = app?.expo?.version;
  const expected = versionCodeFor(version);
  const versionCode = app?.expo?.android?.versionCode;
  if (expected === null) {
    problems.push(`app.json expo.version ${JSON.stringify(version)} is not major.minor.patch with minor and patch below 100`);
  } else if (versionCode !== expected) {
    problems.push(`app.json expo.android.versionCode is ${JSON.stringify(versionCode)}, expected ${expected} for version ${version}`);
  }

  // F-Droid builds one APK per ABI with versionCode 10·versionCode + n, so each build needs its own changelog.
  if (Number.isInteger(versionCode)) {
    for (let n = 1; n <= CHANGELOG_BUILDS; n++) {
      const name = `${10 * versionCode + n}.txt`;
      const path = `${CHANGELOG_DIR}/${name}`;
      const text = changelogs?.[name];
      if (text === undefined) {
        problems.push(`${path} is missing`);
      } else if ([...text].length > CHANGELOG_LIMIT) {
        problems.push(`${path} is ${[...text].length} characters, over the ${CHANGELOG_LIMIT}-character limit`);
      }
    }
  }

  return problems;
}

/**
 * The problem with a tag that is not `v` + the version in app.json, or null when the tag matches.
 * @param {string} tag
 * @param {string} version
 * @returns {string | null}
 */
export function releaseTagProblem(tag, version) {
  if (tag === `v${version}`) return null;
  return `tag ${tag} does not match app.json expo.version ${version}: the tag must be v${version}`;
}

/**
 * Reads the release files under `root`: app.json, package.json, package-lock.json and every changelog in CHANGELOG_DIR.
 * @param {string} root
 */
export function readReleaseFiles(root) {
  const json = (rel) => JSON.parse(readFileSync(join(root, rel), "utf8"));
  const dir = join(root, CHANGELOG_DIR);
  /** @type {Record<string, string>} */
  const changelogs = {};
  if (existsSync(dir)) {
    for (const name of readdirSync(dir)) {
      if (name.endsWith(".txt")) changelogs[name] = readFileSync(join(dir, name), "utf8");
    }
  }
  return {
    app: json("app.json"),
    packageJson: json("package.json"),
    packageLock: json("package-lock.json"),
    changelogs,
  };
}
