// The draft folder check: "New character" on Home creates its draft in the root, not in the Camp folder. The shared
// helpers are in scripts/lib/layout-support.mjs.

import { join } from "node:path";
import { playStep } from "../lib/web-steps.mjs";
import { BASE, SHOTS, closePage, gotoApp, maybeShot, restoreSeededCharacter, settle, shotFailed } from "../lib/layout-support.mjs";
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

// The character "Bo" of the seed (in "Trips"). Its id is the seed's TRIP_DIRECT_ID in scripts/lib/scenarios.mjs.
const BO_ID = "char_trip_direct";
const TRIPS_HEADER = "folder-header-folder_trips";
const CAMP_HEADER = "folder-header-folder_camp";

// Runs in the browser. True when the home entry `entryId` sits inside the folder section whose header has `headerId`.
// The stack can keep a hidden copy of the previous screen, so a test id is read from its rendered node.
function entryInsideFolder({ headerId, entryId }) {
  const rendered = (id) => [...document.querySelectorAll(`[data-testid="${id}"]`)].find((el) => el.getClientRects().length > 0) ?? null;
  const header = rendered(headerId);
  const entry = rendered(`home-entry-${entryId}`);
  return !!header && !!entry && header.parentElement.contains(entry);
}

// Runs in the browser. The window rectangle of the rendered node with test id `id`, or null.
function renderedRect(id) {
  const el = [...document.querySelectorAll(`[data-testid="${id}"]`)].find((e) => e.getClientRects().length > 0);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
}

// Runs in the browser. The border colour of a folder header, which the drop highlight changes.
function headerBorder(headerId) {
  const header = [...document.querySelectorAll(`[data-testid="${headerId}"]`)].find((el) => el.getClientRects().length > 0);
  return header ? getComputedStyle(header).borderTopColor : null;
}

// Real mouse: a press on the left of Bo's entry, a move to `point` in steps (the drag starts past the web
// threshold), and a pause so the list reads the pointer's last position. The caller releases the mouse.
async function pressBoAndMoveTo(page, point) {
  const box = await page.evaluate(renderedRect, `home-entry-${BO_ID}`);
  await page.mouse.move(box.x + 36, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(point.x, point.y, { steps: 12 });
  await page.waitForTimeout(150);
}

async function centreOf(page, testId) {
  const box = await page.evaluate(renderedRect, testId);
  return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null;
}

// Dragging Bo onto the "Camp" header moves her into Camp while the header is highlighted under the pointer. A
// release over Camp (her own folder) and over the search bar (not a header) changes nothing. The seeded copy is
// restored on every load of this page (restoreSeededCharacter), so the final reload leaves Bo in "Trips".
async function checkFolderDrag(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px folder drag]`;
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
  await restoreSeededCharacter(page, BO_ID);
  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  const shown = await page.locator(`[data-testid="${CAMP_HEADER}"]:visible`).waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false);
  if (!shown) {
    fail(`the home list shows no "Camp" header`);
    await closePage(page);
    return failures;
  }
  await settle(page);
  if (!(await page.evaluate(entryInsideFolder, { headerId: TRIPS_HEADER, entryId: BO_ID }))) {
    fail(`"Bo" is not in "Trips" before the drag`);
    await closePage(page);
    return failures;
  }

  const restBorder = await page.evaluate(headerBorder, CAMP_HEADER);
  await pressBoAndMoveTo(page, await centreOf(page, CAMP_HEADER));
  const hoverBorder = await page.evaluate(headerBorder, CAMP_HEADER);
  if (hoverBorder === restBorder) fail(`the "Camp" header is not highlighted while "Bo" is over it`);
  await maybeShot(page, join(SHOTS, `FolderDragHover-${width}.png`), meta);
  await page.mouse.up();
  await settle(page);
  await maybeShot(page, join(SHOTS, `FolderDragDropped-${width}.png`), meta);

  if (new URL(page.url()).pathname !== "/") fail(`the drop opened ${page.url()} instead of staying on Home`);
  if (!(await page.evaluate(entryInsideFolder, { headerId: CAMP_HEADER, entryId: BO_ID }))) fail(`"Bo" is not listed under "Camp" after the drop`);
  const campCount = await page.evaluate(folderBadgeCount, "Camp");
  if (campCount !== 1) fail(`"Camp" badge shows ${campCount}, expected 1 after the drop`);
  if (await page.evaluate(entryInsideFolder, { headerId: TRIPS_HEADER, entryId: BO_ID })) fail(`"Bo" is still listed under "Trips" after the drop`);

  // A release over her own folder, then over the search bar: nothing changes.
  await pressBoAndMoveTo(page, await centreOf(page, CAMP_HEADER));
  await page.mouse.up();
  await settle(page);
  // The top-left corner of the header bar: no folder header is there.
  await pressBoAndMoveTo(page, { x: 4, y: 4 });
  await page.mouse.up();
  await settle(page);
  if (!(await page.evaluate(entryInsideFolder, { headerId: CAMP_HEADER, entryId: BO_ID }))) fail(`a release over a refused target moved "Bo" out of "Camp"`);
  if ((await page.evaluate(folderBadgeCount, "Camp")) !== 1) fail(`a release over a refused target changed the "Camp" badge`);

  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  if (!(await page.evaluate(entryInsideFolder, { headerId: TRIPS_HEADER, entryId: BO_ID }))) fail(`"Bo" is not back in "Trips" after the check`);
  await closePage(page);
  return failures;
}

export const checks = [
  { name: "New character draft folder", run: checkDraftFolder },
  { name: "Nested folders on home", run: checkNestedFolders },
  { name: "Drag a character onto a folder", run: checkFolderDrag },
];
