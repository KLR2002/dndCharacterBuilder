// The modal checks: the hit point modal from the Stats number and the header badge, and how a modal closes (a backdrop
// tap, Escape, the phone handle and swipe down, the wide ✕, and "Discard changes?" on an edited modal). The shared
// helpers are in scripts/lib/layout-support.mjs.

import { join } from "node:path";
import { CHARACTER_ID, WIZARD_ID } from "../lib/scenarios.mjs";
import { playStep } from "../lib/web-steps.mjs";
import {
  BASE,
  SHOTS,
  checkModalShape,
  closeModalViaShell,
  closePage,
  findHpModal,
  findLayoutViolations,
  gotoApp,
  maybeShot,
  settle,
  settleDialog,
  shotFailed,
  swipeSheetDown,
} from "../lib/layout-support.mjs";

// Runs in the browser. Indexes of the "Change hit points" controls: `stats` is the one under the
// HIT POINTS label on the Stats tab, `header` is the first one that is not `stats` (the header badge).
function findHpControls() {
  const all = [...document.querySelectorAll('[aria-label="Change hit points"]')];
  const label = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim() === "HIT POINTS");
  let stats = -1;
  for (let a = label?.parentElement; a && stats < 0; a = a.parentElement) {
    const hit = all.find((el) => a.contains(el));
    if (hit) stats = all.indexOf(hit);
  }
  const header = all.findIndex((_, i) => i !== stats);
  return { stats, header };
}

// Opens the Stats tab of the Rendar and checks the hit point modal from the Stats HP number and from the header badge.
async function checkHitPointModals(ctx, width, meta) {
  const page = await ctx.newPage();
  await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);
  await page.getByText("Stats", { exact: true }).first().click();
  await settle(page);
  let failures = 0;
  let failedShotTaken = false;
  const shotFailedOnce = () => {
    if (!failedShotTaken) {
      failedShotTaken = true;
      shotFailed(page, meta, width);
    }
  };
  const controls = await page.evaluate(findHpControls);
  const entries = [
    ["Stats number", controls.stats, `HpModal-${width}.png`],
    ["header badge", controls.header, `HpModal-header-${width}.png`],
  ];
  for (const [entry, index, shot] of entries) {
    const prefix = `[${width}px HP modal from ${entry}]`;
    if (index < 0) {
      failures++;
      shotFailedOnce();
      console.log(`${prefix} no "Change hit points" control found`);
      continue;
    }
    await page.locator('[aria-label="Change hit points"]').nth(index).click();
    await page.getByText("Set to", { exact: true }).first().waitFor({ state: "visible", timeout: 10000 });
    await settle(page);
    await maybeShot(page, join(SHOTS, shot), meta);
    const modal = await page.evaluateHandle(findHpModal);
    if (!modal.asElement()) {
      failures++;
      shotFailedOnce();
      console.log(`${prefix} modal not found`);
    } else {
      for (const v of await page.evaluate(findLayoutViolations, modal)) {
        failures++;
        shotFailedOnce();
        console.log(`${prefix} ${v}`);
      }
    }
    await closeModalViaShell(page);
    await page.getByText("Set to", { exact: true }).first().waitFor({ state: "hidden", timeout: 10000 });
    await settle(page);
  }
  await closePage(page);
  return failures;
}

// Runs in the browser. A point on the visible backdrop of the open modal: a viewport corner that the
// open dialog covers but its container does not, so the tap lands on the backdrop, not the modal.
function backdropPoint() {
  const dialog = document.querySelector('[role="dialog"]');
  if (!dialog) return null;
  for (const [x, y] of [[10, 10], [10, window.innerHeight - 10], [window.innerWidth - 10, 10], [window.innerWidth - 10, window.innerHeight - 10]]) {
    const el = document.elementFromPoint(x, y);
    if (el && dialog.contains(el)) {
      const r = el.getBoundingClientRect();
      if (r.width >= window.innerWidth - 32 && r.height >= window.innerHeight - 32) return { x, y };
    }
  }
  return null;
}

// Taps the visible backdrop of the open modal at `page`. False when no backdrop point was found.
async function tapBackdrop(page) {
  // The dialog wrapper mounts a beat after the modal content, so wait for it before looking for the backdrop.
  await page.waitForSelector('[role="dialog"]', { state: "attached", timeout: 10000 }).catch(() => {});
  const point = await page.evaluate(backdropPoint);
  if (!point) return false;
  await page.mouse.click(point.x, point.y);
  return true;
}

