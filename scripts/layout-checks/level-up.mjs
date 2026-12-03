// The Level-Up Flow checks: the flow walks /levelup/<id> with the seeded Ranger (Tamsin), a character no screen
// scenario mutates. `openLevelUp` and `walkToReview` pick the class, the given Hit Points mode and a CON +2 ASI where the
// level brings one, and walk to Review through whatever steps the plan lists. The shared helpers are in
// scripts/lib/layout-support.mjs.
import { join } from "node:path";
import { LEVEL_UP_SORCERER_ID, LOW_CON_ID, MAX_LEVEL_ID, RANGER_ID, SORCERER_SWAP_ID, WIZARD_ID } from "../lib/scenarios.mjs";
import {
  BASE,
  INTEGRATED,
  SHOTS,
  assertAbsentFor,
  closePage,
  gotoApp,
  maybeShot,
  readStoredCharacter,
  settle,
  shotFailed,
  waitForVisibleText,
} from "../lib/layout-support.mjs";

const LU_ID = RANGER_ID;
const LU_NAME = "Tamsin";

// Waits until the flow's Continue is enabled (the open step's pick is complete), then taps it. When
// Continue never enables, `fail` reports it instead of the click landing on a disabled button.
async function continueFlow(page, fail = () => {}) {
  const enabled = await page
    .waitForFunction(() => {
      const el = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent === "Continue");
      const target = el?.closest("[tabindex]");
      return target && target.getAttribute("aria-disabled") !== "true";
    }, null, { timeout: 10000, polling: 100 })
    .then(() => true)
    .catch(() => false);
  if (!enabled) {
    fail("Continue never enabled on the open step (its pick is incomplete)");
    return;
  }
  await page.getByText("Continue", { exact: true }).first().click();
  await settle(page);
}

// Opens the flow and picks the held class, landing on the Hit Points step.
async function openLevelUp(page) {
  await gotoApp(page, `${BASE}/levelup/${LU_ID}`);
  await page.getByLabel("Level up Ranger").first().click();
  await page.getByText("Continue", { exact: true }).first().click();
  await page.getByLabel("Roll hit points").first().waitFor({ state: "visible", timeout: 10000 });
}

// Learns the spells the open Spells step still offers, one Learn button at a time: an enabled button this walk has not
// picked yet. Once a count is full the rest are disabled, so the walk stops with the counts exactly met.
async function learnDueSpells(page) {
  const picked = new Set();
  for (let i = 0; i < 30; i++) {
    const offered = await page.locator('[aria-label^="Learn "]').evaluateAll((els) =>
      els.filter((el) => el.getAttribute("aria-disabled") !== "true").map((el) => el.getAttribute("aria-label"))
    );
    const next = offered.find((label) => !picked.has(label));
    if (!next) return;
    picked.add(next);
    await page.getByLabel(next, { exact: true }).first().click();
    await settle(page);
  }
}

// Walks from the Hit Points step to Review: the given HP mode, then on every later step the first
// Subclass option, a CON (+2) ASI and the due spells where those steps appear. `fail` reports
// violations seen along the way (e.g. a Subclass chip under 48dp).
async function walkToReview(page, hpMode, fail = () => {}) {
  await page.getByLabel(hpMode === "roll" ? "Roll hit points" : "Average hit points").first().click();
  await settle(page);
  for (let i = 0; i < 8; i++) {
    if ((await page.getByText("Level up", { exact: true }).count()) > 0) return;
    const sub = page.getByLabel(/^Subclass /).first();
    if ((await sub.count()) > 0) {
      await sub.click();
      await settle(page);
      const chipHeight = await sub.evaluate((el) => el.getBoundingClientRect().height).catch(() => 0);
      if (chipHeight < 47.5) fail(`a Subclass chip is ${Math.round(chipHeight)}px tall, under 48dp`);
    }
    const con = page.getByLabel("CON (+2)").first();
    if ((await con.count()) > 0) {
      await con.click();
      await settle(page);
    }
    await learnDueSpells(page);
    await continueFlow(page, fail);
  }
  fail('walkToReview never reached Review (no "Level up" button after 8 steps)');
}

