// The draft folder check: "New character" on Home creates its draft in the root, not in the Camp folder. The shared
// helpers are in scripts/lib/layout-support.mjs.

import { join } from "node:path";
import { playStep } from "../lib/web-steps.mjs";
import { BASE, SHOTS, buttonDisabled, closePage, gotoApp, maybeShot, newFinePointerContext, restoreSeededCharacter, settle, settleDialog, shotFailed } from "../lib/layout-support.mjs";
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
  await trips.click();
  await settle(page);
  await closePage(page);
  return failures;
}

// A pick-up on a touch pointer needs a hold first (the browser's touch pointer is coarse, so the gesture waits for a
// long press before it picks an entry up). The mouse helpers below hold this long after the press, then move.
const PICKUP_HOLD_MS = 500;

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

// Real mouse: a press on the left of Bo's entry, a hold, a move to `point` in steps, and a wait until the drag has
// begun. The caller releases the mouse. False when the drag did not begin.
async function pressBoAndMoveTo(page, point) {
  const box = await page.evaluate(renderedRect, `home-entry-${BO_ID}`);
  await page.mouse.move(box.x + 36, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(PICKUP_HOLD_MS);
  await page.mouse.move(point.x, point.y, { steps: 12 });
  return dragBegun(page);
}

// Waits until a drag is in progress: the Uncategorized zone is mounted for every drag. False when it never mounts.
async function dragBegun(page) {
  return (await pollProbe(page, renderedRect, UNCATEGORIZED_ZONE, (rect) => rect !== null)) !== null;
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
  if (!(await pressBoAndMoveTo(page, await centreOf(page, CAMP_HEADER)))) {
    fail("the drag did not begin");
    await closePage(page);
    return failures;
  }
  const hoverBorder = await pollProbe(page, headerBorder, CAMP_HEADER, (border) => border !== restBorder);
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

  // Over her own folder, "Bo" is already inside: the header is not highlighted, and a release there changes nothing.
  if (!(await pressBoAndMoveTo(page, await centreOf(page, CAMP_HEADER)))) {
    fail("the drag did not begin");
    await closePage(page);
    return failures;
  }
  await settle(page);
  if ((await page.evaluate(headerBorder, CAMP_HEADER)) !== restBorder) fail(`"Camp" is highlighted while "Bo", already in it, is over it`);
  await page.mouse.up();
  await settle(page);

  // The top-left corner of the header bar: no folder header is there, so a release there changes nothing.
  if (!(await pressBoAndMoveTo(page, { x: 4, y: 4 }))) {
    fail("the drag did not begin");
    await closePage(page);
    return failures;
  }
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

const UNCATEGORIZED_ZONE = "uncategorized-drop-zone";

// Runs in the browser. True when a dialog or an alert is on screen.
function messageShown() {
  return [...document.querySelectorAll('[role="dialog"], [role="alert"]')].some((el) => el.getClientRects().length > 0);
}

// Real mouse: the grip of a folder header is the left of its toggle, which a press picks the header up by.
async function headerGrip(page, headerId, name) {
  const box = await page
    .locator(`[data-testid="${headerId}"]:visible`)
    .getByRole("button", { name: `Toggle folder ${name}`, exact: true })
    .boundingBox();
  return box ? { x: box.x + 16, y: box.y + box.height / 2 } : null;
}

// Real mouse: a press on the grip of the header `headerId`, a short move that starts the drag, then a move in steps to
// the centre of the rendered node `targetId`. The target is read after the drag has begun, because the Uncategorized
// zone then shifts the list. The caller releases the mouse. Returns "ok", or why it stopped: "no grip", "no drag"
// (the drag did not begin) or "no target".
async function pressHeaderAndMoveTo(page, headerId, name, targetId) {
  const grip = await headerGrip(page, headerId, name);
  if (!grip) return "no grip";
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  await page.waitForTimeout(PICKUP_HOLD_MS);
  await page.mouse.move(grip.x, grip.y + 10, { steps: 4 });
  if (!(await dragBegun(page))) return "no drag";
  const target = await centreOf(page, targetId);
  if (!target) return "no target";
  await page.mouse.move(target.x, target.y, { steps: 12 });
  return "ok";
}

// The ids of the targets whose border is not `rest`: the drop highlight.
async function highlightedAmong(page, ids, rest) {
  const lit = [];
  for (const id of ids) {
    if ((await page.evaluate(headerBorder, id)) !== rest) lit.push(id);
  }
  return lit;
}

// A folder dragged onto another folder, the Uncategorized zone, and refused drops, on the seed's
// "Trips" (holding "Bo" and "Day 1") and the empty "Camp". "Trips" goes into "Camp", back to the top level through the
// zone, and a "Trips" created inside "Camp" through the UI makes "Camp" a clash for "Trips": its own header, "Day 1" and
// "Camp" are then refused and highlight nothing. The clash folder is deleted again at the end.
async function checkFolderDragOnto(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px folder onto folder]`;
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
  if ((await page.evaluate(renderedRect, UNCATEGORIZED_ZONE)) !== null) fail(`the Uncategorized zone shows with no drag in progress`);
  const restBorder = await page.evaluate(headerBorder, CAMP_HEADER);

  // "Trips" onto "Camp". The zone shows during the drag and is gone after it.
  const picked = await pressHeaderAndMoveTo(page, TRIPS_HEADER, "Trips", CAMP_HEADER);
  if (picked !== "ok") fail(picked === "no drag" ? "the drag did not begin" : `"Trips" could not be picked up`);
  if ((await page.evaluate(renderedRect, UNCATEGORIZED_ZONE)) === null) fail(`the Uncategorized zone does not show during a folder drag`);
  if ((await pollProbe(page, headerBorder, CAMP_HEADER, (border) => border !== restBorder)) === restBorder) fail(`"Camp" is not highlighted while "Trips" is over it`);
  await maybeShot(page, join(SHOTS, `FolderOntoFolderDrag-${width}.png`), meta);
  await page.mouse.up();
  await settle(page);
  if ((await page.evaluate(renderedRect, UNCATEGORIZED_ZONE)) !== null) fail(`the Uncategorized zone is still shown after the drag`);
  if (!(await page.evaluate(sectionHolds, { headerId: CAMP_HEADER, innerId: TRIPS_HEADER }))) {
    fail(`"Trips" is not inside "Camp" after the drop`);
  } else {
    const camp = await page.evaluate(renderedRect, CAMP_HEADER);
    const trips = await page.evaluate(renderedRect, TRIPS_HEADER);
    if (camp && trips && width < BREAKPOINTS.tablet) {
      const offset = trips.x - camp.x;
      if (offset < 12 || offset > 28) fail(`"Trips" starts ${Math.round(offset)}px inside "Camp", expected an indent of 12 to 28px`);
    }
  }
  if (!(await page.evaluate(sectionHolds, { headerId: TRIPS_HEADER, innerId: DAY1_HEADER }))) fail(`"Day 1" left "Trips" in the drop`);
  if (!(await page.evaluate(entryInsideFolder, { headerId: TRIPS_HEADER, entryId: BO_ID }))) fail(`"Bo" left "Trips" in the drop`);

  // "Trips" inside "Camp" dropped on the Uncategorized zone is top-level again.
  const pickedInCamp = await pressHeaderAndMoveTo(page, TRIPS_HEADER, "Trips", UNCATEGORIZED_ZONE);
  if (pickedInCamp !== "ok") fail(pickedInCamp === "no drag" ? "the drag did not begin" : `"Trips" could not be picked up inside "Camp"`);
  if ((await pollProbe(page, headerBorder, UNCATEGORIZED_ZONE, (border) => border !== restBorder)) === restBorder) fail(`the Uncategorized zone is not highlighted while "Trips" is over it`);
  await page.mouse.up();
  await settle(page);
  if ((await page.evaluate(renderedRect, UNCATEGORIZED_ZONE)) !== null) fail(`the Uncategorized zone is still shown after the drop onto it`);
  if (await page.evaluate(sectionHolds, { headerId: CAMP_HEADER, innerId: TRIPS_HEADER })) fail(`"Trips" is still inside "Camp" after the drop onto Uncategorized`);
  if (!(await page.evaluate(sectionHolds, { headerId: TRIPS_HEADER, innerId: DAY1_HEADER }))) fail(`"Day 1" is not inside "Trips" after the drop onto Uncategorized`);

  // A "Trips" created inside "Camp" through New subfolder makes "Camp" a clash for "Trips".
  await page.getByRole("button", { name: "Folder actions Camp", exact: true }).click();
  await page.getByRole("button", { name: "New subfolder", exact: true }).click();
  const nameInput = page.getByPlaceholder("e.g. Curse of Strahd, One-Shots");
  await nameInput.waitFor({ state: "visible", timeout: 10000 });
  await nameInput.fill("Trips");
  await settleDialog(page);
  await page.locator('[role="dialog"]').getByText("Create", { exact: true }).click();
  await settle(page);

  const refused = [
    { label: "its own header", targetId: TRIPS_HEADER },
    { label: "its subfolder", targetId: DAY1_HEADER },
    { label: "Camp, where it would clash", targetId: CAMP_HEADER },
  ];
  for (const { label, targetId } of refused) {
    const pickedForDrop = await pressHeaderAndMoveTo(page, TRIPS_HEADER, "Trips", targetId);
    if (pickedForDrop !== "ok") {
      fail(pickedForDrop === "no drag" ? "the drag did not begin" : `"Trips" could not be picked up for the drop over ${label}`);
      continue;
    }
    await settle(page);
    const lit = await highlightedAmong(page, [TRIPS_HEADER, DAY1_HEADER, CAMP_HEADER, UNCATEGORIZED_ZONE], restBorder);
    if (lit.length > 0) fail(`dragging "Trips" over ${label} highlights ${lit.join(", ")}`);
    await page.mouse.up();
    await settle(page);
    if (await page.evaluate(messageShown)) fail(`a refused drop over ${label} shows a message or dialog`);
    if (await page.evaluate(sectionHolds, { headerId: CAMP_HEADER, innerId: TRIPS_HEADER })) fail(`a refused drop over ${label} moved "Trips" into "Camp"`);
    if (!(await page.evaluate(sectionHolds, { headerId: TRIPS_HEADER, innerId: DAY1_HEADER }))) fail(`a refused drop over ${label} moved "Day 1" out of "Trips"`);
    if (!(await page.evaluate(entryInsideFolder, { headerId: TRIPS_HEADER, entryId: BO_ID }))) fail(`a refused drop over ${label} moved "Bo" out of "Trips"`);
  }

  // Delete the "Trips" created inside "Camp" through its own menu; the browser asks to confirm.
  const camp = page.locator(`[data-testid="${CAMP_HEADER}"]:visible`).locator("xpath=..");
  page.once("dialog", (dialog) => dialog.accept());
  await camp.getByRole("button", { name: "Folder actions Trips", exact: true }).click();
  await page.getByRole("button", { name: "Delete folder Trips", exact: true }).click();
  await settle(page);
  if ((await camp.locator('[data-testid^="folder-header-"]:visible').count()) !== 1) fail(`"Camp" still holds a subfolder after its "Trips" was deleted`);

  // A character drag shows the zone too, whatever Uncategorized holds.
  await pressBoAndMoveTo(page, { x: 4, y: 4 });
  if ((await page.evaluate(renderedRect, UNCATEGORIZED_ZONE)) === null) fail(`the Uncategorized zone does not show during a character drag`);
  await page.mouse.up();
  await settle(page);
  if ((await page.evaluate(renderedRect, UNCATEGORIZED_ZONE)) !== null) fail(`the Uncategorized zone is still shown after a character drag`);
  if (!(await page.evaluate(entryInsideFolder, { headerId: TRIPS_HEADER, entryId: BO_ID }))) fail(`a release over the corner moved "Bo" out of "Trips"`);

  await gotoApp(page, `${BASE}/`);
  await page.locator(`[data-testid="${TRIPS_HEADER}"]:visible`).waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
  if (await page.evaluate(sectionHolds, { headerId: CAMP_HEADER, innerId: TRIPS_HEADER })) fail(`"Trips" is inside "Camp" after the check`);
  if (!(await page.evaluate(entryInsideFolder, { headerId: TRIPS_HEADER, entryId: BO_ID }))) fail(`"Bo" is not back in "Trips" after the check`);
  await closePage(page);
  return failures;
}

// Runs in the browser. True when the rendered folder section of `headerId` holds the toggle labelled `label`.
function toggleInsideFolder({ headerId, label }) {
  const rendered = (id) => [...document.querySelectorAll(`[data-testid="${id}"]`)].find((el) => el.getClientRects().length > 0) ?? null;
  const header = rendered(headerId);
  const toggle = [...document.querySelectorAll(`[aria-label="Toggle folder ${label}"]`)].find((el) => el.getClientRects().length > 0);
  return !!header && !!toggle && header.parentElement.contains(toggle);
}

// The "⋯" menu of the nested "Trips" folder: "Trips" is collapsed first, so the expansion is visible. "New subfolder"
// opens an empty name dialog; confirm is disabled for an empty name and for "Day 1" (Trips already holds it), where
// the taken line shows. "Day 2" creates the subfolder inside "Trips" and expands it. The created folder is deleted
// again through its own menu, so later checks see the seed's folders.
async function checkFolderMenu(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px folder menu]`;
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
  const trips = page.getByRole("button", { name: "Toggle folder Trips", exact: true });
  const createButton = () => page.locator('[role="dialog"]').getByText("Create", { exact: true });

  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  if (!(await trips.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false))) {
    fail(`the home list shows no "Trips" folder`);
    await closePage(page);
    return failures;
  }
  await settle(page);
  await trips.click();
  await settle(page);
  if (await page.evaluate(entryInsideFolder, { headerId: TRIPS_HEADER, entryId: BO_ID })) fail(`collapsing "Trips" did not hide "Bo"`);

  await page.getByRole("button", { name: "Folder actions Trips", exact: true }).click();
  const newSubfolder = page.getByRole("button", { name: "New subfolder", exact: true });
  if (!(await newSubfolder.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false))) {
    fail(`the "Folder actions Trips" menu does not list "New subfolder"`);
    await closePage(page);
    return failures;
  }
  await settleDialog(page);
  await maybeShot(page, join(SHOTS, `FolderMenu-${width}.png`), meta);

  await newSubfolder.click();
  const nameInput = page.getByPlaceholder("e.g. Curse of Strahd, One-Shots");
  if (!(await nameInput.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false))) {
    fail(`"New subfolder" did not open the name dialog`);
    await closePage(page);
    return failures;
  }
  await settleDialog(page);
  const menuOpen = await page.evaluate(() => [...document.querySelectorAll('[data-testid="modal-sheet"]')].some((sheet) => sheet.getClientRects().length > 0 && sheet.innerText.includes("Delete")));
  if (menuOpen) fail(`the "Folder actions Trips" menu is still open behind the name dialog`);
  if ((await nameInput.inputValue()) !== "") fail(`the "New subfolder" name input does not start empty`);
  if ((await page.evaluate(buttonDisabled, "Create")).disabled !== true) fail(`"Create" is enabled for an empty name`);

  const taken = page.getByText("A folder with this name is already here.", { exact: true });
  await nameInput.fill("Day 1");
  if (!(await taken.waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false))) fail(`no taken-name line for "Day 1" inside "Trips"`);
  if ((await page.evaluate(buttonDisabled, "Create")).disabled !== true) fail(`"Create" is enabled for "Day 1", a name "Trips" already holds`);
  await maybeShot(page, join(SHOTS, `FolderNameDialogTaken-${width}.png`), meta);

  await nameInput.fill("Day 2");
  await settleDialog(page);
  if (await taken.isVisible()) fail(`the taken-name line stays for "Day 2"`);
  if ((await page.evaluate(buttonDisabled, "Create")).disabled !== false) fail(`"Create" is disabled for "Day 2"`);
  await maybeShot(page, join(SHOTS, `FolderNameDialog-${width}.png`), meta);
  await createButton().click();
  await settle(page);

  const day2 = page.getByRole("button", { name: "Toggle folder Day 2", exact: true });
  if (!(await day2.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false))) {
    fail(`"Day 2" is not listed after "Create"`);
  } else {
    if (!(await page.evaluate(toggleInsideFolder, { headerId: TRIPS_HEADER, label: "Day 2" }))) fail(`"Day 2" is not inside "Trips"`);
    if (!(await page.evaluate(entryInsideFolder, { headerId: TRIPS_HEADER, entryId: BO_ID }))) fail(`"Trips" is not expanded after "Day 2" was created`);
    const tripsBox = await trips.boundingBox();
    const day2Box = await day2.boundingBox();
    if (tripsBox && day2Box && width < BREAKPOINTS.tablet) {
      const offset = day2Box.x - tripsBox.x;
      if (offset < 12 || offset > 28) fail(`"Day 2" starts ${Math.round(offset)}px inside "Trips", expected an indent of 12 to 28px`);
    }
  }

  // Remove "Day 2" again through its own menu; the browser asks to confirm the delete.
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Folder actions Day 2", exact: true }).click();
  await page.getByRole("button", { name: "Delete folder Day 2", exact: true }).click();
  await settle(page);
  if (await day2.isVisible()) fail(`"Day 2" is still listed after its menu's Delete`);
  await closePage(page);
  return failures;
}

