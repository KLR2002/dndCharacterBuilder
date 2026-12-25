import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// The conditions module is the only code under src/ that knows condition names and the Exhaustion string form.
// Every other reader asks it. This guard scans src/ (comments removed) for three shapes outside that module:
// a string or template literal that is exactly a condition name, a regular expression that mentions Exhaustion
// (a literal or `new RegExp(`), and the template that builds the saved "Exhaustion N" string. It fails on any
// use. There is no allowlist: a reader moves into the conditions module instead.

const SRC = fileURLToPath(new URL("../src/", import.meta.url));
const CONDITIONS_FILE = "rules/conditionEffects.ts";

const CONDITION_NAMES = [
  "Blinded",
  "Charmed",
  "Deafened",
  "Exhaustion",
  "Frightened",
  "Grappled",
  "Incapacitated",
  "Invisible",
  "Paralyzed",
  "Petrified",
  "Poisoned",
  "Prone",
  "Restrained",
  "Stunned",
  "Unconscious",
];

/** A condition name as a whole string literal: the same quote opens and closes it, and the case is ignored. */
const NAME_LITERALS: { name: string; pattern: RegExp }[] = CONDITION_NAMES.map((name) => ({
  name,
  pattern: new RegExp(`(["'\`])${name}\\1`, "i"),
}));