// The Level-Up Flow's Hit Points roll is logged: rolling on the Hit Points step adds a
// "<character> · Hit Points" entry to the Roll Log.
async function checkLevelUpHpRollLogged(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px level-up HP roll]`;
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
  await openLevelUp(page);
  await page.getByLabel("Roll hit points").first().click();
  await settle(page);
  // The roll was published through the seam: open the tray on its Log segment and read the newest entries.
  await page.getByLabel("Dice tray").first().click();
  await page.waitForSelector('[role="dialog"]', { state: "visible", timeout: 10000 }).catch(() => fail("the dice tray did not open"));
  await page.getByText("Log", { exact: true }).first().click();
  await settle(page);
  const headings = await page.evaluate(() => [...document.querySelectorAll('[data-testid="log-entry-heading"]')].map((el) => el.textContent));
  if (!headings.includes(`${LU_NAME} · Hit Points`)) fail(`the Roll Log has no "${LU_NAME} · Hit Points" entry: ${JSON.stringify(headings)}`);
  await maybeShot(page, join(SHOTS, `LevelUp-HPRoll-${width}.png`), meta);
  await page.keyboard.press("Escape");
  await page.waitForSelector('[role="dialog"]', { state: "hidden", timeout: 10000 }).catch(() => {});
  await closePage(page);
  return failures;
}

// The Hit Points state rules: re-picking the picked class keeps the plan unchanged (the roll stays
// selected, Average stays disabled); a different class starts a fresh plan whose HP may be rolled once.
async function checkLevelUpHpState(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px level-up HP state]`;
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
  const rollRow = page.getByLabel("Roll hit points").first();
  const averageRow = page.getByLabel("Average hit points").first();
  const rowState = (row) =>
    row.evaluate((el) => ({
      disabled: el.getAttribute("aria-disabled") === "true",
      selected: el.getAttribute("aria-selected") === "true",
      text: (el.textContent ?? "").replace(/\s+/g, " ").trim(),
    }));
  const classChip = page.getByRole("button", { name: "Class", exact: true }).first();

  await openLevelUp(page); // picks the held Ranger, lands on the Hit Points step
  await rollRow.click();
  await settle(page);
  const rolled = await rowState(rollRow);
  if (!rolled.selected) fail("the Roll row is not selected after rolling");
  if (!rolled.disabled) fail("the Roll row is not disabled after rolling");
  const rolledText = rolled.text;
  const averageAfterRoll = await rowState(averageRow);
  if (!averageAfterRoll.disabled) fail("the Average row is not disabled after the roll");

  // Re-pick the same class: the plan is unchanged, the roll stays selected.
  await classChip.click();
  await settle(page);
  await page.getByLabel("Level up Ranger").first().click();
  await settle(page);
  await page.getByText("Continue", { exact: true }).first().click();
  await rollRow.waitFor({ state: "visible", timeout: 10000 });
  const afterRepick = await rowState(rollRow);
  if (!afterRepick.selected || afterRepick.text !== rolledText)
    fail(`re-picking the same class reset the Hit Points pick: roll row now "${afterRepick.text}" selected=${afterRepick.selected}, expected the kept "${rolledText}"`);
  // Tapping the disabled Average row changes nothing.
  await averageRow.click({ force: true }).catch(() => {});
  await settle(page);
  const afterAverageTap = await rowState(rollRow);
  if (!afterAverageTap.selected || afterAverageTap.text !== rolledText)
    fail(`tapping Average after the roll discarded it: roll row now "${afterAverageTap.text}" selected=${afterAverageTap.selected}`);
  await maybeShot(page, join(SHOTS, `LevelUp-HPState-rolled-${width}.png`), meta);

  // A different class starts a fresh plan: Average selected, Roll enabled, rollable once.
  await classChip.click();
  await settle(page);
  await page.getByLabel("Level up Fighter").first().click();
  await settle(page);
  await page.getByText("Continue", { exact: true }).first().click();
  await averageRow.waitFor({ state: "visible", timeout: 10000 });
  const freshAverage = await rowState(averageRow);
  const freshRoll = await rowState(rollRow);
  if (!freshAverage.selected) fail(`a fresh plan for another class does not select Average (selected=${freshAverage.selected})`);
  if (freshRoll.disabled) fail("the Roll row stays disabled for a freshly picked class");
  if (freshRoll.selected) fail("the Roll row is selected on a fresh plan before any roll");
  await maybeShot(page, join(SHOTS, `LevelUp-HPState-fresh-${width}.png`), meta);
  await closePage(page);
  return failures;
}