// Runs in the browser. The confirm button of the open dialog, found by its exact label: `disabled` is null when
// the dialog has no such button.
function dialogButtonState(label) {
  const dialog = document.querySelector('[role="dialog"]');
  const text = [...(dialog?.querySelectorAll("*") ?? [])].find((e) => e.children.length === 0 && e.textContent.trim() === label);
  const target = text?.closest("[tabindex]");
  if (!target) return { disabled: null };
  return { disabled: target.getAttribute("aria-disabled") === "true" };
}

// Runs in the browser. The text of the visible home element with the test id `id`, or "".
function visibleText(id) {
  const el = [...document.querySelectorAll(`[data-testid="${id}"]`)].find((e) => e.getClientRects().length > 0);
  return el?.innerText ?? "";
}

// The "⋯" menu of the seeded top-level folder "Camp" offers Rename. The dialog opens filled with "Camp"; confirm is
// disabled for an empty name and for "Trips" (a sibling of "Camp" in the seed), where the taken line shows; "Camp Two"
// renames the folder and the header follows. The folder is renamed back to "Camp" through the same UI at the end,
// because the seeded browser state is shared by the other folder checks at this width.
async function checkFolderRename(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px folder rename]`;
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
  const nameInput = page.getByPlaceholder("e.g. Curse of Strahd, One-Shots");
  const confirmButton = () => page.evaluate(dialogButtonState, "Rename");
  const taken = page.getByText("A folder with this name is already here.", { exact: true });

  const renameFolderTo = async (fromName, toName) => {
    await page.getByRole("button", { name: `Folder actions ${fromName}`, exact: true }).click();
    await page.getByRole("button", { name: "Rename", exact: true }).click();
    await nameInput.waitFor({ state: "visible", timeout: 10000 });
    await settleDialog(page);
    await nameInput.fill(toName);
    await settleDialog(page);
    await page.locator('[role="dialog"]').getByText("Rename", { exact: true }).click();
    await settle(page);
  };

  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  const camp = page.getByRole("button", { name: "Folder actions Camp", exact: true });
  if (!(await camp.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false))) {
    fail(`the home list shows no "Camp" folder`);
    await closePage(page);
    return failures;
  }
  await settle(page);
  await camp.click();
  const rename = page.getByRole("button", { name: "Rename", exact: true });
  if (!(await rename.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false))) {
    fail(`the "Folder actions Camp" menu does not list "Rename"`);
    await closePage(page);
    return failures;
  }
  await rename.click();
  if (!(await nameInput.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false))) {
    fail(`"Rename" did not open the name dialog`);
    await closePage(page);
    return failures;
  }
  await settleDialog(page);
  if ((await nameInput.inputValue()) !== "Camp") fail(`the rename input does not start with "Camp"`);

  // Escape with the name untouched closes the dialog without asking to discard.
  const discardShown = (timeout = 2000) => page.getByText("Discard changes?", { exact: true }).first().waitFor({ state: "visible", timeout }).then(() => true, () => false);
  await page.keyboard.press("Escape");
  await settleDialog(page);
  if (await discardShown(500)) {
    fail(`Escape on an untouched rename asked "Discard changes?"`);
    await page.getByText("Discard", { exact: true }).first().click({ timeout: 5000 }).catch(() => {});
  }
  if (!(await nameInput.waitFor({ state: "hidden", timeout: 5000 }).then(() => true, () => false))) fail(`Escape did not close the untouched rename dialog`);

  // Once the name differs from the saved one, Escape asks; "Discard" closes the dialog.
  await camp.click();
  await rename.click();
  await nameInput.waitFor({ state: "visible", timeout: 10000 });
  await settleDialog(page);
  await nameInput.fill("Camp Three");
  await settleDialog(page);
  await page.keyboard.press("Escape");
  await settleDialog(page);
  if (!(await discardShown())) fail(`Escape after typing a new name did not ask "Discard changes?"`);
  await page.getByText("Discard", { exact: true }).first().click({ timeout: 5000 }).catch(() => fail(`no "Discard" button to close the edited rename`));
  if (!(await nameInput.waitFor({ state: "hidden", timeout: 5000 }).then(() => true, () => false))) fail(`"Discard" did not close the edited rename dialog`);

  await camp.click();
  await rename.click();
  await nameInput.waitFor({ state: "visible", timeout: 10000 });
  await settleDialog(page);
  await nameInput.fill("");
  await settleDialog(page);
  if ((await confirmButton()).disabled !== true) fail(`"Rename" is enabled for an empty name`);

  await nameInput.fill("Trips");
  if (!(await taken.waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false))) fail(`no taken-name line for "Trips", a sibling of "Camp"`);
  if ((await confirmButton()).disabled !== true) fail(`"Rename" is enabled for "Trips", a name a sibling holds`);
  await maybeShot(page, join(SHOTS, `FolderRenameTaken-${width}.png`), meta);

  await nameInput.fill("Camp Two");
  await settleDialog(page);
  if (await taken.isVisible()) fail(`the taken-name line stays for "Camp Two"`);
  if ((await confirmButton()).disabled !== false) fail(`"Rename" is disabled for "Camp Two"`);
  await maybeShot(page, join(SHOTS, `FolderRename-${width}.png`), meta);
  await page.locator('[role="dialog"]').getByText("Rename", { exact: true }).click();
  await settle(page);

  const header = () => page.evaluate(visibleText, CAMP_HEADER);
  if (!(await page.getByText("Camp Two", { exact: true }).first().waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false))) {
    fail(`the header does not read "Camp Two" after the rename`);
  } else if (!(await header()).includes("Camp Two")) {
    fail(`the "Camp" header does not read "Camp Two" after the rename`);
  }

  // Restore the seeded name through the same UI.
  if (await page.getByRole("button", { name: "Folder actions Camp Two", exact: true }).count()) {
    await renameFolderTo("Camp Two", "Camp");
  }
  if (!(await page.getByText("Camp", { exact: true }).first().waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false))) {
    fail(`"Camp" was not restored after the rename check`);
  }
  await closePage(page);
  return failures;
}

// The delete of a nested folder: "Camp" (seeded, top-level) gets a subfolder "Inner" holding "Deep", both made
// through the folder menu. Deleting "Inner" asks for the destination "Camp" and leaves "Deep" one level up; "Deep"
// is then deleted the same way, so the seeded "Camp" is left as found.
async function checkFolderDelete(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px folder delete]`;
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
  const dialogs = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    dialog.accept();
  });
  const nameInput = page.getByPlaceholder("e.g. Curse of Strahd, One-Shots");
  const createSubfolder = async (parentName, name) => {
    await page.getByRole("button", { name: `Folder actions ${parentName}`, exact: true }).click();
    await page.getByRole("button", { name: "New subfolder", exact: true }).click();
    await nameInput.waitFor({ state: "visible", timeout: 10000 });
    await settleDialog(page);
    await nameInput.fill(name);
    await settleDialog(page);
    await page.locator('[role="dialog"]').getByText("Create", { exact: true }).click();
    await settle(page);
  };
  const deleteFolderNamed = async (name) => {
    await page.getByRole("button", { name: `Folder actions ${name}`, exact: true }).click();
    await page.getByRole("button", { name: `Delete folder ${name}`, exact: true }).click();
    await settle(page);
  };
  const lastDialog = () => dialogs[dialogs.length - 1];

  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  const camp = page.getByRole("button", { name: "Folder actions Camp", exact: true });
  if (!(await camp.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false))) {
    fail(`the home list shows no "Camp" folder`);
    await closePage(page);
    return failures;
  }
  await settle(page);

  await createSubfolder("Camp", "Inner");
  await createSubfolder("Inner", "Deep");
  const inner = page.getByRole("button", { name: "Toggle folder Inner", exact: true });
  const deep = page.getByRole("button", { name: "Toggle folder Deep", exact: true });
  if (!(await deep.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false))) {
    fail(`"Deep" is not listed after it was created inside "Inner"`);
    await closePage(page);
    return failures;
  }
  await maybeShot(page, join(SHOTS, `FolderDeleteBefore-${width}.png`), meta);

  await deleteFolderNamed("Inner");
  const innerMessage = 'Delete folder "Inner"? Everything inside moves to Camp.';
  if (dialogs.length !== 1 || lastDialog() !== innerMessage) {
    fail(`deleting "Inner" asked "${lastDialog() ?? ""}", expected "${innerMessage}"`);
  }
  if (await inner.isVisible()) fail(`"Inner" is still listed after its delete`);
  if (!(await deep.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false))) {
    fail(`"Deep" is not listed one level up after "Inner" was deleted`);
  }
  await maybeShot(page, join(SHOTS, `FolderDeleteAfter-${width}.png`), meta);

  await deleteFolderNamed("Deep");
  const deepMessage = 'Delete folder "Deep"? Everything inside moves to Camp.';
  if (lastDialog() !== deepMessage) fail(`deleting "Deep" asked "${lastDialog() ?? ""}", expected "${deepMessage}"`);
  if (await deep.isVisible()) fail(`"Deep" is still listed after its delete`);
  await closePage(page);
  return failures;
}

