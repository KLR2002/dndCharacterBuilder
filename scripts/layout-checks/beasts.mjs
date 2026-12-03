// The beasts checks: the Options Skip beasts setting, the Download beasts button on Options, the beasts notice on the
// Features tab and in the Wild Shape browser. The shared helpers are in scripts/lib/layout-support.mjs.
import { join } from "node:path";
import { defaultSettings } from "../../checks/testUtils.ts";
import { integratedCollections, seedBrowser } from "../lib/app-driver.mjs";
import { DRUID_ID } from "../lib/scenarios.mjs";
import {
  ACTIVE_SEED,
  BASE,
  DSF,
  ROOT,
  SHOTS,
  closePage,
  findLayoutViolations,
  gotoApp,
  maybeShot,
  settle,
  settleDialog,
  shotFailed,
} from "../lib/layout-support.mjs";

// Waits until the saved settings hold the Skip beasts `on` value (the Options checkbox saves through the same async queue).
function waitForSavedSkipBeasts(page, on) {
  return page
    .waitForFunction(
      (value) => {
        try {
          return JSON.parse(localStorage.getItem("@dnd5e_app_settings") ?? "null")?.skipBeasts === value;
        } catch {
          return false;
        }
      },
      on,
      { timeout: 10000, polling: 50 },
    )
    .then(() => true)
    .catch(() => false);
}

// Taps the Skip beasts checkbox on the Options screen: the saved setting turns on, the reloaded screen shows it checked,
// and a second tap saves it off again.
async function checkSkipBeastsSetting(ctx, width, meta) {
  const prefix = `[${width}px ${meta.name}]`;
  let failures = 0;
  const fail = (msg) => {
    failures++;
    console.log(`${prefix} ${msg}`);
  };
  const page = await ctx.newPage();
  try {
    await gotoApp(page, `${BASE}/options`);
    const row = page.locator('[role="checkbox"]', { hasText: "Skip beasts" }).first();
    if (!(await row.isVisible().catch(() => false))) {
      fail('the Options screen has no "Skip beasts" checkbox');
      return failures;
    }
    // react-native-web does not map accessibilityState to aria-checked, so the checked look is read from the row's border
    // (the same way the Options segments are read).
    const borderOf = () => page.locator('[role="checkbox"]', { hasText: "Skip beasts" }).first().evaluate((el) => getComputedStyle(el).borderTopColor);
    const unchecked = await borderOf();
    await row.click();
    if (!(await waitForSavedSkipBeasts(page, true))) fail("checking Skip beasts was not saved");
    await gotoApp(page, `${BASE}/options`);
    if ((await borderOf()) === unchecked) fail("after a reload, the Skip beasts row does not show as checked");
    await page.locator('[role="checkbox"]', { hasText: "Skip beasts" }).first().click();
    if (!(await waitForSavedSkipBeasts(page, false))) fail("unchecking Skip beasts was not saved");
    if ((await borderOf()) !== unchecked) fail("unchecking Skip beasts does not restore the unchecked row");
    await maybeShot(page, join(SHOTS, `skip-beasts-${width}.png`), meta);
    await closePage(page);
    return failures;
  } finally {
    await page.close().catch(() => {});
  }
}

// Invented beasts for the stubbed bestiary: the shape the 5etools bestiary file carries, with challenge ratings under 6.
const STUB_BESTIARY_BEASTS = [
  { name: "Mossback Grazer", source: "TST", size: "L", type: "beast", cr: "1/4", ac: [12], hp: { average: 15, formula: "2d10 + 4" }, speed: { walk: 30 }, str: 16, dex: 9, con: 14, int: 2, wis: 10, cha: 5 },
  { name: "Thornwhisk Stag", source: "TST", size: "L", type: "beast", cr: "2", ac: [13], hp: { average: 22, formula: "3d10 + 6" }, speed: { walk: 50 }, str: 15, dex: 14, con: 13, int: 3, wis: 12, cha: 7 },
  { name: "Ember Harrier", source: "TST", size: "M", type: "beast", cr: "5", ac: [14], hp: { average: 38, formula: "7d8 + 7" }, speed: { walk: 40 }, str: 14, dex: 16, con: 12, int: 4, wis: 13, cha: 8 },
];

