import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The Spells and Actions tabs cast through one flow: the hook owns the cast sheet, the replace-concentration
// question, the slot spend, concentration and the Rolls. A tab that calls the cast helpers itself would cast
// without the sheet or the question, so this guard keeps each tab on the hook.

const read = (path: string) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), "utf8");
const TABS = ["src/components/tabs/SpellsTab.tsx", "src/components/tabs/ActionsTab.tsx"];
const FLOW_HELPERS = ["castRowCharacter(", "castRowRolls(", "castRowReplaceQuestion(", "castRowLine(", "CastSheet"];

test("the Spells and Actions tabs both cast through the shared cast flow hook", () => {
  for (const tab of TABS) {
    const source = read(tab);
    assert.match(source, /from "\.\/useCastFlow"/, `${tab} imports the shared cast flow`);
    assert.match(source, /useCastFlow\(\)/, `${tab} calls the shared cast flow`);
    for (const helper of FLOW_HELPERS) {
      assert.ok(!source.includes(helper), `${tab} does not call ${helper} itself`);
    }
  }
});

test("the shared cast flow is the only component that casts with the cast helpers", () => {
  const flow = read("src/components/tabs/useCastFlow.tsx");
  for (const helper of ["castRowCharacter(", "castRowRolls(", "castRowReplaceQuestion(", "CastSheet"]) {
    assert.ok(flow.includes(helper), `the shared flow uses ${helper}`);
  }
});