// "Trips" collapses, the collapse is still there after a reload, and expanding it again is remembered too. The
// check ends with "Trips" expanded, as the seed has it.
async function checkFolderCollapse(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px folder collapse]`;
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
  const trips = page.getByRole("button", { name: "Toggle folder Trips", exact: true });
  const day1 = page.getByRole("button", { name: "Toggle folder Day 1", exact: true });
  const bo = page.getByText("Bo", { exact: true }).first();
  const loadHome = async () => {
    await gotoApp(page, `${BASE}/`);
    await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
    return trips.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false);
  };
  const contentsShown = async () => (await day1.isVisible()) || (await bo.isVisible());

  if (!(await loadHome())) {
    fail(`the home list shows no "Trips" folder`);
    await closePage(page);
    return failures;
  }
  await settle(page);
  if (!(await contentsShown())) fail(`"Trips" starts with its contents hidden, expected the seed's expanded state`);

  await trips.click();
  await settle(page);
  if (await contentsShown()) fail(`collapsing "Trips" leaves its contents visible`);

  await loadHome();
  await settle(page);
  if (await contentsShown()) fail(`"Trips" is expanded again after a reload, expected it collapsed`);

  await trips.click();
  await settle(page);
  if (!(await contentsShown())) fail(`expanding "Trips" hides its contents`);

  await loadHome();
  await settle(page);
  if (!(await contentsShown())) fail(`"Trips" is collapsed again after a reload, expected it expanded`);
  await closePage(page);
  return failures;
}