// Whether the flow's Continue is enabled, polling briefly for the re-render after a tap.
async function continueEnabledSoon(page, timeoutMs = 4000) {
  return page
    .waitForFunction(
      () => {
        const el = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent === "Continue");
        const target = el?.closest("[tabindex]");
        return target && target.getAttribute("aria-disabled") !== "true";
      },
      null,
      { timeout: timeoutMs, polling: 100 }
    )
    .then(() => true)
    .catch(() => false);
}

// Opens the Level-Up Flow for the seeded Ranger, picks the held class, takes the average Hit Points and
// walks past any Subclass step to the ASI/Feat step, with the Feat tab open.
async function openAsiFeatStep(page, fail = () => {}) {
  await openLevelUp(page); // picks the held Ranger, lands on the Hit Points step
  await page.getByLabel("Average hit points").first().click();
  await settle(page);
  for (let i = 0; i < 4; i++) {
    const sub = page.getByLabel(/^Subclass /).first();
    if ((await sub.count()) > 0) {
      await sub.click();
      await settle(page);
    }
    await continueFlow(page, fail);
    if ((await page.getByRole("button", { name: "Feat", exact: true }).count()) > 0) break;
  }
  await page.getByRole("button", { name: "Feat", exact: true }).first().click();
  await settle(page);
}

// Selecting any feat replaces the plan's pick at once: a no-choice feat completes the ASI/Feat step, then
// a feat with an ability choice leaves Continue disabled until the ability is chosen, and Review lists the
// second feat. The choice feat needs the integrated catalog; the SRD Baseline offers only one feat.
async function checkLevelUpFeatReplace(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px level-up feat replace]`;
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
  await openAsiFeatStep(page, fail);
  const noChoiceFeat = INTEGRATED ? "Alert" : "Grappler";
  const choiceFeat = "Athlete";
  await page.getByRole("button", { name: `Feat ${noChoiceFeat}`, exact: true }).first().click();
  await settle(page);
  if (!(await continueEnabledSoon(page))) fail(`picking ${noChoiceFeat} (no ability choice) did not complete the ASI/Feat step`);
  if (INTEGRATED) {
    await page.getByRole("button", { name: `Feat ${choiceFeat}`, exact: true }).first().click();
    await settle(page);
    if (await continueEnabledSoon(page))
      fail(`tapping ${choiceFeat} left Continue enabled: the plan still holds the replaced pick ${noChoiceFeat}`);
    const strChip = page.getByLabel("STR +1").first();
    if ((await strChip.count()) === 0) fail(`tapping ${choiceFeat} did not show its ability chips`);
    else {
      await strChip.click();
      await settle(page);
      if (!(await continueEnabledSoon(page))) fail(`choosing STR +1 did not complete the ASI/Feat step`);
    }
  }
  // Walk to Review (the level may bring a Spells step after ASI/Feat).
  for (let i = 0; i < 4; i++) {
    if ((await page.getByText("Level up", { exact: true }).count()) > 0) break;
    await learnDueSpells(page);
    await continueFlow(page, fail);
  }
  const listedFeat = INTEGRATED ? choiceFeat : noChoiceFeat;
  if (!(await waitForVisibleText(page, listedFeat))) fail(`Review does not list "${listedFeat}"`);
  if (INTEGRATED && !(await assertAbsentFor(async () => page.getByText(noChoiceFeat, { exact: true }).first().isVisible().catch(() => false))))
    fail(`Review still lists "${noChoiceFeat}": the replaced pick was applied`);
  await maybeShot(page, join(SHOTS, `LevelUp-FeatReplace-${width}.png`), meta);
  await closePage(page);
  return failures;
}

// The feat sub-choice chips are at least 48dp tall, and once the choice's cap is reached a new option is
// disabled while the picked ones stay deselectable. A feat with its own rule choice needs the integrated
// catalog; the SRD Baseline offers none.
async function checkLevelUpFeatSubChoiceChips(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px level-up feat sub-choice chips]`;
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
  await openAsiFeatStep(page, fail);
  if (!INTEGRATED) {
    await page.getByRole("button", { name: "Feat Grappler", exact: true }).first().click();
    await settle(page);
    if (!(await continueEnabledSoon(page))) fail("picking the SRD Baseline's only feat did not complete the ASI/Feat step");
    await closePage(page);
    return failures;
  }
  await page.getByRole("button", { name: "Feat Fighting Initiate", exact: true }).first().click();
  await settle(page);
  if (await continueEnabledSoon(page)) fail("tapping Fighting Initiate left Continue enabled: its style choice is not picked yet");
  const styleChip = (name) => page.getByRole("button", { name: `Fighting Initiate Style ${name}`, exact: true }).first();
  const archery = styleChip("Archery");
  if ((await archery.count()) === 0) fail("no fighting style chips under Fighting Initiate");
  else {
    const chipHeight = await archery.evaluate((el) => el.getBoundingClientRect().height).catch(() => 0);
    if (chipHeight < 47.5) fail(`a feat sub-choice chip is ${Math.round(chipHeight)}px tall, under 48dp`);
    await archery.click();
    await settle(page);
    if (!(await continueEnabledSoon(page))) fail("picking Archery did not complete the ASI/Feat step");
    if (!(await waitForVisibleText(page, "Fighting Initiate Style (1/1):"))) fail('the style counter does not read "(1/1)" after picking one');
    const defense = styleChip("Defense");
    const defenseDisabled = await defense.evaluate((el) => el.getAttribute("aria-disabled") === "true").catch(() => false);
    if (!defenseDisabled) fail("at the cap (1/1) another style chip is not disabled");
    await defense.click({ force: true }).catch(() => {});
    await settle(page);
    if (!(await waitForVisibleText(page, "Fighting Initiate Style (1/1):"))) fail("force-tapping a disabled-at-cap style chip changed the pick");
    await archery.click();
    await settle(page);
    if (await continueEnabledSoon(page)) fail("deselecting the picked style left Continue enabled");
    if (!(await waitForVisibleText(page, "Fighting Initiate Style (0/1):"))) fail('the style counter does not read "(0/1)" after deselecting');
  }
  await maybeShot(page, join(SHOTS, `LevelUp-FeatSubChoices-${width}.png`), meta);
  await closePage(page);
  return failures;
}

