// The builder checks: the ASI/Feat card of a level 4 Fighter and the Subclass step's list. Both read the integrated
// catalog, so they run only with --integrated. The shared helpers are in scripts/lib/layout-support.mjs.
import { join } from "node:path";
import { ASI_FIGHTER_ID, SUBCLASS_DRAFT_ID, SUBCLASS_EDIT_ID } from "../lib/scenarios.mjs";
import { BASE, SHOTS, closePage, gotoApp, maybeShot, readStoredCharacter, restoreSeededCharacter, settle, shotFailed, waitForVisibleText } from "../lib/layout-support.mjs";

// Whether the element with exactly this text is a disabled control: its closest focusable ancestor carries aria-disabled.
async function controlDisabled(page, text) {
  return page.evaluate((needle) => {
    const el = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim() === needle);
    const target = el?.closest("[tabindex]");
    return target ? target.getAttribute("aria-disabled") === "true" : null;
  }, text);
}

// The builder's ASI/Feat card for the seeded level 4 Fighter (integrated mode): the Feat tab lists the feats with their Info
// buttons, Fighting Initiate's style choice keeps Save Feat disabled until a style is picked, and the saved card then shows
// the style picker with the picked style counted.
async function checkBuilderAsiFeat(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px builder ASI feat]`;
  let failures = 0;
  let failedShotTaken = false;
  const fail = (msg) => {
    failures++;
    console.log(`${prefix} ${msg}`);
    if (!failedShotTaken) {
      failedShotTaken = true;
      shotFailed(page, meta, width);
    }
  };
  const save = "Save Feat: Fighting Initiate";
  await gotoApp(page, `${BASE}/build/${ASI_FIGHTER_ID}?step=asiFeats`);
  if (!(await waitForVisibleText(page, "Choose an Ability Score Improvement or a Feat."))) {
    fail("the level 4 ASI/Feat card is not shown for the seeded Fighter");
    await closePage(page);
    return failures;
  }
  await page.getByText("Feat", { exact: true }).first().click();
  await settle(page);
  if ((await page.getByRole("button", { name: "Feat Fighting Initiate", exact: true }).count()) === 0)
    fail("the Feat tab does not list Fighting Initiate");
  if ((await page.getByText("Info", { exact: true }).count()) === 0) fail("the feat rows show no Info button");
  await page.getByRole("button", { name: "Feat Fighting Initiate", exact: true }).first().click();
  await settle(page);
  if ((await controlDisabled(page, save)) !== true) fail("Save Feat is not disabled before a fighting style is picked");
  await page.getByRole("button", { name: "Fighting Initiate Style Archery", exact: true }).first().click();
  await settle(page);
  if ((await controlDisabled(page, save)) !== false) fail("Save Feat is still disabled after picking a fighting style");
  await page.getByText(save, { exact: true }).first().click();
  await settle(page);
  if (!(await waitForVisibleText(page, "Picked 1 / 1"))) fail("the saved card does not show its fighting style picker with 1 / 1 picked");
  if (!(await waitForVisibleText(page, "Fighting Initiate Style"))) fail('the saved card has no "Fighting Initiate Style" picker');
  await page.getByText("Fighting Initiate Style", { exact: true }).first().evaluate((el) => el.scrollIntoView({ block: "center" }));
  await settle(page);
  await maybeShot(page, join(SHOTS, `BuilderAsiFeat-${width}.png`), meta);
  await closePage(page);
  return failures;
}

// The Subclass step keeps its list after a pick (integrated mode: the Fighter's subclasses are in the catalog). On a draft
// and in Edit Build the chips stay, the pick is the selected chip, and a second pick moves the selection and the
// character's subclass. The Class step's archetype opens the Subclass step with the list.
async function checkSubclassStepKeepsList(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px subclass step]`;
  let failures = 0;
  let failedShotTaken = false;
  const fail = (msg) => {
    failures++;
    console.log(`${prefix} ${msg}`);
    if (!failedShotTaken) {
      failedShotTaken = true;
      shotFailed(page, meta, width);
    }
  };
  // A chip is found by its visible name; its selected state is the aria-selected of the control around it.
  const chip = (name) => page.getByText(name, { exact: true }).first();
  const waitForChip = (name) =>
    chip(name)
      .waitFor({ state: "visible", timeout: 10000 })
      .then(() => true)
      .catch(() => false);
  const isSelected = async (name) =>
    (await chip(name).count()) > 0 &&
    chip(name).evaluate((el) => el.closest("[aria-selected]")?.getAttribute("aria-selected") === "true");
  const storedSubclass = async (id) => (await readStoredCharacter(page, id))?.classes?.[0]?.subclassName ?? null;
  // Picks `picked` on the open Subclass step: `other` stays listed and unselected, `picked` is selected, and the stored
  // character holds `picked`.
  const pickKeepsList = async (id, picked, other, label) => {
    if ((await chip(picked).count()) === 0) {
      fail(`${label}: the list has no ${picked} chip to pick`);
      return;
    }
    await chip(picked).click();
    await settle(page);
    if ((await chip(other).count()) === 0) fail(`${label}: the list has no ${other} chip after picking ${picked}`);
    else if (await isSelected(other)) fail(`${label}: ${other} is still selected after picking ${picked}`);
    if (!(await isSelected(picked))) fail(`${label}: ${picked} is not selected after picking it`);
    const stored = await storedSubclass(id);
    if (stored !== picked) fail(`${label}: the character's subclass is ${stored ?? "none"}, not ${picked}`);
  };

  await restoreSeededCharacter(page, SUBCLASS_DRAFT_ID);
  await restoreSeededCharacter(page, SUBCLASS_EDIT_ID);

  await gotoApp(page, `${BASE}/build/${SUBCLASS_DRAFT_ID}?step=subclass`);
  if (!(await waitForChip("Champion"))) {
    fail("the draft's Subclass step shows no subclass list");
    await closePage(page);
    return failures;
  }
  await pickKeepsList(SUBCLASS_DRAFT_ID, "Champion", "Battle Master", "draft");
  await maybeShot(page, join(SHOTS, `SubclassStepDraft-${width}.png`), meta);
  await pickKeepsList(SUBCLASS_DRAFT_ID, "Battle Master", "Champion", "draft");

  await gotoApp(page, `${BASE}/build/${SUBCLASS_EDIT_ID}?step=subclass`);
  if (!(await waitForChip("Battle Master"))) {
    fail("Edit Build's Subclass step shows no subclass list");
    await closePage(page);
    return failures;
  }
  if (!(await isSelected("Champion"))) fail("Edit Build's Subclass step does not select the held Champion");
  await pickKeepsList(SUBCLASS_EDIT_ID, "Battle Master", "Champion", "Edit Build");

  // The seeded character is restored on every load, so the Class step shows the seeded Champion.
  await gotoApp(page, `${BASE}/build/${SUBCLASS_EDIT_ID}?step=class`);
  if (!(await waitForVisibleText(page, "Archetype: Champion"))) {
    fail("Edit Build's Class step shows no archetype line for Champion");
    await closePage(page);
    return failures;
  }
  await page.getByText("Archetype: Champion", { exact: true }).first().click();
  await settle(page);
  if (!(await waitForChip("Battle Master"))) fail("the archetype on the Class step does not open the Subclass step's list");
  else if (!(await isSelected("Champion"))) fail("the Subclass step opened from the archetype does not select Champion");
  await closePage(page);
  return failures;
}

export const checks = [
  { name: "Builder ASI feat Fighting Initiate", run: checkBuilderAsiFeat, shot: true, integrated: true },
  { name: "Subclass step keeps its list", run: checkSubclassStepKeepsList, shot: true, integrated: true },
];