// The search on Home: "aria" shows "Trips", "Day 1" and "Aria" expanded and hides "Camp". "Trips" is collapsed first,
// so the expansion during the query is visible and the saved state is what clearing the search brings back. A query
// that matches nothing shows no folder. The check ends with "Trips" expanded, as the seed has it.
async function checkFolderSearch(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px folder search]`;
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
  const trips = page.getByRole("button", { name: "Toggle folder Trips", exact: true });
  const day1 = page.getByRole("button", { name: "Toggle folder Day 1", exact: true });
  const camp = page.getByRole("button", { name: "Toggle folder Camp", exact: true });
  const aria = page.getByText("Aria", { exact: true }).first();
  const search = page.getByPlaceholder("Search by name, race, or class...");

  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  if (!(await trips.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false))) {
    fail(`the home list shows no "Trips" folder`);
    await closePage(page);
    return failures;
  }
  await settle(page);

  await trips.click();
  await settle(page);
  if (await day1.isVisible()) fail(`collapsing "Trips" leaves "Day 1" visible`);

  await search.fill("aria");
  await settle(page);
  if (!(await trips.isVisible())) fail(`"Trips" is hidden while "aria" is searched, but it holds "Aria"`);
  if (!(await day1.isVisible())) fail(`"Day 1" is hidden while "aria" is searched, but it holds "Aria"`);
  if (!(await aria.isVisible())) fail(`"Aria" is hidden while "aria" is searched`);
  if (await camp.isVisible()) fail(`"Camp" is listed while "aria" is searched, but it holds no match`);

  // A header tap during a search writes nothing: "Trips" stays open for the search and keeps its saved state.
  await trips.click();
  await settle(page);
  if (!(await day1.isVisible())) fail(`tapping "Trips" during a search closed it`);

  await search.fill("zzzz");
  await settle(page);
  if (await trips.isVisible() || (await camp.isVisible()) || (await day1.isVisible())) {
    fail(`a query that matches nothing still lists a folder`);
  }

  await search.fill("");
  await settle(page);
  if (!(await camp.isVisible())) fail(`"Camp" is not listed again after the search is cleared`);
  if (!(await trips.isVisible())) fail(`"Trips" is not listed again after the search is cleared`);
  if (await day1.isVisible()) fail(`"Trips" is expanded after the search is cleared, expected its saved collapsed state`);

  await trips.click();
  await settle(page);
  if (!(await day1.isVisible())) fail(`expanding "Trips" again hides "Day 1"`);
  await closePage(page);
  return failures;
}

// A top-level folder deleted from the header dialog: its confirmation names Uncategorized as the place its contents
// go, and the folder is gone once the delete is accepted. The check leaves no folder behind.
async function checkTopLevelFolderDelete(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px top-level folder delete]`;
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
  const dialogs = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    dialog.accept();
  });
  const temp = page.getByRole("button", { name: "Folder actions Temp", exact: true });

  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  await settle(page);
  await playStep(page, { tap: { name: "home-header-folder" } });
  await page.getByPlaceholder("e.g. Curse of Strahd, One-Shots").waitFor({ state: "visible", timeout: 10000 });
  await settleDialog(page);
  await page.getByPlaceholder("e.g. Curse of Strahd, One-Shots").fill("Temp");
  await settleDialog(page);
  await page.locator('[role="dialog"]').getByText("Create Folder", { exact: true }).click();
  await settle(page);
  if (!(await temp.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false))) {
    fail(`no "Temp" folder was listed after it was created`);
    await closePage(page);
    return failures;
  }

  await temp.click();
  await page.getByRole("button", { name: 'Delete folder Temp', exact: true }).click();
  await settle(page);
  const message = 'Delete folder "Temp"? Everything inside moves to Uncategorized.';
  if (dialogs.length !== 1 || dialogs[0] !== message) {
    fail(`deleting "Temp" asked "${dialogs[dialogs.length - 1] ?? ""}", expected "${message}"`);
  }
  if (await temp.isVisible()) fail(`"Temp" is still listed after its delete`);
  await closePage(page);
  return failures;
}

const DAY1_HEADER = "folder-header-folder_day1";

// Runs in the browser. The rows of the open move dialog whose names are in `names`, in order: the name, its left
// edge, whether it is disabled, its opacity (a clash is dimmed), and whether it shows a check mark (the icon, the
// name and the mark are three text leaves; a plain row has two).
function moveDialogRows(names) {
  const dialog = document.querySelector('[role="dialog"]');
  if (!dialog) return null;
  return [...dialog.querySelectorAll('[role="button"][aria-label]')]
    .filter((row) => names.includes(row.getAttribute("aria-label")))
    .map((row) => {
      const name = row.getAttribute("aria-label");
      const leaves = [...row.querySelectorAll("*")].filter((e) => e.children.length === 0 && e.textContent.trim() !== "");
      const label = leaves.find((e) => e.textContent.trim() === name);
      return {
        name,
        left: label ? label.getBoundingClientRect().left : null,
        disabled: row.getAttribute("aria-disabled") === "true",
        opacity: Number(getComputedStyle(row).opacity),
        current: leaves.length > 2,
      };
    });
}

