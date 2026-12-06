// The draft folder check: "New character" on Home creates its draft in the root, not in the Camp folder. The shared
// helpers are in scripts/lib/layout-support.mjs.

import { join } from "node:path";
import { playStep } from "../lib/web-steps.mjs";
import { BASE, SHOTS, closePage, gotoApp, maybeShot, settle, shotFailed } from "../lib/layout-support.mjs";
import { BREAKPOINTS } from "../../src/hooks/responsiveLayout.ts";

// Runs in the browser. The count badge of the home folder section named `folder` (the digit beside the
// folder's label), or null when no such section is on the page.
function folderBadgeCount(folder) {
  const label = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim() === folder);
  for (let a = label?.parentElement; a; a = a.parentElement) {
    const badge = [...a.querySelectorAll("*")].find((e) => e.children.length === 0 && /^\d+$/.test(e.textContent.trim()));
    if (badge) return Number(badge.textContent.trim());
  }
  return null;
}

// "New character" on Home creates its draft in the root, outside any folder: after the tap the folder's
// count badge is unchanged and the new draft card lists at the root. The player moves it with the card's
// move-to-folder action.
async function checkDraftFolder(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px draft folder]`;
  let failures = 0;
  let failedShotTaken = false;
  const shotFailedOnce = () => {
    if (!failedShotTaken) {
      failedShotTaken = true;
      shotFailed(page, meta, width);
    }
  };
  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  // The folder list renders after the header: wait for the "Camp" folder itself before reading its badge.
  await page.getByText("Camp", { exact: true }).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
  const before = await page.evaluate(folderBadgeCount, "Camp");
  if (before === null) {
    console.log(`${prefix} the home list shows no "Camp" folder`);
    failures++;
    shotFailedOnce();
  }
  await playStep(page, { tap: { name: "home-header-add" } });
  const opened = await page
    .getByText("Choose Your Class:", { exact: true })
    .first()
    .waitFor({ state: "visible", timeout: 10000 })
    .then(() => true)
    .catch(() => false);
  if (!opened) {
    console.log(`${prefix} the new draft did not open the Creation Flow`);
    failures++;
    shotFailedOnce();
  }
  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  await page.getByText("Camp", { exact: true }).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
  await settle(page);
  await maybeShot(page, join(SHOTS, `DraftFolder-${width}.png`), meta);
  const after = await page.evaluate(folderBadgeCount, "Camp");
  if (before !== null && after !== before) {
    console.log(`${prefix} the "Camp" folder lists ${after} character(s) after "New character", expected ${before}: the draft landed in a folder instead of the root`);
    failures++;
    shotFailedOnce();
  }
  if (!(await page.getByText("Draft · Class", { exact: true }).first().isVisible())) {
    console.log(`${prefix} the new draft card "Draft · Class" is not listed on Home`);
    failures++;
    shotFailedOnce();
  }
  await closePage(page);
  return failures;
}

// The nested folders of the seed: "Trips" holds the character "Bo" and the subfolder "Day 1", which holds "Aria".
// Phones indent the subfolder by one step; the wide grid (768px and up) keeps it a full-width row. Subfolders
// come before the characters, and collapsing "Trips" hides everything inside it while its badge counts all of it.
async function checkNestedFolders(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px nested folders]`;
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
  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  const trips = page.getByRole("button", { name: "Toggle folder Trips", exact: true });
  const day1 = page.getByRole("button", { name: "Toggle folder Day 1", exact: true });
  const bo = page.getByText("Bo", { exact: true }).first();
  const shown = await trips.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false);
  if (!shown) {
    fail(`the home list shows no "Trips" folder`);
    await closePage(page);
    return failures;
  }
  await settle(page);
  await maybeShot(page, join(SHOTS, `NestedFolders-${width}.png`), meta);

  const tripsBox = await trips.boundingBox();
  const day1Box = await day1.boundingBox();
  const boBox = await bo.boundingBox();
  if (!day1Box || !tripsBox) {
    fail(`"Day 1" is not laid out inside "Trips"`);
  } else {
    const offset = day1Box.x - tripsBox.x;
    if (width >= BREAKPOINTS.tablet) {
      if (Math.abs(offset) > 1) fail(`"Day 1" starts ${Math.round(offset)}px inside "Trips" in the wide grid, expected a full-width row`);
    } else if (offset < 12 || offset > 28) {
      // The parent's content padding (8px) plus one indent step (12px) measured from the parent's header edge.
      fail(`"Day 1" starts ${Math.round(offset)}px inside "Trips", expected an indent of 12 to 28px`);
    }
    if (boBox && day1Box.y >= boBox.y) fail(`"Day 1" is not listed before the characters of "Trips"`);
  }

  const expanded = await page.evaluate(folderBadgeCount, "Trips");
  if (expanded !== 2) fail(`"Trips" badge shows ${expanded}, expected 2 (its character and the one in "Day 1")`);

  await trips.click();
  await settle(page);
  await maybeShot(page, join(SHOTS, `NestedFoldersCollapsed-${width}.png`), meta);
  const collapsed = await page.evaluate(folderBadgeCount, "Trips");
  if (collapsed !== 2) fail(`collapsed "Trips" badge shows ${collapsed}, expected 2`);
  if (await day1.isVisible()) fail(`collapsing "Trips" leaves "Day 1" visible`);
  if (await bo.isVisible()) fail(`collapsing "Trips" leaves its character visible`);
  await closePage(page);
  return failures;
}

export const checks = [
  { name: "New character draft folder", run: checkDraftFolder },
  { name: "Nested folders on home", run: checkNestedFolders },
];
