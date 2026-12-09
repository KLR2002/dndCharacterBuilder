// The sheet's Back button after a trip into a flow and back: Home -> the seeded character's sheet -> Edit Build or
// Level up -> back to the sheet -> Back lands on Home, not on another copy of the sheet or the flow. The trips are
// Edit Build left with "Back to sheet", the same after opening another step from its step chips, and Level up left
// with Cancel and Discard. The shared helpers are in scripts/lib/layout-support.mjs.

import { BASE, closePage, gotoApp, shotFailed } from "../lib/layout-support.mjs";
import { CHARACTER_ID } from "../lib/scenarios.mjs";

const SHEET_PATH = `/character/${CHARACTER_ID}`;

// The visible Back of the sheet on top: a screen under it stays mounted, hidden.
const visibleBack = (page) => page.getByTestId("sheet-header-back").locator("visible=true");

async function waitForPath(page, path) {
  await page.waitForFunction((p) => window.location.pathname === p, path, { timeout: 10000 });
}

async function openSheetFromHome(page) {
  await gotoApp(page, `${BASE}/`);
  await page.getByText("Rendar", { exact: true }).first().click();
  await waitForPath(page, SHEET_PATH);
  await visibleBack(page).waitFor({ state: "visible", timeout: 10000 });
}

// Phones open Level up and Edit Build from the sheet menu; wide layouts show them in the tab rail.
async function openSheetMenuRow(page, label) {
  const menu = page.getByRole("button", { name: "Sheet menu" }).locator("visible=true");
  if ((await menu.count()) > 0) await menu.click();
  await page.getByText(label, { exact: true }).locator("visible=true").last().click();
}

async function backToSheetFromEditBuild(page) {
  await page.getByText("Back to sheet", { exact: true }).last().click();
  await waitForPath(page, SHEET_PATH);
  await visibleBack(page).waitFor({ state: "visible", timeout: 10000 });
}

const TRIPS = [
  {
    name: "Edit Build, Back to sheet",
    async play(page) {
      await openSheetMenuRow(page, "Edit Build");
      await waitForPath(page, `/build/${CHARACTER_ID}`);
      await backToSheetFromEditBuild(page);
    },
  },
  {
    name: "Edit Build, another step, Back to sheet",
    async play(page) {
      await openSheetMenuRow(page, "Edit Build");
      await waitForPath(page, `/build/${CHARACTER_ID}`);
      await page.getByRole("button", { name: "Background", exact: true }).first().click();
      await page.waitForFunction(() => window.location.search.includes("step=background"), null, { timeout: 10000 });
      await backToSheetFromEditBuild(page);
    },
  },
  {
    name: "Level up, Cancel, Discard",
    async play(page) {
      await openSheetMenuRow(page, "Level up");
      await waitForPath(page, `/levelup/${CHARACTER_ID}`);
      await page.getByRole("button", { name: "Cancel level up" }).click();
      await page.getByText("Discard", { exact: true }).last().click();
      await waitForPath(page, SHEET_PATH);
      await visibleBack(page).waitFor({ state: "visible", timeout: 10000 });
    },
  },
];

// Each trip from Home ends with the sheet's Back, which must land on Home. Returns the failure count.
async function checkBackAfterFlows(ctx, width, meta) {
  const prefix = `[${width}px back navigation]`;
  let failures = 0;
  for (const trip of TRIPS) {
    const page = await ctx.newPage();
    try {
      await openSheetFromHome(page);
      await trip.play(page);
      await visibleBack(page).click();
      await page.waitForTimeout(800);
      const path = await page.evaluate(() => window.location.pathname + window.location.search);
      const homeShown = await page.getByText(/5e Character Builder/).first().isVisible().catch(() => false);
      if (path !== "/" || !homeShown) {
        failures++;
        console.log(`${prefix} ${trip.name}: Back from the sheet landed on ${path}, expected Home`);
        shotFailed(page, meta, width);
      }
    } catch (err) {
      failures++;
      console.log(`${prefix} ${trip.name}: ${err.message.split("\n")[0]}`);
      shotFailed(page, meta, width);
    }
    await closePage(page);
  }
  return failures;
}

export const checks = [{ name: "Back navigation after flows", run: checkBackAfterFlows }];