// Answers the bestiary index and its one file from the page: `indexStatus` other than 200 fails the index (the download
// throws), and `indexDelayMs` holds the index back so the progress window stays on screen long enough to shoot.
// `requests.index` counts the index requests, one per download that starts.
async function stubBestiary(page, { indexStatus = 200, indexDelayMs = 0, requests = { index: 0 } } = {}) {
  const cors = { "access-control-allow-origin": "*" };
  await page.route((url) => url.pathname.endsWith("/data/bestiary/index.json"), async (route) => {
    requests.index++;
    if (indexDelayMs) await new Promise((done) => setTimeout(done, indexDelayMs));
    if (indexStatus !== 200) return route.fulfill({ status: indexStatus, headers: cors, body: "stub failure" });
    return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ inv: "bestiary-inv.json" }) });
  });
  await page.route((url) => url.pathname.endsWith("/data/bestiary/bestiary-inv.json"), (route) =>
    route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ monster: STUB_BESTIARY_BEASTS }) }),
  );
}

// Runs in the browser. The saved Integrated Catalog's beast names and its format and "Last synced" stamp.
function readSavedCatalog() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("dnd5e_compendium_db");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const request = open.result.transaction("collections", "readonly").objectStore("collections").get("@dnd5e_integrated_compendium");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        open.result.close();
        const catalog = request.result ?? {};
        resolve({ beasts: (catalog.beasts ?? []).map((beast) => beast.name), catalogFormat: catalog.catalogFormat, integratedAt: catalog.integratedAt });
      };
    };
  });
}