// The move dialog for a character ("Bo", in "Trips") and for a folder. Characters: Uncategorized first, the
// folders below it with "Day 1" indented under "Trips", the current place marked and not tappable; a free row
// moves the character. Folders: "Trips" is moved through its menu, with "Trips" and "Day 1" left out, "Camp"
// greyed (its own "Trips" clashes) and Uncategorized marked. "Day 1" moves to "Camp" and back through its menu.
// A "Trips" is created inside "Camp" for the clash and deleted again at the end, so the seed is left as found.
async function checkFolderMove(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px folder move]`;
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
  const check = (ok, msg) => {
    if (!ok) fail(msg);
    return ok;
  };
  page.on("dialog", (dialog) => dialog.accept());
  const moveDialog = page.locator('[role="dialog"]');
  const rowNames = ["Uncategorized", "Camp", "Trips", "Day 1"];
  const rowsOpen = () => page.evaluate(moveDialogRows, rowNames);
  const rowButton = (name) => moveDialog.getByRole("button", { name, exact: true });
  const shown = (locator) => locator.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false);
  const names = (rows) => (rows ?? []).map((row) => row.name);
  const sameNames = (rows, expected) => JSON.stringify(names(rows)) === JSON.stringify(expected);
  const moveFolderFrom = async (menuButton) => {
    await menuButton.click();
    await page.getByRole("button", { name: "Move to…", exact: true }).click();
    await settleDialog(page);
  };

  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  const bo = page.getByRole("button", { name: "Move Bo to folder", exact: true });
  if (!(await shown(bo))) {
    await page.getByRole("button", { name: "Toggle folder Trips", exact: true }).click();
    await settle(page);
  }
  if (!(await shown(bo))) {
    fail(`the home list shows no move button for "Bo"`);
    await closePage(page);
    return failures;
  }
  await settle(page);

  // A character: its dialog, then moved to "Camp" and back to "Trips".
  await bo.click();
  await settleDialog(page);
  if (check(await shown(moveDialog.getByText("Move Bo to Folder", { exact: true })), `the move dialog for "Bo" has no "Move Bo to Folder" title`)) {
    const rows = await rowsOpen();
    if (check(sameNames(rows, ["Uncategorized", "Camp", "Trips", "Day 1"]), `the character's rows are ${JSON.stringify(names(rows))}, expected Uncategorized, Camp, Trips, Day 1`)) {
      check(rows[0].current === false && rows[0].disabled === false, `Uncategorized is not a free row for "Bo"`);
      check(rows[2].current && rows[2].disabled, `"Trips", the place "Bo" is in, is not marked current and untappable`);
      check(rows.filter((row) => row.current).length === 1, `more than one place is marked current for "Bo"`);
      check(!rows[1].disabled && !rows[3].disabled, `"Camp" or "Day 1" is untappable for "Bo"`);
      check(rows[3].left > rows[2].left, `"Day 1" is not indented under "Trips"`);
      check(rows[0].left === rows[2].left, `Uncategorized and "Trips" do not start at the same edge`);
    }
    await maybeShot(page, join(SHOTS, `FolderMoveCharacter-${width}.png`), meta);
    await rowButton("Camp").click();
    await settle(page);
    check(await page.evaluate(entryInsideFolder, { headerId: CAMP_HEADER, entryId: BO_ID }), `"Bo" is not inside "Camp" after the move`);
    await bo.click();
    await settleDialog(page);
    await rowButton("Trips").click();
    await settle(page);
    check(await page.evaluate(entryInsideFolder, { headerId: TRIPS_HEADER, entryId: BO_ID }), `"Bo" is not back inside "Trips"`);
  } else {
    await moveDialog.getByText("Cancel", { exact: true }).click();
  }
  await settle(page);

  // A folder: "Camp" gets its own "Trips", so moving the top-level "Trips" into "Camp" clashes.
  const campMenu = page.getByRole("button", { name: "Folder actions Camp", exact: true });
  await campMenu.click();
  await page.getByRole("button", { name: "New subfolder", exact: true }).click();
  const nameInput = page.getByPlaceholder("e.g. Curse of Strahd, One-Shots");
  await nameInput.waitFor({ state: "visible", timeout: 10000 });
  await settleDialog(page);
  await nameInput.fill("Trips");
  await settleDialog(page);
  await moveDialog.getByText("Create", { exact: true }).click();
  await settle(page);

  const topTripsHeader = page.locator(`[data-testid="${TRIPS_HEADER}"]`);
  await moveFolderFrom(topTripsHeader.getByRole("button", { name: "Folder actions Trips", exact: true }));
  if (check(await shown(moveDialog.getByText("Move folder Trips", { exact: true })), `the folder move dialog has no "Move folder Trips" title`)) {
    const rows = await rowsOpen();
    if (check(sameNames(rows, ["Uncategorized", "Camp", "Trips"]), `the folder's rows are ${JSON.stringify(names(rows))}, expected Uncategorized, Camp, and the Trips inside Camp only`)) {
      check(rows[0].current && rows[0].disabled, `Uncategorized is not marked current and untappable for "Trips"`);
      check(rows[1].disabled && rows[1].opacity < 1, `"Camp" is not greyed out for the clashing "Trips"`);
      check(rows[2].left > rows[0].left, `the "Trips" row is not the one inside "Camp"`);
    }
    await maybeShot(page, join(SHOTS, `FolderMoveFolder-${width}.png`), meta);
    await moveDialog.getByText("Cancel", { exact: true }).click();
  }
  await settle(page);

  // "Day 1" moves into "Camp" and back into the top-level "Trips" through its menu.
  await moveFolderFrom(page.getByRole("button", { name: "Folder actions Day 1", exact: true }));
  await rowButton("Camp").click();
  await settle(page);
  const campBox = await page.locator(`[data-testid="folder-header-folder_camp"]`).boundingBox();
  const day1Box = await page.locator(`[data-testid="${DAY1_HEADER}"]`).boundingBox();
  const tripsBox = await topTripsHeader.boundingBox();
  if (campBox && day1Box && tripsBox) {
    check(day1Box.y > campBox.y && day1Box.y < tripsBox.y, `"Day 1" is not listed under "Camp" after its move`);
  } else {
    fail(`"Day 1" or "Camp" is not on the page after its move`);
  }

  await moveFolderFrom(page.getByRole("button", { name: "Folder actions Day 1", exact: true }));
  const backRows = await rowsOpen();
  if (check(sameNames(backRows, ["Uncategorized", "Camp", "Trips", "Trips"]), `"Day 1"'s rows are ${JSON.stringify(names(backRows))}`)) {
    check(backRows[1].current && backRows[1].disabled, `"Camp", the place "Day 1" is in, is not marked current`);
    check(backRows[3].left === backRows[0].left, `the top-level "Trips" row is not at the top level`);
    await moveDialog.getByRole("button", { name: "Trips", exact: true }).last().click();
    await settle(page);
  }
  const day1Back = await page.locator(`[data-testid="${DAY1_HEADER}"]`).boundingBox();
  const tripsBack = await topTripsHeader.boundingBox();
  if (day1Back && tripsBack) {
    check(day1Back.y > tripsBack.y, `"Day 1" is not back under "Trips"`);
  }

  // Delete the "Trips" created inside "Camp": the one listed above the top-level "Trips".
  const tripsMenus = page.getByRole("button", { name: "Folder actions Trips", exact: true });
  let nestedIndex = -1;
  const topY = tripsBack?.y ?? Infinity;
  for (let i = 0; i < (await tripsMenus.count()); i += 1) {
    const box = await tripsMenus.nth(i).boundingBox();
    if (box && box.y < topY) nestedIndex = i;
  }
  if (check(nestedIndex !== -1, `the "Trips" created inside "Camp" is not on the page`)) {
    await tripsMenus.nth(nestedIndex).click();
    await page.getByRole("button", { name: "Delete folder Trips", exact: true }).click();
    await settle(page);
  }
  check((await tripsMenus.count()) === 1, `the "Trips" created inside "Camp" was not deleted`);

  await closePage(page);
  return failures;
}

const ARIA_ID = "char_trip_day1";
const HOME_ENTRY_ARIA = `home-entry-${ARIA_ID}`;
const HOME_ENTRY_BO = `home-entry-${BO_ID}`;

// Runs in the browser. The test id of the rendered folder header whose text contains `name`, or null.
function folderHeaderId(name) {
  const header = [...document.querySelectorAll('[data-testid^="folder-header-"]')].find(
    (el) => el.getClientRects().length > 0 && el.innerText.includes(name),
  );
  return header ? header.dataset.testid : null;
}

// Runs in the browser. The number of rendered folder headers on the page.
function renderedFolderHeaderCount() {
  return [...document.querySelectorAll('[data-testid^="folder-header-"]')].filter((el) => el.getClientRects().length > 0).length;
}

// Runs in the browser. True when the rendered node `innerId` sits inside the folder section whose header has `headerId`.
function sectionHolds({ headerId, innerId }) {
  const rendered = (id) => [...document.querySelectorAll(`[data-testid="${id}"]`)].find((el) => el.getClientRects().length > 0) ?? null;
  const header = rendered(headerId);
  const inner = rendered(innerId);
  return !!header && !!inner && header.parentElement.contains(inner);
}

