// The draft folder check: "New character" on Home creates its draft in the root, not in the Camp folder. The shared
// helpers are in scripts/lib/layout-support.mjs.

import { join } from "node:path";
import { playStep } from "../lib/web-steps.mjs";
import { BASE, SHOTS, closePage, gotoApp, maybeShot, settle, shotFailed } from "../lib/layout-support.mjs";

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

export const checks = [
  { name: "New character draft folder", run: checkDraftFolder },
];