/** A regular expression literal, after a token that cannot end a value, so a division is not one. */
const REGEX_LITERAL = /(?:^|[=(,:!&|?{};[>]|\breturn\b)\s*\/((?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^\/\\\n[])+)\/[a-z]*/gm;

/** The source of a `new RegExp(` whose first argument is a string or template literal. */
const NEW_REGEXP = /new\s+RegExp\(\s*["'`]([^"'`\n]*)/g;

/** A template literal that builds the saved Exhaustion string, such as `Exhaustion ${level}`. */
const EXHAUSTION_TEMPLATE = /`Exhaustion \$\{/;

interface Finding {
  file: string;
  kind: "name" | "regex" | "exhaustion-string";
  name: string;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry) ? [path] : [];
  });
}

/** The source without comments, so that a doc comment naming a condition is not a reader. */
function codeOnly(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/[^\n]*/g, "$1");
}

/** Every condition reader in one file. `file` is relative to src/. */
function findingsIn(file: string, source: string): Finding[] {
  const code = codeOnly(source);
  const findings: Finding[] = [];
  for (const { name, pattern } of NAME_LITERALS) {
    if (pattern.test(code)) findings.push({ file, kind: "name", name });
  }
  for (const m of code.matchAll(REGEX_LITERAL)) {
    if (/exhaustion/i.test(m[1])) findings.push({ file, kind: "regex", name: `/${m[1]}/` });
  }
  for (const m of code.matchAll(NEW_REGEXP)) {
    if (/exhaustion/i.test(m[1])) findings.push({ file, kind: "regex", name: `new RegExp("${m[1]}")` });
  }
  if (EXHAUSTION_TEMPLATE.test(code)) findings.push({ file, kind: "exhaustion-string", name: "Exhaustion ${" });
  return findings;
}

/** The readers in one file, none for the conditions module itself. `file` is relative to src/. */
function violationsFor(file: string, source: string): Finding[] {
  if (file === CONDITIONS_FILE) return [];
  return findingsIn(file, source);
}

function treeFindings(): Finding[] {
  return sourceFiles(SRC).flatMap((path) => violationsFor(relative(SRC, path).split(sep).join("/"), readFileSync(path, "utf8")));
}

function format(finding: Finding): string {
  if (finding.kind === "name") {
    return `${finding.file} holds the condition name ${finding.name}; only ${CONDITIONS_FILE} knows condition names`;
  }
  if (finding.kind === "regex") {
    return `${finding.file} matches Exhaustion in a regular expression (${finding.name}); only ${CONDITIONS_FILE} knows condition names`;
  }
  return `${finding.file} builds the saved Exhaustion string; only ${CONDITIONS_FILE} writes it`;
}

test("guard, synthetic: a component holding a condition name as a string literal fails, named by file and name", () => {
  const offending = 'export const blocked = ["Poisoned"].includes(condition);\n';
  const violations = violationsFor("components/Synthetic.tsx", offending);
  assert.deepEqual(
    violations.map((v) => [v.file, v.name]),
    [["components/Synthetic.tsx", "Poisoned"]],
  );
  assert.equal(format(violations[0]), "components/Synthetic.tsx holds the condition name Poisoned; only rules/conditionEffects.ts knows condition names");
});

test("guard, synthetic: a condition name matches in any case and in single or back quotes, not only double", () => {
  for (const source of ["const a = 'poisoned';\n", "const b = `STUNNED`;\n", 'const c = "Unconscious";\n']) {
    assert.equal(violationsFor("components/Synthetic.tsx", source).length, 1, source);
  }
});

test("guard, synthetic: a comment that names a condition is not a reader", () => {
  const commented = "// Poisoned halves nothing here\n/* Stunned and Prone are checked elsewhere */\nexport const x = 1;\n";
  assert.deepEqual(violationsFor("components/Synthetic.tsx", commented), []);
});

test("guard, synthetic: a regular expression that mentions exhaustion fails, as a literal or in new RegExp", () => {
  const literal = "export const isExhaustion = (name: string) => /^exhaustion/i.test(name);\n";
  const constructed = 'export const pattern = new RegExp("^exhaustion", "i");\n';
  assert.deepEqual(
    violationsFor("components/Synthetic.tsx", literal).map((v) => [v.file, v.kind]),
    [["components/Synthetic.tsx", "regex"]],
  );
  assert.deepEqual(
    violationsFor("components/Synthetic.tsx", constructed).map((v) => [v.file, v.kind]),
    [["components/Synthetic.tsx", "regex"]],
  );
});

test("guard, synthetic: a template literal that builds the saved Exhaustion string fails", () => {
  const offending = "export const saved = `Exhaustion ${level}`;\n";
  assert.deepEqual(
    violationsFor("components/Synthetic.tsx", offending).map((v) => [v.file, v.kind]),
    [["components/Synthetic.tsx", "exhaustion-string"]],
  );
});

test("guard, synthetic: an accessibility label that mentions exhaustion is not a reader", () => {
  const labels = [
    'accessibilityLabel="Lower exhaustion"\n',
    'accessibilityLabel="Raise exhaustion"\n',
    "accessibilityLabel={`Exhaustion level ${level}`}\n",
    'const text = "Prone and standing up costs half a move";\n',
  ];
  for (const source of labels) {
    assert.deepEqual(violationsFor("components/Synthetic.tsx", source), [], source);
  }
});

test("guard, synthetic: a name that is only part of a longer string, or a name this guard does not list, is not a reader", () => {
  const harmless = 'const a = "Poisoned Wells";\nconst b = "Concentration";\nconst c = "Surprised";\nconst d = "Poisonous";\n';
  assert.deepEqual(violationsFor("components/Synthetic.tsx", harmless), []);
});

test("guard, synthetic: the conditions module itself is exempt", () => {
  const offending = 'const NAMES = ["Poisoned"];\nconst saved = `Exhaustion ${n}`;\nconst re = /^exhaustion/i;\n';
  assert.deepEqual(violationsFor(CONDITIONS_FILE, offending), []);
});

test("guard, synthetic: the scan reads every .ts and .tsx file under src/, so a pass cannot be vacuous", () => {
  const files = sourceFiles(SRC).map((path) => relative(SRC, path).split(sep).join("/"));
  assert.ok(files.includes(CONDITIONS_FILE), `${CONDITIONS_FILE} is missing from src/`);
  assert.ok(files.length > 100, `only ${files.length} source files were scanned`);
});

test("no condition name, Exhaustion regular expression or saved Exhaustion string is read under src/ outside the conditions module", () => {
  const readers = treeFindings();
  assert.deepEqual(readers.map(format), [], "condition readers are outside the conditions module; move them into it");
});