// The move dialog's "New folder" row for a character ("Bo") and for a folder ("Day 1"). Tapping the row closes the
// move dialog and opens the name dialog for a top-level folder. The name dialog starts empty; "Camp" is taken in
// Uncategorized (confirm stays disabled with the taken line); "Moved here" creates the folder, moves the item into it
// and closes both dialogs. The character moves back to "Trips" and the folder "Moved here" is deleted (its contents
// go to Uncategorized). A second run opens the row for "Bo" and cancels: nothing is created. "Day 1" is moved to a
// new top-level "Hoisted" with Aria inside it, then back to "Trips", and "Hoisted" is deleted.
async function checkNewFolderFromMove(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px new folder from move]`;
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
  const check = (ok, msg) => {
    if (!ok) fail(msg);
    return ok;
  };
  page.on("dialog", (dialog) => dialog.accept());
  const moveDialog = page.locator('[role="dialog"]');
  const nameInput = page.getByPlaceholder("e.g. Curse of Strahd, One-Shots");
  const shown = (locator) => locator.waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false);
  const hidden = (locator) => locator.waitFor({ state: "hidden", timeout: 10000 }).then(() => true, () => false);
  const createDisabled = () => page.evaluate(dialogButtonState, "Create").then((state) => state.disabled === true);
  const campX = async () => (await page.evaluate(renderedRect, CAMP_HEADER))?.x ?? null;
  const sameEdge = (a, b) => a !== null && b !== null && Math.abs(a - b) < 1;

  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  const bo = page.getByRole("button", { name: "Move Bo to folder", exact: true });
  if (!(await shown(bo))) {
    await page.getByRole("button", { name: "Toggle folder Trips", exact: true }).click();
    await settle(page);
  }
  if (!(await shown(bo))) {
    fail(`the home list shows no move button for "Bo"`);
    await closePage(page);
    return failures;
  }
  await settle(page);

  // A character: "New folder" with a clashing name first, then a free one.
  await bo.click();
  await settleDialog(page);
  await moveDialog.getByRole("button", { name: "New folder", exact: true }).click();
  await settleDialog(page);
  if (check(await shown(nameInput), `the "New folder" row did not open the name dialog`)) {
    check((await nameInput.inputValue()) === "", `the new folder name input does not start empty`);
    check(await createDisabled(), `"Create" is enabled for an empty name`);
    await nameInput.fill("Camp");
    await settleDialog(page);
    check(await shown(page.getByText("A folder with this name is already here.", { exact: true })), `"Camp" is not refused as taken in Uncategorized`);
    check(await createDisabled(), `"Create" is enabled for the taken name "Camp"`);
    await nameInput.fill("Moved here");
    await settleDialog(page);
    check(!(await createDisabled()), `"Create" is disabled for the free name "Moved here"`);
    await maybeShot(page, join(SHOTS, `FolderNewFolderName-${width}.png`), meta);
    await moveDialog.getByText("Create", { exact: true }).click();
    await settle(page);
    check(await hidden(nameInput), `the name dialog is still open after "Create"`);
    check(await hidden(page.getByText("Move Bo to Folder", { exact: true })), `the move dialog is still open after "New folder"`);
    const movedHeader = await page.evaluate(folderHeaderId, "Moved here");
    if (check(movedHeader !== null, `no folder "Moved here" is on the page`)) {
      check(await page.evaluate(sectionHolds, { headerId: movedHeader, innerId: HOME_ENTRY_BO }), `"Bo" is not inside "Moved here"`);
      check(sameEdge(await page.evaluate(renderedRect, movedHeader).then((r) => r?.x ?? null), await campX()), `"Moved here" is not a top-level folder`);
    }
    check(!(await page.evaluate(sectionHolds, { headerId: TRIPS_HEADER, innerId: HOME_ENTRY_BO })), `"Bo" is still inside "Trips"`);

    // Restore: "Bo" back to "Trips", then "Moved here" deleted.
    await bo.click();
    await settleDialog(page);
    await moveDialog.getByRole("button", { name: "Trips", exact: true }).click();
    await settle(page);
    check(await page.evaluate(sectionHolds, { headerId: TRIPS_HEADER, innerId: HOME_ENTRY_BO }), `"Bo" is not back inside "Trips"`);
    await page.getByRole("button", { name: "Folder actions Moved here", exact: true }).click();
    await page.getByRole("button", { name: "Delete folder Moved here", exact: true }).click();
    await settle(page);
    check((await page.evaluate(folderHeaderId, "Moved here")) === null, `"Moved here" was not deleted`);
  }
  await settle(page);

  // A folder: "Day 1" through its menu, "New folder" named "Hoisted".
  await page.getByRole("button", { name: "Folder actions Day 1", exact: true }).click();
  await page.getByRole("button", { name: "Move to…", exact: true }).click();
  await settleDialog(page);
  if (check(await shown(moveDialog.getByText("Move folder Day 1", { exact: true })), `the folder move dialog has no "Move folder Day 1" title`)) {
    await moveDialog.getByRole("button", { name: "New folder", exact: true }).click();
    await settleDialog(page);
    await nameInput.fill("Hoisted");
    await settleDialog(page);
    await moveDialog.getByText("Create", { exact: true }).click();
    await settle(page);
    const hoisted = await page.evaluate(folderHeaderId, "Hoisted");
    if (check(hoisted !== null, `no folder "Hoisted" is on the page`)) {
      check(await page.evaluate(sectionHolds, { headerId: hoisted, innerId: DAY1_HEADER }), `"Day 1" is not inside "Hoisted"`);
      check(await page.evaluate(sectionHolds, { headerId: hoisted, innerId: HOME_ENTRY_ARIA }), `"Aria" is not inside "Hoisted"`);
      check(sameEdge(await page.evaluate(renderedRect, hoisted).then((r) => r?.x ?? null), await campX()), `"Hoisted" is not a top-level folder`);
    }
    check(!(await page.evaluate(sectionHolds, { headerId: TRIPS_HEADER, innerId: DAY1_HEADER })), `"Day 1" is still inside "Trips"`);
  }
  await settle(page);

  // Cancel: "Bo" opens the name dialog from the row and Cancel creates nothing.
  const beforeCancel = await page.evaluate(renderedFolderHeaderCount);
  await bo.click();
  await settleDialog(page);
  await moveDialog.getByRole("button", { name: "New folder", exact: true }).click();
  await settleDialog(page);
  if (check(await shown(nameInput), `the cancel path's name dialog did not open`)) {
    await moveDialog.getByText("Cancel", { exact: true }).click();
    await settle(page);
    check(await hidden(nameInput), `the name dialog did not close on Cancel`);
    check((await page.evaluate(renderedFolderHeaderCount)) === beforeCancel, `Cancel changed the number of folders`);
    check(await page.evaluate(sectionHolds, { headerId: TRIPS_HEADER, innerId: HOME_ENTRY_BO }), `"Bo" left "Trips" after Cancel`);
  }
  await settle(page);

  // Restore: "Day 1" back to "Trips", then "Hoisted" deleted (it is empty by then).
  await page.getByRole("button", { name: "Folder actions Day 1", exact: true }).click();
  await page.getByRole("button", { name: "Move to…", exact: true }).click();
  await settleDialog(page);
  await moveDialog.getByRole("button", { name: "Trips", exact: true }).click();
  await settle(page);
  check(await page.evaluate(sectionHolds, { headerId: TRIPS_HEADER, innerId: DAY1_HEADER }), `"Day 1" is not back inside "Trips"`);
  await page.getByRole("button", { name: "Folder actions Hoisted", exact: true }).click();
  await page.getByRole("button", { name: "Delete folder Hoisted", exact: true }).click();
  await settle(page);
  check((await page.evaluate(folderHeaderId, "Hoisted")) === null, `"Hoisted" was not deleted`);

  await closePage(page);
  return failures;
}

const HOVER_SHORT_MS = 300;
const AUTOSCROLL_HOLD_MS = 1000;
const AUTOSCROLL_WAIT_MS = 4000;

// Runs in the browser. Whether the folder section under the header `headerId` shows its content: the header and the
// content are the section's two children, and the content is not rendered while the folder is collapsed.
function folderShowsContent(headerId) {
  const header = [...document.querySelectorAll(`[data-testid="${headerId}"]`)].find((el) => el.getClientRects().length > 0);
  return !!header && header.parentElement.children.length > 1;
}

// Runs in the browser. The id of the first rendered Home entry, which is the first uncategorized character while
// "Trips" is collapsed, or null.
function firstVisibleEntryId() {
  const el = [...document.querySelectorAll('[data-testid^="home-entry-"]')].find((e) => e.getClientRects().length > 0);
  return el ? el.dataset.testid.slice("home-entry-".length) : null;
}

// Runs in the browser. The header test id of the folder that holds the home entry `entryId`, or null when the
// entry is not inside a folder (Uncategorized).
function holdingHeaderOf(entryId) {
  const entry = [...document.querySelectorAll(`[data-testid="home-entry-${entryId}"]`)].find((e) => e.getClientRects().length > 0);
  for (let el = entry?.parentElement ?? null; el; el = el.parentElement) {
    const header = [...el.children].find((child) => child.dataset.testid?.startsWith("folder-header-"));
    if (header) return header.dataset.testid;
  }
  return null;
}

// Runs in the browser. The scroll offset of the Home list: the nearest scrollable ancestor of the search bar.
function listScrollTop() {
  const bar = [...document.querySelectorAll('[data-testid="home-search-bar"]')].find((e) => e.getClientRects().length > 0);
  for (let el = bar?.parentElement ?? null; el; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 1 && /(auto|scroll|hidden)/.test(getComputedStyle(el).overflowY)) return el.scrollTop;
  }
  return null;
}