// How a modal closes: on phones the sheet closes on a backdrop tap, Escape, a tap on its handle labelled
// "Close" and a swipe down on that handle; on wide screens the dialog closes on a backdrop tap, Escape and
// the ✕ button. A modal holding unsaved input asks "Discard changes?" first on every one of those paths,
// and only "Discard" closes it. Every width also checks the open modal's shape (checkModalShape).
async function checkModalClosing(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px modal closing]`;
  const phone = width < 600;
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
  const shot = (name) => join(SHOTS, `ModalClosing-${name}-${width}.png`);
  // Waits until the modal titled `title` is visible (wantVisible true) or gone (false).
  const waitDialog = async (title, wantVisible) => {
    try {
      await page.getByText(title, { exact: true }).first().waitFor({ state: wantVisible ? "visible" : "hidden", timeout: 10000 });
      return true;
    } catch {
      return false;
    }
  };
  const dialogShown = (title) => waitDialog(title, true);
  // Taps the button labelled `text` when it is on the page; reports and returns false when it is not.
  const tapButton = async (text) => {
    const btn = page.getByText(text, { exact: true }).first();
    if ((await btn.count()) === 0) {
      fail(`no "${text}" button on the page`);
      return false;
    }
    await btn.click({ timeout: 5000 }).catch(() => fail(`could not tap the "${text}" button`));
    return true;
  };
  // Closes a still-open Rest modal so the next step can open it again.
  const closeRestIfOpen = async () => {
    if (await dialogShown("Rest & Recovery")) {
      await tapBackdrop(page);
      await waitDialog("Rest & Recovery", false);
    }
  };

  // The Rest modal holds no unsaved input: every close path of this width closes it.
  await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);
  await page.getByText("Stats", { exact: true }).first().click();
  await settle(page);
  const handleLocator = page.locator('[aria-label="Close"][role="button"]').first();
  const methods = phone
    ? [
        ["backdrop", async () => (await tapBackdrop(page)) || fail("could not tap the backdrop of the open modal")],
        ["Escape", () => page.keyboard.press("Escape")],
        [
          "handle",
          async () => {
            if ((await handleLocator.count()) === 0) {
              fail('no handle labelled "Close" on the phone sheet');
              return;
            }
            await handleLocator.click({ timeout: 5000 }).catch(() => fail('could not tap the "Close" handle'));
          },
        ],
        ["swipe down", async () => (await swipeSheetDown(page)) || fail("could not swipe the sheet down from its handle")],
      ]
    : [
        ["backdrop", async () => (await tapBackdrop(page)) || fail("could not tap the backdrop of the open modal")],
        ["Escape", () => page.keyboard.press("Escape")],
        ["close button", () => page.getByText("✕", { exact: true }).first().click({ timeout: 5000 }).catch(() => fail("could not tap the ✕ button"))],
      ];
  for (const [how, close] of methods) {
    await closeRestIfOpen();
    await page.getByText(/^Take Rest/).first().click({ timeout: 5000 }).catch(() => fail(`could not open the Rest modal for the ${how} close`));
    if (!(await waitDialog("Rest & Recovery", true))) {
      fail(`the Rest modal did not open for the ${how} close`);
      continue;
    }
    if (how === methods[0][0]) {
      // The dialog wrapper and its role mount a beat after the modal content, so wait for the shell first.
      await settleDialog(page);
      for (const v of await checkModalShape(page, width)) fail(v);
      await maybeShot(page, shot("open"), meta);
    }
    await close();
    if (!(await waitDialog("Rest & Recovery", false))) fail(`${how} did not close the Rest modal`);
    if (how === "backdrop") await maybeShot(page, shot("backdrop-closed"), meta);
  }
  await closeRestIfOpen();

  // The Create New Folder modal with a typed name asks before closing, on backdrop tap and on Escape.
  await gotoApp(page, `${BASE}/`);
  await playStep(page, { tap: { name: "home-header-folder" } });
  if (!(await waitDialog("Create New Folder", true))) fail("the Create New Folder modal did not open");
  await page.getByPlaceholder("e.g. Curse of Strahd, One-Shots").fill("Unsaved Test Folder");
  if (!(await tapBackdrop(page))) fail("could not tap the backdrop of the edited folder modal");
  await settleDialog(page);
  await maybeShot(page, shot("confirm"), meta);
  if (!(await dialogShown("Discard changes?"))) fail("tapping the backdrop of an edited modal did not ask \"Discard changes?\"");
  if (!(await dialogShown("Create New Folder"))) fail("the edited modal closed on backdrop tap instead of asking first");
  if (await tapButton("Keep editing")) {
    if (await dialogShown("Discard changes?")) fail("\"Keep editing\" did not dismiss the confirmation");
    if (!(await dialogShown("Create New Folder"))) fail("\"Keep editing\" closed the modal");
  }
  await page.keyboard.press("Escape");
  await settleDialog(page);
  if (!(await dialogShown("Discard changes?"))) fail("Escape on an edited modal did not ask \"Discard changes?\"");
  if (await tapButton("Discard")) {
    if (!(await waitDialog("Create New Folder", false))) fail("\"Discard\" did not close the edited modal");
  }

  // On a phone the handle labelled "Close" asks first too, on a modal holding unsaved input, and so does
  // a swipe down from the top of the sheet's content.
  if (phone) {
    await gotoApp(page, `${BASE}/`);
    await playStep(page, { tap: { name: "home-header-folder" } });
    if (!(await waitDialog("Create New Folder", true))) fail("the Create New Folder modal did not reopen for the handle tap");
    await page.getByPlaceholder("e.g. Curse of Strahd, One-Shots").fill("Unsaved Test Folder");
    if ((await handleLocator.count()) === 0) fail('the phone sheet has no handle labelled "Close"');
    else {
      await handleLocator.click({ timeout: 5000 }).catch(() => fail('could not tap the "Close" handle'));
      await settleDialog(page);
      if (!(await dialogShown("Discard changes?"))) fail('tapping the "Close" handle of an edited modal did not ask "Discard changes?"');
      if (!(await dialogShown("Create New Folder"))) fail("the edited modal closed on handle tap instead of asking first");
      await tapButton("Keep editing");
    }
    if (await swipeSheetDown(page)) {
      await settleDialog(page);
      if (!(await dialogShown("Discard changes?"))) fail('swiping the sheet down on an edited modal did not ask "Discard changes?"');
      if (!(await dialogShown("Create New Folder"))) fail("the edited modal closed on swipe down instead of asking first");
      await tapButton("Discard");
    } else fail("could not swipe the sheet down on the edited modal");
  }

  // The same modal with nothing typed closes on Escape without asking.
  await gotoApp(page, `${BASE}/`);
  await playStep(page, { tap: { name: "home-header-folder" } });
  if (!(await waitDialog("Create New Folder", true))) fail("the Create New Folder modal did not reopen");
  await page.keyboard.press("Escape");
  if (!(await waitDialog("Create New Folder", false))) fail("Escape did not close the untouched folder modal");
  if (await dialogShown("Discard changes?")) fail("the untouched modal was asked \"Discard changes?\"");

  // A sheet that was scrolled must still close on a swipe down after it is reopened: the body's at-top
  // state resets when the modal opens, so the reopened sheet's drag handler can claim the gesture.
  if (phone) {
    await gotoApp(page, `${BASE}/character/${WIZARD_ID}`);
    await page.getByText("Spells", { exact: true }).first().click();
    await settle(page);
    await page.getByText(/add spells/i).first().click({ timeout: 5000 }).catch(() => fail("could not open the Add Spells modal"));
    const sheetSel = '[role="dialog"] [data-testid="modal-sheet"]';
    if (!(await page.waitForSelector(sheetSel, { state: "visible", timeout: 10000 }).then(() => true).catch(() => false)))
      fail("the Add Spells modal did not open");
    // Scroll the sheet's body down, so its at-top state is false when the modal closes. The wait is a
    // condition, not a sleep: the dispatch counts as observed only once no scroll event has fired for
    // 150ms (react-native-web throttles scroll handling past 100ms), so the sheet's at-top update has
    // been processed before the close — a late update would land after the reopen's reset and the
    // swipe could not claim the gesture.
    const scrolled = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const sheet = document.querySelector('[data-testid="modal-sheet"]');
          const el = [...(sheet?.querySelectorAll("*") ?? [])].find((n) => n.clientHeight > 0 && n.scrollHeight > n.clientHeight + 4);
          if (!el) return resolve(false);
          let last = performance.now();
          const onScroll = () => {
            last = performance.now();
          };
          document.addEventListener("scroll", onScroll, true);
          el.scrollTop = 240;
          el.dispatchEvent(new Event("scroll"));
          const tick = () => {
            if (performance.now() - last >= 150) {
              document.removeEventListener("scroll", onScroll, true);
              resolve(true);
            } else requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }),
    );
    if (!scrolled) fail("the open Add Spells sheet had no scrollable body to scroll down");
    await page.keyboard.press("Escape");
    if (!(await page.waitForSelector(sheetSel, { state: "hidden", timeout: 10000 }).then(() => true).catch(() => false)))
      fail("Escape did not close the scrolled Add Spells modal");
    // Reopen and swipe the sheet down from its top: the reset must let the swipe close it.
    await page.getByText(/add spells/i).first().click({ timeout: 5000 }).catch(() => fail("could not reopen the Add Spells modal"));
    if (!(await page.waitForSelector(sheetSel, { state: "visible", timeout: 10000 }).then(() => true).catch(() => false)))
      fail("the Add Spells modal did not reopen");
    await settleDialog(page);
    if (await swipeSheetDown(page)) {
      if (!(await page.waitForSelector(sheetSel, { state: "hidden", timeout: 10000 }).then(() => true).catch(() => false)))
        fail("a swipe down did not close the reopened sheet that had been scrolled before closing");
    } else fail("could not swipe the reopened sheet down");
  }

  await closePage(page);
  return failures;
}

export const checks = [
  { name: "HP modals", run: checkHitPointModals },
  { name: "Modal closing", run: checkModalClosing },
];