// The Download beasts button on an Integrated Catalog without beasts. A context seeded with that catalog taps the
// button against the stubbed bestiary: the progress window shows, then the window and the button are gone, the saved
// catalog holds the stub beasts with its format and date as seeded, and Skip beasts is off. A context whose bestiary
// answers HTTP 500 shows the error window, and the button stays after the window is closed.
async function checkSettingsDownloadBeasts(ctx, width, meta) {
  const prefix = `[${width}px ${meta.name}]`;
  let failures = 0;
  const fail = (msg) => {
    failures++;
    console.log(`${prefix} ${msg}`);
  };
  const shown = (locator, timeout = 15000) => locator.waitFor({ state: "visible", timeout }).then(() => true).catch(() => false);
  const openSeeded = async () => {
    const seeded = await ctx.browser().newContext({ viewport: { width, height: 851 }, deviceScaleFactor: DSF, hasTouch: true, isMobile: true });
    const seed = {
      characters: [],
      folders: [],
      settings: { ...defaultSettings(), hasCompletedFirstRun: true, skipBeasts: true },
      integrated: { ...integratedCollections(ROOT), beasts: [] },
    };
    await seeded.addInitScript(seedBrowser, seed);
    return { seeded, seed };
  };
  const layoutViolations = async (page, label) => {
    const dialog = await page.evaluateHandle(() => document.querySelector('[role="dialog"]'));
    if (!dialog.asElement()) return fail(`${label}: no dialog on the page`);
    for (const v of await page.evaluate(findLayoutViolations, dialog)) fail(`${label}: ${v}`);
  };

  const success = await openSeeded();
  try {
    const page = await success.seeded.newPage();
    const requests = { index: 0 };
    await stubBestiary(page, { indexDelayMs: 3000, requests });
    await gotoApp(page, `${BASE}/options`);
    const button = page.getByText("Download beasts", { exact: true }).first();
    if (!(await shown(button))) {
      fail('an Integrated Catalog without beasts shows no "Download beasts" button');
    } else {
      await button.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await settle(page);
      await maybeShot(page, join(SHOTS, `DownloadBeasts-button-${width}.png`), meta);
      await button.click();
      // The progress window covers the button, so the second press is dispatched on the element.
      await button.dispatchEvent("click");
      if (!(await shown(page.getByText("Downloading Beasts...", { exact: true }).first(), 10000))) fail('the progress window does not show "Downloading Beasts..."');
      await settleDialog(page);
      await maybeShot(page, join(SHOTS, `DownloadBeasts-progress-${width}.png`), meta);
      await layoutViolations(page, "progress window");
      if (!(await button.waitFor({ state: "hidden", timeout: 60000 }).then(() => true).catch(() => false))) {
        fail('the "Download beasts" button is still shown after the download');
      }
      if (requests.index !== 1) fail(`a second press started ${requests.index} bestiary downloads`);
      const saved = await page.evaluate(readSavedCatalog);
      const sent = success.seed.integrated;
      const stubNames = STUB_BESTIARY_BEASTS.map((beast) => beast.name).sort();
      if (JSON.stringify([...saved.beasts].sort()) !== JSON.stringify(stubNames)) {
        fail(`the saved catalog holds beasts ${JSON.stringify(saved.beasts)}`);
      }
      if (saved.catalogFormat !== sent.catalogFormat || saved.integratedAt !== sent.integratedAt) {
        fail("the download changed the saved Catalog Format or Last synced date");
      }
      if (!(await waitForSavedSkipBeasts(page, false))) fail("a successful download left Skip beasts on");
      await page.waitForSelector('[role="dialog"]', { state: "detached", timeout: 5000 }).catch(() => {});
      await settle(page);
      await maybeShot(page, join(SHOTS, `DownloadBeasts-after-${width}.png`), meta);
    }
  } finally {
    await success.seeded.close();
  }

  const failing = await openSeeded();
  try {
    const page = await failing.seeded.newPage();
    await stubBestiary(page, { indexStatus: 500 });
    await gotoApp(page, `${BASE}/options`);
    const button = page.getByText("Download beasts", { exact: true }).first();
    if (!(await shown(button))) {
      fail('the failing context shows no "Download beasts" button');
    } else {
      await button.click();
      if (!(await shown(page.getByText("Download failed", { exact: true }).first()))) fail("a failed download shows no Download failed window");
      await settleDialog(page);
      await maybeShot(page, join(SHOTS, `DownloadBeasts-error-${width}.png`), meta);
      await layoutViolations(page, "error window");
      const close = page.getByText("Close", { exact: true }).first();
      if (!(await shown(close, 5000))) {
        fail("the error window has no Close button");
      } else {
        await close.click();
        await page.getByText("Download failed", { exact: true }).first().waitFor({ state: "hidden", timeout: 10000 }).catch(() => fail("the error window does not close"));
      }
      if (!(await shown(button, 5000))) fail('a failed download removes the "Download beasts" button');
    }
  } finally {
    await failing.seeded.close();
  }
  return failures;
}

const BEASTS_NOTICE_TEXT = "Beasts were not downloaded. Wild Shape shows only the SRD beasts.";
const MM_REMINDER_TEXT = /Monster Manual is not active in Active Books/;

// Runs in the browser. The row that holds the beasts notice text and its button, or null.
function findBeastsNoticeRow(root = document) {
  const leaves = [...root.querySelectorAll("*")].filter((e) => e.children.length === 0 && e.textContent.trim() !== "");
  const text = leaves.find((e) => e.textContent.trim() === "Beasts were not downloaded. Wild Shape shows only the SRD beasts.");
  const button = leaves.find((e) => e.textContent.trim() === "Download beasts");
  for (let a = text?.parentElement; a; a = a.parentElement) {
    if (button && a.contains(button)) return a;
  }
  return null;
}