// Each class's plan (including its rolled Hit Points) is kept for the life of the flow: roll for class A,
// switch to class B, return to A — A's roll row is disabled and selected again with the same result, and
// the Roll Log holds exactly one "Hit Points" entry for the round trip.
async function checkLevelUpHpPerClass(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px level-up HP per class]`;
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
  const rollRow = page.getByLabel("Roll hit points").first();
  const rowState = (row) =>
    row.evaluate((el) => ({
      disabled: el.getAttribute("aria-disabled") === "true",
      selected: el.getAttribute("aria-selected") === "true",
      text: (el.textContent ?? "").replace(/\s+/g, " ").trim(),
    }));
  const classChip = page.getByRole("button", { name: "Class", exact: true }).first();
  const goToHpStep = async (classLabel) => {
    await classChip.click();
    await settle(page);
    await page.getByLabel(classLabel).first().click();
    await settle(page);
    await page.getByText("Continue", { exact: true }).first().click();
    await rollRow.waitFor({ state: "visible", timeout: 10000 });
    await settle(page);
  };

  await openLevelUp(page); // picks the held Ranger, lands on the Hit Points step
  await rollRow.click();
  await settle(page);
  const rolledA = await rowState(rollRow);
  if (!rolledA.selected || !rolledA.disabled) fail(`the Roll row is not final after rolling for the Ranger (selected=${rolledA.selected} disabled=${rolledA.disabled})`);

  // A different class starts a fresh plan: its Roll row is enabled again.
  await goToHpStep("Level up Fighter");
  const freshB = await rowState(rollRow);
  if (freshB.disabled || freshB.selected) fail(`a fresh plan for another class does not offer Roll again (selected=${freshB.selected} disabled=${freshB.disabled})`);

  // Returning to the first class restores its plan: the roll is final again, with the same result.
  await goToHpStep("Level up Ranger");
  const backToA = await rowState(rollRow);
  if (!backToA.disabled || !backToA.selected || backToA.text !== rolledA.text)
    fail(
      `returning to the Ranger did not restore its rolled plan: roll row "${backToA.text}" selected=${backToA.selected} disabled=${backToA.disabled}, expected the kept "${rolledA.text}" final`
    );
  // A re-roll on the restored plan must not be possible; if the row is enabled, tapping it must not log another roll.
  if (!backToA.disabled) {
    await rollRow.click({ force: true }).catch(() => {});
    await settle(page);
  }
  await page.getByLabel("Dice tray").first().click();
  await page.waitForSelector('[role="dialog"]', { state: "visible", timeout: 10000 }).catch(() => fail("the dice tray did not open"));
  await page.getByText("Log", { exact: true }).first().click();
  await settle(page);
  const headings = await page.evaluate(() => [...document.querySelectorAll('[data-testid="log-entry-heading"]')].map((el) => el.textContent));
  const hpEntries = headings.filter((h) => h === `${LU_NAME} · Hit Points`);
  if (hpEntries.length !== 1) fail(`the Roll Log holds ${hpEntries.length} "${LU_NAME} · Hit Points" entries after the class round trip, expected exactly 1: ${JSON.stringify(headings)}`);
  await maybeShot(page, join(SHOTS, `LevelUp-HPPerClass-${width}.png`), meta);
  await page.keyboard.press("Escape");
  await page.waitForSelector('[role="dialog"]', { state: "hidden", timeout: 10000 }).catch(() => {});
  await closePage(page);
  return failures;
}

// At total level 20 the sheet's header hides Level up (no level left to gain) and keeps Edit Build.
async function checkLevelUpHiddenAtMaxLevel(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px level-up hidden at 20]`;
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
  await gotoApp(page, `${BASE}/character/${MAX_LEVEL_ID}`);
  if (!(await waitForVisibleText(page, "Lvl 20"))) fail("the sheet does not show \"Lvl 20\" for the level-20 character");
  // On phones the header's actions live in its menu; at 768px and up they sit in the left rail.
  if (width < 768) {
    await page.getByLabel("Sheet menu").first().click();
    await page.getByText("Character", { exact: true }).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => fail("the phone header menu did not open"));
  }
  if (!(await assertAbsentFor(async () => (await page.getByLabel("Level up").count()) > 0))) fail("the header still offers Level up at total level 20");
  if (!(await page.getByLabel("Edit Build").first().isVisible().catch(() => false))) fail("Edit Build is gone at total level 20");
  await maybeShot(page, join(SHOTS, `LevelUp-HiddenAt20-${width}.png`), meta);
  await closePage(page);
  return failures;
}

