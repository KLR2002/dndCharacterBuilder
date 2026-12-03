import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Every module in scripts/layout-checks/ exports `checks`: a non-empty array of { name, run } entries, and no two
// entries across the modules share a name. Importing a module only declares its checks; it starts no browser or server.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CHECKS_DIR = join(ROOT, "scripts", "layout-checks");

const moduleFiles = readdirSync(CHECKS_DIR)
  .filter((file) => file.endsWith(".mjs"))
  .sort();

test("the layout-checks folder holds at least one module", () => {
  assert.ok(moduleFiles.length > 0, `no .mjs modules in ${CHECKS_DIR}`);
});

for (const file of moduleFiles) {
  test(`${file} exports a non-empty checks array of { name, run }`, async () => {
    const mod = await import(pathToFileURL(join(CHECKS_DIR, file)).href);
    assert.ok(Array.isArray(mod.checks), `${file} does not export a checks array`);
    assert.ok(mod.checks.length > 0, `${file} exports an empty checks array`);
    for (const check of mod.checks) {
      assert.equal(typeof check.name, "string", `${file}: an entry has no string name`);
      assert.equal(typeof check.run, "function", `${file}: "${check.name}" has no run function`);
      if (check.integrated !== undefined) {
        assert.equal(typeof check.integrated, "boolean", `${file}: "${check.name}" has an integrated flag that is not a boolean`);
      }
    }
  });
}

test("no check name is shared across the modules", async () => {
  const names = [];
  for (const file of moduleFiles) {
    const mod = await import(pathToFileURL(join(CHECKS_DIR, file)).href);
    for (const check of mod.checks ?? []) names.push(check.name);
  }
  const seen = new Set();
  const duplicates = names.filter((name) => (seen.has(name) ? true : (seen.add(name), false)));
  assert.deepEqual([...new Set(duplicates)], []);
});