// The Druid's Features tab in three catalogs, each with the Monster Manual inactive (the reminder is the state under
// test): an Integrated Catalog without beasts shows the beasts notice and its button and no reminder, and a tap downloads
// the beasts against the stubbed bestiary, after which the notice is gone and the reminder shows. An Integrated Catalog
// with beasts shows only the reminder, and the SRD Baseline shows neither.
async function checkFeaturesBeastsNotice(ctx, width, meta) {
  const prefix = `[${width}px ${meta.name}]`;
  let failures = 0;
  let shotPage = null;
  let failedShotTaken = false;
  const fail = (msg) => {
    failures++;
    console.log(`${prefix} ${msg}`);
    if (shotPage && !failedShotTaken) {
      failedShotTaken = true;
      shotFailed(shotPage, meta, width);
    }
  };
  const shown = (locator, timeout = 10000) => locator.waitFor({ state: "visible", timeout }).then(() => true).catch(() => false);
  const withoutMm = (settings) => ({ ...settings, activeResourceBooks: settings.activeResourceBooks.filter((code) => code !== "MM") });
  const openSeeded = async (integrated) => {
    const seeded = await ctx.browser().newContext({ viewport: { width, height: 851 }, deviceScaleFactor: DSF, hasTouch: true, isMobile: true });
    await seeded.addInitScript(seedBrowser, { ...ACTIVE_SEED, settings: withoutMm(ACTIVE_SEED.settings), integrated });
    const page = await seeded.newPage();
    shotPage = page;
    return { seeded, page };
  };
  const openDruidFeatures = async (page) => {
    await gotoApp(page, `${BASE}/character/${DRUID_ID}`);
    await page.getByText("Features", { exact: true }).first().click();
    await settle(page);
    await page.getByText("WILD SHAPE HP", { exact: true }).first().waitFor({ state: "visible", timeout: 10000 });
  };

  const noBeasts = await openSeeded({ ...integratedCollections(ROOT), beasts: [] });
  try {
    const { page } = noBeasts;
    const requests = { index: 0 };
    await stubBestiary(page, { indexDelayMs: 3000, requests });
    await openDruidFeatures(page);
    const notice = page.getByText(BEASTS_NOTICE_TEXT, { exact: true }).first();
    const button = page.getByText("Download beasts", { exact: true }).first();
    if (!(await shown(notice))) {
      fail("an Integrated Catalog without beasts shows no beasts notice on the Features tab");
    } else {
      if (!(await shown(button, 2000))) fail('the beasts notice has no "Download beasts" button');
      if ((await page.getByText(MM_REMINDER_TEXT).count()) > 0) fail("the Monster Manual reminder shows next to the beasts notice");
      await notice.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await settle(page);
      await maybeShot(page, join(SHOTS, `FeaturesBeasts-notice-${width}.png`), meta);
      const row = await page.evaluateHandle(findBeastsNoticeRow);
      if (!row.asElement()) fail("the beasts notice row is not on the page");
      else for (const v of await page.evaluate(findLayoutViolations, row)) fail(`beasts notice: ${v}`);
      await button.click();
      await button.dispatchEvent("click");
      if (!(await shown(page.getByText("Downloading Beasts...", { exact: true }).first()))) fail('the progress window does not show "Downloading Beasts..."');
      await settleDialog(page);
      await maybeShot(page, join(SHOTS, `FeaturesBeasts-progress-${width}.png`), meta);
      if (!(await notice.waitFor({ state: "hidden", timeout: 60000 }).then(() => true).catch(() => false))) fail("the beasts notice is still shown after the download");
      if (requests.index !== 1) fail(`a second press started ${requests.index} bestiary downloads`);
      if (!(await shown(page.getByText(MM_REMINDER_TEXT).first(), 5000))) fail("after the download the Monster Manual reminder is not shown");
      const saved = await page.evaluate(readSavedCatalog);
      const stubNames = STUB_BESTIARY_BEASTS.map((beast) => beast.name).sort();
      if (JSON.stringify([...saved.beasts].sort()) !== JSON.stringify(stubNames)) fail(`the saved catalog holds beasts ${JSON.stringify(saved.beasts)}`);
      await settle(page);
      await maybeShot(page, join(SHOTS, `FeaturesBeasts-after-${width}.png`), meta);
    }
  } finally {
    await noBeasts.seeded.close();
  }

  const withBeasts = await openSeeded(integratedCollections(ROOT));
  try {
    await openDruidFeatures(withBeasts.page);
    if (!(await shown(withBeasts.page.getByText(MM_REMINDER_TEXT).first()))) fail("an Integrated Catalog with beasts shows no Monster Manual reminder");
    if ((await withBeasts.page.getByText(BEASTS_NOTICE_TEXT, { exact: true }).count()) > 0) fail("the beasts notice shows for a catalog that holds beasts");
  } finally {
    await withBeasts.seeded.close();
  }

  const srd = await openSeeded(null);
  try {
    await openDruidFeatures(srd.page);
    if ((await srd.page.getByText(MM_REMINDER_TEXT).count()) > 0) fail("the SRD Baseline shows the Monster Manual reminder");
    if ((await srd.page.getByText(BEASTS_NOTICE_TEXT, { exact: true }).count()) > 0) fail("the SRD Baseline shows the beasts notice");
  } finally {
    await srd.seeded.close();
  }
  return failures;
}