// A negative Constitution modifier is written with its sign in the Hit Points step's Roll row: "1d10-1", never "1d10+-1".
async function checkLevelUpHpModifierSign(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px level-up HP sign]`;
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
  await gotoApp(page, `${BASE}/levelup/${LOW_CON_ID}`);
  await page.getByLabel("Level up Fighter").first().click();
  await page.getByText("Continue", { exact: true }).first().click();
  const rollRow = page.getByLabel("Roll hit points").first();
  await rollRow.waitFor({ state: "visible", timeout: 10000 }).catch(() => fail("the Hit Points step did not open"));
  const flat = ((await rollRow.textContent().catch(() => "")) ?? "").replace(/\s+/g, " ").trim();
  if (!flat.includes("1d10-1")) fail(`the Roll row does not read "1d10-1" for Constitution 8: "${flat}"`);
  if (flat.includes("+-")) fail(`the Roll row writes the modifier as "+-": "${flat}"`);
  await maybeShot(page, join(SHOTS, `LevelUp-HPSign-${width}.png`), meta);
  await closePage(page);
  return failures;
}

// The Level-Up Flow's Cancel asks before discarding and leaves the Character unchanged, the system Back asks
// too, and Review's "Level up" applies the plan in one update.
async function checkLevelUpCancelAndReview(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px level-up cancel/review]`;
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

  // The system Back asks before discarding the plan: enter the flow from the sheet's header Level up button
  // (so Back pops inside the app), pick a class, then browser Back must ask and stay.
  await gotoApp(page, `${BASE}/character/${LU_ID}`);
  // On phones the header's Level up sits in its menu; at 768px and up in the left rail.
  if (width < 768) {
    await page.getByLabel("Sheet menu").first().click();
    await settle(page);
  }
  await page.getByLabel("Level up").first().click();
  await settle(page);
  if (!page.url().includes(`/levelup/${LU_ID}`)) fail(`the header's Level up did not open the flow: ${page.url()}`);
  await page.getByLabel("Level up Ranger").first().click();
  await settle(page);
  await page.goBack();
  // The popstate is asynchronous: wait for the discard question (and the still-open flow) as conditions.
  if (!(await waitForVisibleText(page, "Discard changes?")))
    fail("system Back did not ask \"Discard changes?\" before leaving the Level-Up Flow");
  // The route is prevented even though the browser URL already popped, so the flow must still be on screen.
  if (!(await page.getByLabel("Cancel level up").first().waitFor({ state: "visible", timeout: 10000 }).then(() => true).catch(() => false)))
    fail("system Back left the Level-Up Flow instead of asking first");
  const keepEditing = page.getByText("Keep editing", { exact: true }).first();
  if ((await keepEditing.count()) === 0) fail('no "Keep editing" button after the prevented Back');
  else await keepEditing.click({ timeout: 5000 }).catch(() => fail('could not tap "Keep editing"'));
  await settle(page);
  // Back on the Class step after the prevented Back: Continue to the Hit Points step.
  await page.getByText("Continue", { exact: true }).first().click();
  await page.getByLabel("Roll hit points").first().waitFor({ state: "visible", timeout: 10000 });

  // Cancel path: a rolled Hit Points pick is made, then Cancel → Discard returns to the sheet with the
  // stored Character deep-equal to before the flow — not only at the old level.
  const beforeCancel = await readStoredCharacter(page, LU_ID);
  if (!beforeCancel) fail("the seeded character is not in storage before Cancel");
  await page.getByLabel("Roll hit points").first().click();
  await settle(page);
  await page.getByLabel("Cancel level up").first().click();
  await page.getByText("Discard changes?", { exact: true }).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => fail("Cancel did not ask \"Discard changes?\" before discarding the plan"));
  await page.getByText("Discard", { exact: true }).first().click();
  await settle(page);
  if (!page.url().includes(`/character/${LU_ID}`)) fail(`discard did not return to the sheet: ${page.url()}`);
  if (!(await waitForVisibleText(page, "Lvl 3")))
    fail("after discarding, the sheet does not show \"Lvl 3\": the plan was applied instead of discarded");
  const afterCancel = await readStoredCharacter(page, LU_ID);
  if (!afterCancel) fail("the seeded character vanished from storage after Cancel");
  else if (JSON.stringify(afterCancel) !== JSON.stringify(beforeCancel))
    fail("Cancel changed the stored character: the plan was not discarded whole (deep-equal comparison failed)");
  await maybeShot(page, join(SHOTS, `LevelUp-Cancelled-${width}.png`), meta);

  // Review path: average HP and a CON +2 ASI, then "Level up" applies the level and the picks together.
  await openLevelUp(page);
  await walkToReview(page, "average", fail);
  for (const needle of ["Ranger 3 → 4", "3 → 4", "CON +2"]) {
    if (!(await page.getByText(needle, { exact: true }).first().isVisible().catch(() => false))) fail(`Review does not list "${needle}"`);
  }
  if (!(await page.getByText(/\d+ → \d+/, { exact: false }).first().isVisible().catch(() => false))) fail("Review does not list the hit points before → after");
  if (!(await page.getByText(/Average \+\d+/).first().isVisible().catch(() => false))) fail("Review does not list the hit points method");
  await maybeShot(page, join(SHOTS, `LevelUp-Review-${width}.png`), meta);
  // Double-tap "Level up": the applying guard (and the stale-plan refusal behind it) must apply the plan
  // exactly once, so the stored character's total level rises by exactly 1.
  const totalLevelOf = (c) => (c?.classes ?? []).reduce((sum, cl) => sum + (cl.level ?? 0), 0);
  const storedBefore = await readStoredCharacter(page, LU_ID);
  const levelBefore = totalLevelOf(storedBefore);
  const levelUpBtn = page.getByText("Level up", { exact: true }).first();
  // A real double-tap, witnessed against the applying guard itself: both presses fire inside one
  // synchronous handler, so the second runs before React re-renders the button (React batches the
  // presses and flushes after the handler). The guard's own trace is read once that flush has run:
  // the button must read disabled. The level check below cannot tell the guard from the stale-plan
  // refusal behind it, so without this assertion the check passes even with the guard removed.
  const guardEngaged = await levelUpBtn.evaluate(async (el) => {
    const btn = el.closest("[tabindex]") ?? el;
    btn.click();
    btn.click();
    await new Promise((resolve) => setTimeout(resolve, 120));
    return btn.getAttribute("aria-disabled") === "true";
  });
  if (!guardEngaged) fail('"Level up" never read disabled after the double-tap: the applying guard did not engage');
  await settle(page);
  if (!page.url().includes(`/character/${LU_ID}`)) fail(`"Level up" did not return to the sheet: ${page.url()}`);
  if (!(await waitForVisibleText(page, "Lvl 4")))
    fail("after Review the sheet does not show \"Lvl 4\": the plan was not applied");
  const storedAfter = await readStoredCharacter(page, LU_ID);
  const levelAfter = totalLevelOf(storedAfter);
  if (levelAfter !== levelBefore + 1)
    fail(`a double-tapped "Level up" moved the stored level from ${levelBefore} to ${levelAfter}, expected exactly +1`);
  await maybeShot(page, join(SHOTS, `LevelUp-Applied-${width}.png`), meta);
  await closePage(page);
  return failures;
}

