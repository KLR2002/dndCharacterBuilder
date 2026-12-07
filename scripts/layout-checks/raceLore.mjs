// The Journal tab's Lore & Biology card for a seeded Human (Elowen): each section title shows once, the card has no "#"
// and no "Overview" section. The shared helpers are in scripts/lib/layout-support.mjs.

import { join } from "node:path";
import { playStep } from "../lib/web-steps.mjs";
import { BASE, SHOTS, closePage, gotoApp, shotFailed } from "../lib/layout-support.mjs";
import { WIZARD_ID } from "../lib/scenarios.mjs";

const HUMAN_SECTIONS = ["Age", "Size", "Languages"];

// Runs in the browser. Counts the elements of the lore card whose whole text is each title, and reads the card's text.
function readLoreCard(titles) {
  const card = document.querySelector('[data-testid="race-lore-card"]');
  if (!card) return null;
  const counts = Object.fromEntries(
    titles.map((title) => [title, [...card.querySelectorAll("*")].filter((el) => el.children.length === 0 && el.textContent.trim() === title).length]),
  );
  return { counts, text: card.textContent };
}

async function checkRaceLoreCard(ctx, width, meta) {
  const prefix = `[${width}px race lore card]`;
  const page = await ctx.newPage();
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

  await gotoApp(page, `${BASE}/character/${WIZARD_ID}`);
  await playStep(page, { tap: { text: "Journal", exact: true } });
  await page.getByText(/Lore & Biology/).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => fail("the Journal tab shows no Lore & Biology card"));

  const lore = await page.evaluate(readLoreCard, HUMAN_SECTIONS);
  if (!lore) {
    fail('the Journal tab has no lore card (data-testid="race-lore-card")');
  } else {
    for (const title of HUMAN_SECTIONS) {
      const n = lore.counts[title];
      if (n !== 1) fail(`the lore card shows the "${title}" section ${n} time(s), expected once`);
    }
    if (lore.text.includes("#")) fail('the lore card shows a "#"');
    if (lore.text.includes("Overview")) fail('the lore card shows an "Overview" section');
    // The card shows its first three sections and an "Expand All" control for more, so a duplicate section would hide
    // behind the control. The Human has three sections and no control.
    if (lore.text.includes("Expand All")) fail('the lore card shows an "Expand All" control, so sections are hidden behind it');
    await page.locator('[data-testid="race-lore-card"]').screenshot({ path: join(SHOTS, `RaceLore-${width}.png`) });
  }

  await closePage(page);
  return failures;
}

export const checks = [{ name: "Race lore card", run: checkRaceLoreCard }];