// Real mouse: a press on the left of the rendered node `testId`, a hold (a coarse pointer needs one), then a move in
// steps to `point`. The caller holds or releases the mouse.
async function pressAndMoveTo(page, testId, point) {
  const box = await page.evaluate(renderedRect, testId);
  if (!box) return false;
  await page.mouse.move(box.x + 36, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(PICKUP_HOLD_MS);
  await page.mouse.move(point.x, point.y, { steps: 12 });
  return true;
}

// The first uncategorized character is held over "Trips" (collapsed first) until "Trips" expands, and
// it stays expanded after a release away from the headers. A second collapsed folder, "Camp", is passed over for
// HOVER_SHORT_MS only: it stays collapsed. Both collapsed states are restored at the end.
async function checkFolderHoverExpand(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px folder hover]`;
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
  const shown = await page.locator(`[data-testid="${TRIPS_HEADER}"]:visible`).waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false);
  if (!shown) {
    fail(`the home list shows no "Trips" header`);
    await closePage(page);
    return failures;
  }
  await settle(page);
  const trips = page.getByRole("button", { name: "Toggle folder Trips", exact: true });
  const camp = page.getByRole("button", { name: "Toggle folder Camp", exact: true });

  await trips.click();
  await settle(page);
  if (await page.evaluate(folderShowsContent, TRIPS_HEADER)) fail(`"Trips" did not collapse`);
  const uncategorizedId = await page.evaluate(firstVisibleEntryId);
  if (uncategorizedId === null || (await page.evaluate(holdingHeaderOf, uncategorizedId)) !== null) {
    fail(`no uncategorized character is on the list to drag`);
  } else {
    if (!(await pressAndMoveTo(page, `home-entry-${uncategorizedId}`, await centreOf(page, TRIPS_HEADER)))) fail(`the uncategorized character cannot be picked up`);
    // The header expands once the pointer has rested on it for HOVER_EXPAND_MS (700 ms): poll for it rather than wait a fixed time.
    if (!(await pollProbe(page, folderShowsContent, TRIPS_HEADER, (shown) => shown))) fail(`"Trips" did not expand with the pointer resting on its header`);
    if (!(await page.evaluate(folderShowsContent, DAY1_HEADER))) fail(`"Day 1" is not visible inside "Trips" while the drag is held`);
    await maybeShot(page, join(SHOTS, `FolderHoverExpanded-${width}.png`), meta);
    await page.mouse.move(4, 4, { steps: 4 });
    await page.mouse.up();
    await settle(page);
    if (!(await page.evaluate(folderShowsContent, TRIPS_HEADER))) fail(`"Trips" collapsed again after a release away from the headers`);
    if ((await page.evaluate(holdingHeaderOf, uncategorizedId)) !== null) fail(`the character moved on a release away from the headers`);
  }

  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  await settle(page);
  if (!(await page.evaluate(folderShowsContent, TRIPS_HEADER))) fail(`"Trips" did not stay expanded after a reload`);

  await camp.click();
  await settle(page);
  if (await page.evaluate(folderShowsContent, CAMP_HEADER)) fail(`"Camp" did not collapse`);
  const passedId = await page.evaluate(firstVisibleEntryId);
  const passedHeld = passedId === null ? null : await page.evaluate(holdingHeaderOf, passedId);
  if (passedId !== null && (await pressAndMoveTo(page, `home-entry-${passedId}`, await centreOf(page, CAMP_HEADER)))) {
    await page.waitForTimeout(HOVER_SHORT_MS);
    await page.mouse.move(4, 4, { steps: 4 });
    await page.waitForTimeout(AUTOSCROLL_HOLD_MS);
    await page.mouse.up();
    await settle(page);
    if (await page.evaluate(folderShowsContent, CAMP_HEADER)) fail(`"Camp" expanded after the pointer left its header within ${HOVER_SHORT_MS} ms`);
    if ((await page.evaluate(holdingHeaderOf, passedId)) !== passedHeld) fail(`the character moved on a release away from the headers`);
  } else {
    fail(`no character could be picked up for the short pass over "Camp"`);
  }

  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  await settle(page);
  if (!(await page.evaluate(folderShowsContent, CAMP_HEADER))) {
    await camp.click();
    await settle(page);
  }
  if (!(await page.evaluate(folderShowsContent, TRIPS_HEADER))) fail(`"Trips" is not expanded after the check`);
  await closePage(page);
  return failures;
}

// The list scrolls while a drag is held near its bottom edge (down) and its top edge (up), and not when the pointer
// is released away from the headers. A character is picked up and held; the list offset is read before and after.
async function checkFolderAutoScroll(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px folder autoscroll]`;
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
  await page.locator(`[data-testid="${TRIPS_HEADER}"]:visible`).waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
  await settle(page);

  const entryId = await page.evaluate(firstVisibleEntryId);
  const before = await page.evaluate(listScrollTop);
  if (entryId === null || before === null) {
    fail(`the home list has no character to hold or no scrollable list`);
    await closePage(page);
    return failures;
  }
  const entry = await page.evaluate(renderedRect, `home-entry-${entryId}`);
  const viewport = page.viewportSize();
  const column = { x: entry.x + entry.width / 2, y: entry.y + entry.height / 2 };
  const heldBefore = await page.evaluate(holdingHeaderOf, entryId);

  // The pointer stays held at each edge while the offset is polled: the scroll continues only while it is held, and a
  // loaded machine can delay the first scroll tick past any fixed wait.
  await pressAndMoveTo(page, `home-entry-${entryId}`, { x: column.x, y: viewport.height - 20 });
  const down = await pollProbe(page, listScrollTop, null, (offset) => offset !== null && offset > before, AUTOSCROLL_WAIT_MS);
  await maybeShot(page, join(SHOTS, `FolderAutoScrollDown-${width}.png`), meta);
  if (down === null || down <= before) fail(`the list did not scroll down with the pointer at the bottom edge (offset ${before} to ${down})`);

  await page.mouse.move(column.x, 4, { steps: 12 });
  const up = await pollProbe(page, listScrollTop, null, (offset) => offset !== null && down !== null && offset < down, AUTOSCROLL_WAIT_MS);
  if (up === null || down === null || up >= down) fail(`the list did not scroll up with the pointer at the top edge (offset ${down} to ${up})`);

  // The release at the top edge is over the header bar only once the list has stopped at its top. A release while
  // the list is still partway down can land on a header the list has scrolled under the edge, so wait for it.
  for (let i = 0; i < 20 && (await page.evaluate(listScrollTop)) > 0; i++) await page.waitForTimeout(100);
  await page.mouse.up();
  await settle(page);
  const heldAfter = await page.evaluate(holdingHeaderOf, entryId);
  if (heldAfter !== heldBefore) fail(`the character moved on a release away from the headers (${heldBefore} to ${heldAfter})`);
  await closePage(page);
  return failures;
}

// Runs in the browser. The viewport of the Home list (the nearest scrollable ancestor of the search bar) with its
// window edges and offset, or null.
function listViewport() {
  const bar = [...document.querySelectorAll('[data-testid="home-search-bar"]')].find((e) => e.getClientRects().length > 0);
  for (let el = bar?.parentElement ?? null; el; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 1 && /(auto|scroll|hidden)/.test(getComputedStyle(el).overflowY)) {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, scrollTop: el.scrollTop };
    }
  }
  return null;
}

// Polls a browser probe until `done` accepts its value, up to `timeout` ms. Returns the last value read.
async function pollProbe(page, probe, arg, done, timeout = 3000) {
  const end = Date.now() + timeout;
  let value = await page.evaluate(probe, arg);
  while (!done(value) && Date.now() < end) {
    await page.waitForTimeout(100);
    value = await page.evaluate(probe, arg);
  }
  return value;
}

// The Uncategorized zone is pinned over the list while a drag autoscrolls. "Bo" is held in a list scrolled down, the
// pointer moves to the top edge until the list reaches its top, then it moves onto the zone and releases: "Bo" must
// end in Uncategorized. Each scroll tick moves the list, so the zone's target rectangle must stay where it is drawn.
async function checkUncategorizedDropAfterAutoScroll(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px folder uncategorized after scroll]`;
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
  await page.locator(`[data-testid="${TRIPS_HEADER}"]:visible`).waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
  await settle(page);
  if (!(await page.evaluate(entryInsideFolder, { headerId: TRIPS_HEADER, entryId: BO_ID }))) {
    fail(`"Bo" is not in "Trips" before the drag`);
    await closePage(page);
    return failures;
  }

  // Wheel the list down until the list is scrolled and "Bo" is on screen inside it.
  const view = await page.evaluate(listViewport);
  if (!view) {
    fail(`the home list is not scrollable`);
    await closePage(page);
    return failures;
  }
  await page.mouse.move((view.left + view.right) / 2, (view.top + view.bottom) / 2);
  let box = null;
  let scrolled = null;
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(150);
    box = await page.evaluate(renderedRect, `home-entry-${BO_ID}`);
    scrolled = await page.evaluate(listViewport);
    if (scrolled && scrolled.scrollTop > 0 && box && box.y >= scrolled.top && box.y + box.height <= scrolled.bottom) break;
  }
  if (!scrolled || scrolled.scrollTop <= 0 || !box || box.y < scrolled.top || box.y + box.height > scrolled.bottom) {
    fail(`"Bo" cannot be held on screen with the list scrolled down (offset ${scrolled?.scrollTop ?? null})`);
    await closePage(page);
    return failures;
  }

  // Press "Bo" and move it past the drag threshold, then to the top edge of the list.
  await page.mouse.move(box.x + 36, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(PICKUP_HOLD_MS);
  await page.mouse.move(box.x + 36, box.y + box.height / 2 + 10, { steps: 4 });
  if (!(await dragBegun(page))) {
    fail("the drag did not begin");
    await closePage(page);
    return failures;
  }
  await page.mouse.move(box.x + 36, scrolled.top + 30, { steps: 12 });
  const top = await pollProbe(page, listScrollTop, null, (offset) => offset === 0);
  if (top !== 0) fail(`the list did not scroll to its top with the pointer at the top edge (offset ${top})`);

  // The zone is pinned over the top of the list: the pointer moves onto it, then releases.
  const zone = await centreOf(page, UNCATEGORIZED_ZONE);
  if (!zone) {
    fail(`the Uncategorized zone does not show during the drag`);
  } else {
    await page.mouse.move(zone.x, zone.y, { steps: 12 });
    await settle(page);
  }
  await page.mouse.up();
  await settle(page);
  if (!(await page.evaluate(renderedRect, `home-entry-${BO_ID}`))) fail(`"Bo" is not listed after the release`);
  else if ((await page.evaluate(holdingHeaderOf, BO_ID)) !== null) fail(`"Bo" did not move to Uncategorized after the release on the zone`);

  await gotoApp(page, `${BASE}/`);
  await closePage(page);
  return failures;
}

// Runs in the browser. The first Home entry whose rectangle lies inside the list viewport `view`, or null.
function rowInsideList(view) {
  const entry = [...document.querySelectorAll('[data-testid^="home-entry-"]')].find((e) => {
    if (e.getClientRects().length === 0) return false;
    const r = e.getBoundingClientRect();
    return r.top >= view.top + 8 && r.bottom <= view.bottom - 8;
  });
  if (!entry) return null;
  const r = entry.getBoundingClientRect();
  return { id: entry.dataset.testid.slice("home-entry-".length), x: r.x, y: r.y, width: r.width, height: r.height };
}

// The touch pointer of the run's contexts: a swipe up on a character row scrolls the Home list and picks nothing up,
// and a hold of TOUCH_HOLD_MS on a row without a move picks it up (the Uncategorized zone mounts). Touches go over
// CDP; the release of the hold is a release without a move, so the character stays where it was.
const TOUCH_SWIPE_PX = 200;
const TOUCH_HOLD_MS = 600;

async function checkFolderTouchScroll(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px folder touch]`;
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
  const shown = await page.locator(`[data-testid="${TRIPS_HEADER}"]:visible`).waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false);
  if (!shown) {
    fail(`the home list shows no "Trips" header`);
    await closePage(page);
    return failures;
  }
  await settle(page);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });

  const view = await page.evaluate(listViewport);
  const row = view ? await page.evaluate(rowInsideList, view) : null;
  const before = await page.evaluate(listScrollTop);
  if (!row || before === null) {
    fail("the home list has no character row to swipe on, or no scrollable list");
    await closePage(page);
    return failures;
  }
  const holderBefore = await page.evaluate(holdingHeaderOf, row.id);

  // A swipe up from the row: the list scrolls, and the row's character stays in its folder.
  const from = { x: row.x + row.width / 2, y: row.y + row.height / 2 };
  await touch("touchStart", [from]);
  for (let i = 1; i <= 12; i++) {
    await touch("touchMove", [{ x: from.x, y: from.y - (TOUCH_SWIPE_PX * i) / 12 }]);
    await page.waitForTimeout(16);
  }
  await touch("touchEnd", []);
  const after = await pollProbe(page, listScrollTop, null, (offset) => offset !== null && before !== null && offset > before);
  if (after === null || after <= before) fail(`the home list did not scroll under a touch swipe (offset ${before} to ${after})`);
  if ((await page.evaluate(renderedRect, UNCATEGORIZED_ZONE)) !== null) fail("a touch swipe picked a character up: the Uncategorized zone shows");
  if ((await page.evaluate(holdingHeaderOf, row.id)) !== holderBefore) fail(`a touch swipe moved "${row.id}" to another folder`);
  await maybeShot(page, join(SHOTS, `FolderTouchSwipe-${width}.png`), meta);

  // A hold on a row that is still inside the list: the drag begins, and a release without a move changes nothing.
  const held = await page.evaluate(rowInsideList, view);
  if (!held) {
    fail("no character row is inside the list to hold after the swipe");
  } else {
    const heldBefore = await page.evaluate(holdingHeaderOf, held.id);
    const at = { x: held.x + held.width / 2, y: held.y + held.height / 2 };
    await touch("touchStart", [at]);
    await page.waitForTimeout(TOUCH_HOLD_MS);
    if (!(await dragBegun(page))) fail(`a hold of ${TOUCH_HOLD_MS} ms on a character row did not begin a drag`);
    await maybeShot(page, join(SHOTS, `FolderTouchHold-${width}.png`), meta);
    await touch("touchEnd", []);
    await settle(page);
    if ((await page.evaluate(holdingHeaderOf, held.id)) !== heldBefore) fail(`a release without a move changed the folder of "${held.id}"`);
  }

  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  await closePage(page);
  return failures;
}