// A level 4 Sorcerer's level 5 plan: the Spells step learns the due spell, forgets Shield and replaces it with Magic
// Missile, and Review shows the replacement. The character is not applied, so the seed stays as it is.
async function checkLevelUpReplaceSpell(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px level-up replace a spell]`;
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

  await gotoApp(page, `${BASE}/levelup/${LEVEL_UP_SORCERER_ID}`);
  await page.getByLabel("Level up Sorcerer").first().click();
  await page.getByText("Continue", { exact: true }).first().click();
  await page.getByLabel("Average hit points").first().waitFor({ state: "visible", timeout: 10000 });
  await page.getByLabel("Average hit points").first().click();
  await settle(page);
  // The plan's Subclass step is pre-selected for the one offered subclass: continue past it to the Spells step.
  for (let i = 0; i < 4 && (await page.locator('[aria-label^="Learn "]').count()) === 0; i++) await continueFlow(page, fail);

  await learnDueSpells(page);
  await page.getByLabel("Forget Shield", { exact: true }).first().click().catch(() => fail("no \"Forget Shield\" row on the Spells step"));
  await settle(page);
  await page.getByLabel("Replace with Magic Missile", { exact: true }).first().click().catch(() => fail("no \"Replace with Magic Missile\" row after forgetting Shield"));
  await settle(page);
  await maybeShot(page, join(SHOTS, `LevelUp-ReplaceSpell-Spells-${width}.png`), meta);
  await continueFlow(page, fail);

  if (!(await waitForVisibleText(page, "Shield → Magic Missile"))) fail("Review does not show the \"Replace\" row \"Shield → Magic Missile\"");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 0) fail(`the page scrolls sideways by ${overflow}px`);
  await maybeShot(page, join(SHOTS, `LevelUp-ReplaceSpell-${width}.png`), meta);
  await closePage(page);
  return failures;
}

// After a level-up through the flow, the Spells tab still learns, forgets and swaps spells. In the
// integrated catalog the Aberrant Mind Sorcerer's subclass-granted spells carry the Swap control; the SRD
// Baseline has no swappable subclass, so there the Wizard plays learn and forget.
async function checkSpellsAfterLevelUp(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px spells after level-up]`;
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

  if (INTEGRATED) {
    await gotoApp(page, `${BASE}/levelup/${SORCERER_SWAP_ID}`);
    await page.getByLabel("Level up Sorcerer").first().click();
    await page.getByText("Continue", { exact: true }).first().click();
    await page.getByLabel("Roll hit points").first().waitFor({ state: "visible", timeout: 10000 });
    await walkToReview(page, "average", fail);
    await page.getByText("Level up", { exact: true }).first().click();
    await settle(page);
    if (!(await page.getByText("Lvl 2", { exact: true }).first().isVisible().catch(() => false)))
      fail("the sorcerer's level-up did not apply (the sheet does not show \"Lvl 2\")");
    // Spells tab: learn a spell through Add Spells.
    await page.getByText("Spells", { exact: true }).first().click();
    await settle(page);
    await page.getByText("Add Spells", { exact: true }).first().click();
    await page.waitForSelector('[role="dialog"]', { state: "visible", timeout: 10000 }).catch(() => fail("the Add Spells modal did not open"));
    await page.getByPlaceholder("Search Sorcerer spells...").fill("Sleep");
    await page.getByText("Add", { exact: true }).first().click();
    await settle(page);
    if (!(await page.getByText("Added", { exact: true }).first().isVisible().catch(() => false))) fail("learning a spell did not mark its row \"Added\"");
    await page.keyboard.press("Escape");
    await page.waitForSelector('[role="dialog"]', { state: "hidden", timeout: 10000 }).catch(() => fail("Escape did not close the Add Spells modal"));
    // Swap a subclass-granted spell.
    const swap = page.getByText("Swap", { exact: true }).first();
    if ((await swap.count()) === 0) fail("no Swap control on a subclass-granted spell after the level-up");
    else {
      await swap.click();
      await page.getByText("Swap Subclass Spell", { exact: true }).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => fail("the swap modal did not open"));
      await page.getByText("Select", { exact: true }).first().click();
      await settle(page);
      if (!(await page.getByText("Reset to Default", { exact: true }).first().isVisible().catch(() => false)))
        fail("swapping did not replace the subclass spell (no \"Reset to Default\")");
    }
    await maybeShot(page, join(SHOTS, `SpellsAfterLevelUp-swap-${width}.png`), meta);
  } else {
    await gotoApp(page, `${BASE}/levelup/${WIZARD_ID}`);
    await page.getByLabel("Level up Wizard").first().click();
    await page.getByText("Continue", { exact: true }).first().click();
    await page.getByLabel("Roll hit points").first().waitFor({ state: "visible", timeout: 10000 });
    await walkToReview(page, "average", fail);
    await page.getByText("Level up", { exact: true }).first().click();
    await settle(page);
    if (!(await page.getByText("Lvl 4", { exact: true }).first().isVisible().catch(() => false)))
      fail("the wizard's level-up did not apply (the sheet does not show \"Lvl 4\")");
    // Spells tab: learn, then forget, a spell.
    await page.getByText("Spells", { exact: true }).first().click();
    await settle(page);
    await page.getByText("Add Spells", { exact: true }).first().click();
    await page.waitForSelector('[role="dialog"]', { state: "visible", timeout: 10000 }).catch(() => fail("the Add Spells modal did not open"));
    await page.getByPlaceholder("Search Wizard spells...").fill("Charm Person");
    await page.getByText("Add", { exact: true }).first().click();
    await settle(page);
    await page.keyboard.press("Escape");
    await page.waitForSelector('[role="dialog"]', { state: "hidden", timeout: 10000 }).catch(() => fail("Escape did not close the Add Spells modal"));
    if (!(await page.getByLabel("Remove Charm Person").first().isVisible().catch(() => false)))
      fail("the learned spell \"Charm Person\" has no Remove control after the level-up");
    else {
      await page.getByLabel("Remove Charm Person").first().click();
      await settle(page);
      if (!(await assertAbsentFor(async () => (await page.getByLabel("Remove Charm Person").count()) > 0))) fail("forgetting did not remove \"Charm Person\"");
    }
    await maybeShot(page, join(SHOTS, `SpellsAfterLevelUp-learn-${width}.png`), meta);
  }
  await closePage(page);
  return failures;
}

export const checks = [
  { name: "Level-Up Flow HP roll logged", run: checkLevelUpHpRollLogged },
  { name: "Level-Up Flow HP state", run: checkLevelUpHpState },
  { name: "Level-Up Flow HP per class", run: checkLevelUpHpPerClass },
  { name: "Level-Up Flow feat replace", run: checkLevelUpFeatReplace },
  { name: "Level-Up Flow feat sub-choice chips", run: checkLevelUpFeatSubChoiceChips },
  { name: "Level-Up Flow HP modifier sign", run: checkLevelUpHpModifierSign },
  { name: "Level up hidden at level 20", run: checkLevelUpHiddenAtMaxLevel },
  { name: "Level-Up Flow cancel and review", run: checkLevelUpCancelAndReview },
  { name: "Spells after level-up", run: checkSpellsAfterLevelUp },
  // SRD only: the walk's Sorcerer 4 to 5 plan has the SRD Baseline's steps and counts.
  { name: "Level-Up Flow replace a spell", run: checkLevelUpReplaceSpell, shot: true, integrated: false },
];