// The Wild Shape browser (the Druid's "Browse Beast Shapes" modal) in the same three catalogs as the Features tab: an
// Integrated Catalog without beasts shows the beasts notice and its button in the browser and no reminder; a tap
// downloads against the stubbed bestiary with the progress window over the browser, and the browser's list then holds
// a stub beast with the notice gone and the reminder shown. An Integrated Catalog with beasts shows only the reminder,
// and the SRD Baseline shows neither. The Features tab underneath has its own notice, so every lookup is scoped to the
// browser's dialog.
async function checkWildShapeBrowserBeastsNotice(ctx, width, meta) {
  const prefix = `[${width}px ${meta.name}]`;
  let failures = 0;
  let shotPage = null;
  let failedShotTaken = false;
  const fail = (msg) => {
    failures++;
    console.log(`${prefix} ${msg}`);
    if (shotPage && !failedShotTaken) {
      failedShotTaken = true;
      shotFailed(shotPage, meta, width);
    }
  };
  const shown = (locator, timeout = 10000) => locator.waitFor({ state: "visible", timeout }).then(() => true).catch(() => false);
  const withoutMm = (settings) => ({ ...settings, activeResourceBooks: settings.activeResourceBooks.filter((code) => code !== "MM") });
  // The stubbed beasts are from the invented book in STUB_BESTIARY_BEASTS, so that book is active for the list to admit them.
  const withStubBook = (settings) => {
    const base = withoutMm(settings);
    return { ...base, activeResourceBooks: [...base.activeResourceBooks, STUB_BESTIARY_BEASTS[0].source] };
  };
  const openSeeded = async (integrated) => {
    const seeded = await ctx.browser().newContext({ viewport: { width, height: 851 }, deviceScaleFactor: DSF, hasTouch: true, isMobile: true });
    await seeded.addInitScript(seedBrowser, { ...ACTIVE_SEED, settings: withStubBook(ACTIVE_SEED.settings), integrated });
    const page = await seeded.newPage();
    shotPage = page;
    return { seeded, page };
  };
  const browserDialog = (page) => page.locator('[role="dialog"]', { hasText: "Wild Shape Beast Browser" });
  const browserDialogHandle = (page) =>
    page.evaluateHandle(() => [...document.querySelectorAll('[role="dialog"]')].find((d) => d.textContent.includes("Wild Shape Beast Browser")) ?? null);
  const openBrowser = async (page) => {
    await gotoApp(page, `${BASE}/character/${DRUID_ID}`);
    await page.getByText("Features", { exact: true }).first().click();
    await settle(page);
    await page.getByText("Browse Beast Shapes", { exact: true }).first().click();
    await browserDialog(page).getByText("Wild Shape Beast Browser", { exact: true }).waitFor({ state: "visible", timeout: 10000 });
    await settleDialog(page);
  };

  const noBeasts = await openSeeded({ ...integratedCollections(ROOT), beasts: [] });
  try {
    const { page } = noBeasts;
    await stubBestiary(page, { indexDelayMs: 3000 });
    await openBrowser(page);
    const notice = browserDialog(page).getByText(BEASTS_NOTICE_TEXT, { exact: true });
    const button = browserDialog(page).getByText("Download beasts", { exact: true });
    if (!(await shown(notice))) {
      fail("the browser of an Integrated Catalog without beasts shows no beasts notice");
    } else {
      if (!(await shown(button, 2000))) fail('the browser beasts notice has no "Download beasts" button');
      if ((await browserDialog(page).getByText(MM_REMINDER_TEXT).count()) > 0) fail("the browser shows the Monster Manual reminder next to the beasts notice");
      const dialog = await browserDialogHandle(page);
      const row = await page.evaluateHandle(findBeastsNoticeRow, dialog);
      if (!row.asElement()) fail("the beasts notice row is not in the browser");
      else for (const v of await page.evaluate(findLayoutViolations, row)) fail(`browser beasts notice: ${v}`);
      await maybeShot(page, join(SHOTS, `WildShapeBrowserBeasts-notice-${width}.png`), meta);
      await button.click();
      if (!(await shown(page.getByText("Downloading Beasts...", { exact: true }).first()))) fail('the progress window does not show "Downloading Beasts..." over the browser');
      await settleDialog(page);
      await maybeShot(page, join(SHOTS, `WildShapeBrowserBeasts-progress-${width}.png`), meta);
      if (!(await notice.waitFor({ state: "hidden", timeout: 60000 }).then(() => true).catch(() => false))) fail("the browser beasts notice is still shown after the download");
      const stubName = STUB_BESTIARY_BEASTS[0].name;
      const listed = browserDialog(page).getByText(stubName, { exact: true }).first();
      if (!(await shown(listed, 10000))) fail(`the browser list does not show the downloaded beast "${stubName}" after the download`);
      if (!(await shown(browserDialog(page).getByText(MM_REMINDER_TEXT).first(), 5000))) fail("after the download the browser does not show the Monster Manual reminder");
      await listed.evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
      await settle(page);
      await maybeShot(page, join(SHOTS, `WildShapeBrowserBeasts-after-${width}.png`), meta);
    }
  } finally {
    await noBeasts.seeded.close();
  }

  const withBeasts = await openSeeded(integratedCollections(ROOT));
  try {
    await openBrowser(withBeasts.page);
    if (!(await shown(browserDialog(withBeasts.page).getByText(MM_REMINDER_TEXT).first()))) fail("the browser of an Integrated Catalog with beasts shows no Monster Manual reminder");
    if ((await browserDialog(withBeasts.page).getByText(BEASTS_NOTICE_TEXT, { exact: true }).count()) > 0) fail("the browser shows the beasts notice for a catalog that holds beasts");
  } finally {
    await withBeasts.seeded.close();
  }

  const srd = await openSeeded(null);
  try {
    await openBrowser(srd.page);
    if ((await browserDialog(srd.page).getByText(MM_REMINDER_TEXT).count()) > 0) fail("the browser of the SRD Baseline shows the Monster Manual reminder");
    if ((await browserDialog(srd.page).getByText(BEASTS_NOTICE_TEXT, { exact: true }).count()) > 0) fail("the browser of the SRD Baseline shows the beasts notice");
  } finally {
    await srd.seeded.close();
  }
  return failures;
}

// The beasts checks, in the order the runner visits them.
export const checks = [
  { name: "Settings skip beasts", run: checkSkipBeastsSetting },
  { name: "Settings download beasts", run: checkSettingsDownloadBeasts, shot: true },
  { name: "Features beasts notice", run: checkFeaturesBeastsNotice, shot: true },
  { name: "Wild Shape browser beasts notice", run: checkWildShapeBrowserBeastsNotice, shot: true },
];