// A mouse press and a move with no hold: the fine pointer of a desktop browser picks a character up on a short move,
// and a release on a folder header moves it there. The check runs in its own context without touch, so the page
// reports a fine pointer; that context is closed at the end, and the run's touch contexts are not used.
async function checkFolderDragWithMouse(ctx, width, meta) {
  const fineCtx = await newFinePointerContext(ctx.browser(), width);
  const page = await fineCtx.newPage();
  const prefix = `[${width}px folder mouse drag]`;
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
  try {
    await gotoApp(page, `${BASE}/`);
    await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
    const fine = await page.evaluate(() => matchMedia("(pointer: fine)").matches);
    if (!fine) {
      fail(`this context does not report a fine pointer, so the mouse branch would not run`);
      return failures;
    }
    const shown = await page.locator(`[data-testid="${CAMP_HEADER}"]:visible`).waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false);
    if (!shown) {
      fail(`the home list shows no "Camp" header`);
      return failures;
    }
    await settle(page);
    if (!(await page.evaluate(entryInsideFolder, { headerId: TRIPS_HEADER, entryId: BO_ID }))) {
      fail(`"Bo" is not in "Trips" before the drag`);
      return failures;
    }

    const restBorder = await page.evaluate(headerBorder, CAMP_HEADER);
    const box = await page.evaluate(renderedRect, `home-entry-${BO_ID}`);
    const target = await centreOf(page, CAMP_HEADER);
    await page.mouse.move(box.x + 36, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 12 });
    if (!(await dragBegun(page))) {
      fail("the drag did not begin");
      return failures;
    }
    const hoverBorder = await pollProbe(page, headerBorder, CAMP_HEADER, (border) => border !== restBorder);
    if (hoverBorder === restBorder) fail(`the "Camp" header is not highlighted while "Bo" is over it`);
    await maybeShot(page, join(SHOTS, `FolderMouseDragHover-${width}.png`), meta);
    await page.mouse.up();
    await settle(page);
    if (!(await page.evaluate(entryInsideFolder, { headerId: CAMP_HEADER, entryId: BO_ID }))) fail(`"Bo" is not listed under "Camp" after the mouse drop`);
    if (await page.evaluate(entryInsideFolder, { headerId: TRIPS_HEADER, entryId: BO_ID })) fail(`"Bo" is still listed under "Trips" after the mouse drop`);
    return failures;
  } finally {
    await closePage(page);
    await fineCtx.close();
  }
}

// Runs in the browser. For each visible folder header, the vertical centres of its name and of its count badge's box
// (the bordered view around the digits).
function folderHeaderCentres() {
  const visible = (el) => el.getClientRects().length > 0;
  const centre = (el) => {
    const r = el.getBoundingClientRect();
    return r.top + r.height / 2;
  };
  return [...document.querySelectorAll('[data-testid^="folder-header-"]')].filter(visible).map((header) => {
    const leaves = [...header.querySelectorAll("*")].filter((el) => el.children.length === 0 && visible(el) && el.textContent.trim() !== "");
    const label = header.querySelector('[aria-label^="Toggle folder "]')?.getAttribute("aria-label").slice("Toggle folder ".length);
    const name = leaves.find((el) => el.textContent.trim() === label);
    const digits = leaves.find((el) => el !== name && /^\d+$/.test(el.textContent.trim()));
    return {
      name: label ?? header.getAttribute("data-testid"),
      nameCentre: name ? centre(name) : null,
      badgeCentre: digits ? centre(digits.parentElement) : null,
    };
  });
}

// Each folder header's count badge sits on the same line as the folder's name: their vertical centres are within 2px.
async function checkFolderBadgeCentred(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px folder badge]`;
  let failures = 0;
  await gotoApp(page, `${BASE}/`);
  await page.getByRole("button", { name: "Toggle folder Trips", exact: true }).waitFor({ state: "visible", timeout: 10000 });
  await settle(page);
  const headers = await page.evaluate(folderHeaderCentres);
  if (headers.length === 0) {
    failures++;
    console.log(`${prefix} the home list shows no folder header`);
  }
  for (const h of headers) {
    if (h.nameCentre === null || h.badgeCentre === null) {
      failures++;
      console.log(`${prefix} "${h.name}" header has no ${h.nameCentre === null ? "name" : "count badge"}`);
      continue;
    }
    const offset = h.badgeCentre - h.nameCentre;
    if (Math.abs(offset) > 2) {
      failures++;
      console.log(`${prefix} "${h.name}" count badge is ${Math.round(Math.abs(offset))}px ${offset < 0 ? "above" : "below"} the name's centre`);
    }
  }
  if (failures > 0) shotFailed(page, meta, width);
  await closePage(page);
  return failures;
}

export const checks = [
  { name: "Folder header badge centred", run: checkFolderBadgeCentred },
  { name: "New character draft folder", run: checkDraftFolder },
  { name: "Nested folders on home", run: checkNestedFolders },
  { name: "Folder menu and new subfolder", run: checkFolderMenu },
  { name: "Folder menu rename", run: checkFolderRename },
  { name: "Folder delete moves contents up", run: checkFolderDelete },
  { name: "Top-level folder delete message", run: checkTopLevelFolderDelete },
  { name: "Folder collapse survives a reload", run: checkFolderCollapse },
  { name: "Folder search shows matching folders", run: checkFolderSearch },
  { name: "Drag a character onto a folder", run: checkFolderDrag },
  { name: "Drag a folder onto a folder, the Uncategorized zone and refused drops", run: checkFolderDragOnto },
  { name: "Folder move dialog for a character and a folder", run: checkFolderMove },
  { name: "Folder move dialog new folder row", run: checkNewFolderFromMove },
  { name: "Drag hover expands a collapsed folder", run: checkFolderHoverExpand },
  { name: "Drag near the list edge autoscrolls the folder list", run: checkFolderAutoScroll },
  { name: "Folder drop on the pinned Uncategorized zone after autoscroll", run: checkUncategorizedDropAfterAutoScroll },
  { name: "Folder list touch swipe scrolls and a touch hold picks up", run: checkFolderTouchScroll },
  { name: "Folder drag with a mouse press and move, no hold", run: checkFolderDragWithMouse },
];
