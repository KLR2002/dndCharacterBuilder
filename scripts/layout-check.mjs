// Responsive layout check at phone, tablet and desktop widths. Visits every screen in the shared scenario list from
// scripts/lib/scenarios.mjs (the character tabs and the Builder subtabs, home, settings, and the modals opened from
// them) and checks each one: its expected texts, labels and rail buttons, the Builder's text rows, that no element
// sticks out of a non-scrolling parent, that no text is squeezed, that no button holds another one, and that a long
// character name is clipped in the header. Checks that open their own pages (the dice tray, the level-up flow,
// the modals, the sheet and the rest) live in scripts/layout-checks/, one module per area. Each module exports `checks`, an array of { name, run, shot?,
// integrated? }; the runner discovers the modules in file-name order, so a new check goes in its area's module or in
// a new `*.mjs` file there. The shared helpers are in scripts/lib/layout-support.mjs. The helpers that start the app
// and seed it are in scripts/lib/app-driver.mjs (see docs/agents/driving-the-app.md).
//
// Usage: `npm run layout:check` (not part of check:all). The script starts its own server on the port in
// BASE: by default the Expo web dev server, and with `--prod` a static server over a fresh
// `expo export -p web` of the production bundle (the export goes to a folder named after the port). With
// `--prod` the run exits 2 when something already answers on BASE. `npm run layout:check -- --integrated`
// (or LAYOUT_INTEGRATED=1) seeds the integrated catalog instead of the SRD Baseline and runs at 320 unless
// WIDTHS is set. The first run needs `npx playwright install chromium` once.
//
// Fails (one line per violation) on squeezed text and on elements that stick out of a non-scrolling
// parent. Env: BASE (default http://localhost:8099), WIDTHS (default "320,393,768,1280": compact, phone, tablet
// and desktop, one width per layout; `-- --integrated` narrows it to 320 unless WIDTHS is set), MAX_PARALLEL
// (how many widths run at once, default all of them: each width holds its own browser context, and the
// four default widths at once peak about 0.8 GB higher than one at a time), ONLY (a comma-separated list of substrings: only the scenarios whose name
// contains one of them, ignoring case, are visited in every width; unset visits all), SHOTS_ONLY
// (comma-separated substrings, like ONLY; "all" writes every screenshot; unset writes a screenshot only for
// a failed scenario or check, or one marked shot: true), SHOTS (screenshot dir, default a layout-check folder
// under the OS temp dir), DSF (deviceScaleFactor of the contexts, default 1), EXPORT_DIR (the `--prod`
// export folder, default one per port under the OS temp dir).
// Exit:
// 0 green, 1 violations, 2 no browser or no server (the server log path is printed then), `--prod` with a
// server already on BASE, or an ONLY term that matches no scenario (the scenario names are printed then).
// `--list` prints the shared scenario list (the SCREENS names) as JSON and exits without starting anything.
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import { chromium } from "playwright";
import {
  httpStatus,
  seedBrowser,
  signalExpoGroup,
  spawnExpoExport,
  spawnExpoWeb,
  spawnStaticServer,
  stopExpoWeb,
  waitForExpoWeb,
} from "./lib/app-driver.mjs";
import { SEED_VARIANTS, buildScreens, buildSeed } from "./lib/scenarios.mjs";
import { applyWideOverride } from "./lib/scenario-override.mjs";
import { playSteps } from "./lib/web-steps.mjs";
import {
  BASE,
  DSF,
  INTEGRATED,
  ROOT,
  SHOTS,
  WIDTHS,
  assertAbsentFor,
  buttonDisabled,
  checkModalShape,
  closePage,
  failureShotsPending,
  findLayoutViolations,
  findNestedButtonViolations,
  gotoApp,
  setActiveSeed,
  settle,
  shotWanted,
} from "./lib/layout-support.mjs";

const PORT = new URL(BASE).port || "8099";
// `--prod` exports the production web bundle once and serves it statically (see startServer); by
// default the script starts the `expo start --web` dev server.
const DEV = !process.argv.includes("--prod");
// Lowercase substrings from ONLY. Empty when ONLY is unset or blank, which visits every scenario.
const ONLY = (process.env.ONLY ?? "").split(",").map((term) => term.trim().toLowerCase()).filter(Boolean);
// How many widths run at the same time (MAX_PARALLEL env). Default: all of them. Measured on the 14 GB
// machine with the four default widths: all at once took 432s, a pool of one took 933s for only about
// 0.8 GB less peak. Metro dominates the run time, and about 6 GB of the peak is other processes already
// running. Lower it to cap the memory of a busy machine.
const MAX_PARALLEL = Number(process.env.MAX_PARALLEL ?? WIDTHS.length);
if (!Number.isInteger(MAX_PARALLEL) || MAX_PARALLEL < 1) throw new Error(`MAX_PARALLEL="${process.env.MAX_PARALLEL}" must be a whole number of at least 1`);

const SERVER_WAIT_MS = 180_000;

// The server this script started (the Expo web dev server or the static server) and the `expo export` child of
// --prod. Each runs in its own process group, so one signal stops it and its children.
let server = null;
let exporter = null;

function signalChildGroups(signal) {
  if (exporter) signalExpoGroup(exporter, signal);
  if (server) signalExpoGroup(server, signal);
}

async function stopServer() {
  if (exporter) {
    await stopExpoWeb(exporter);
    exporter = null;
  }
  if (!server) return;
  await stopExpoWeb(server);
  server = null;
}

// Starts the server this run checks against, on PORT. By default it is the Expo web dev server (see
// spawnExpoWeb); `--prod` exports the production web bundle once (`npx expo export -p web`,
// EXPO_PUBLIC_E2E=1 so the test hooks are in the bundle) into a folder named after the port, so runs on
// different ports never share one, and serves it with scripts/lib/static-server.mjs. Resolves "up",
// "exited" or "timeout" (see waitForExpoWeb).
async function startServer(logPath) {
  if (DEV) {
    server = spawnExpoWeb({ root: ROOT, port: PORT, logPath });
    return waitForExpoWeb(server, BASE, SERVER_WAIT_MS);
  }
  const outDir = process.env.EXPORT_DIR ?? join(tmpdir(), `layout-check-web-export-${PORT}`);
  const exportedAt = Date.now();
  exporter = spawnExpoExport({ root: ROOT, outDir, logPath });
  const code = await exporter.done;
  exporter = null;
  if (code !== 0) {
    console.error(`expo export failed (exit ${code}). Server log: ${logPath}`);
    return "exited";
  }
  console.log(`Exported the production web bundle to ${outDir} in ${Math.round((Date.now() - exportedAt) / 1000)}s.`);
  server = spawnStaticServer({ dir: outDir, port: PORT, logPath });
  return waitForExpoWeb(server, BASE, SERVER_WAIT_MS);
}

// The scenarios this run visits, in order, from the shared module (scripts/lib/scenarios.mjs).
const SCREENS = buildScreens({ integrated: INTEGRATED });

// Runs in the browser. Checks the header of a character sheet for a long name. At phone widths the name
// cannot fit its row, so it must be clipped and end with an ellipsis; at wide widths a long name can
// legitimately fit, so only an unclipped overflow is a violation there. The race/class line under the name
// must show whole — class level included — at every width, and neither may stick out of the screen or
// overflow its row. Returns one message per violation.
function findHeaderNameViolations({ name, width }) {
  const leaves = [...document.querySelectorAll("*")].filter((e) => e.children.length === 0 && e.getBoundingClientRect().height > 0);
  const nameEl = leaves.find((e) => e.textContent.trim() === name);
  if (!nameEl) return [`header name "${name.slice(0, 40)}" is not on the screen`];
  const badgeText = leaves.filter((e) => /^(Lvl \d+|\d+\/\d+.*)$/.test(e.textContent.trim()) && e.getBoundingClientRect().top < 80);
  const out = [];
  const nr = nameEl.getBoundingClientRect();
  const cs = getComputedStyle(nameEl);
  if (cs.textOverflow !== "ellipsis" || cs.overflow !== "hidden") out.push(`header name has no ellipsis (text-overflow: ${cs.textOverflow}, overflow: ${cs.overflow})`);
  if (width < 768 && nameEl.scrollWidth <= nameEl.clientWidth)
    out.push(`header name is not clipped at ${width}px (${nameEl.scrollWidth}px of text in ${nameEl.clientWidth}px)`);
  // The name either fits its row or is clipped with an ellipsis inside it; at wide widths a long name can
  // legitimately fit, so clipping is required only when the text would overflow the row it sits in.
  const rowRight = (nameEl.parentElement ?? nameEl).getBoundingClientRect().right;
  if (nameEl.scrollWidth > nameEl.clientWidth && nr.right > rowRight + 1)
    out.push(`header name overflows its row unclipped (text ${nameEl.scrollWidth}px in ${nameEl.clientWidth}px, right edge ${Math.round(nr.right)} over row right ${Math.round(rowRight)})`);
  if (nr.right > window.innerWidth + 1) out.push(`header name sticks out of the screen by ${Math.round(nr.right - window.innerWidth)}px`);
  for (const badge of badgeText) {
    const br = (badge.parentElement ?? badge).getBoundingClientRect();
    if (nr.right > br.left + 1 && nr.left < br.right - 1) out.push(`header name overlaps the badge "${badge.textContent.trim().slice(0, 20)}" by ${Math.round(nr.right - br.left)}px`);
  }
  // The race/class line under the name: fully visible (no truncation), ending in the class level.
  const header = document.querySelector('[data-testid="sheet-header"]');
  const sub = header ? leaves.filter((e) => header.contains(e)).find((e) => e.textContent.includes("•")) : null;
  if (!sub) out.push("the header's race/class line is not on the screen");
  else {
    const sr = sub.getBoundingClientRect();
    if (sub.scrollWidth > sub.clientWidth + 1)
      out.push(`the header race/class line is truncated (${sub.scrollWidth}px of text in ${sub.clientWidth}px): "${sub.textContent.trim()}"`);
    if (!/• [^•]*\d+( • [^•]+)?$/.test(sub.textContent.trim()))
      out.push(`the header race/class line lost the class level: "${sub.textContent.trim()}"`);
    if (sr.right > window.innerWidth + 1) out.push(`the header race/class line sticks out of the screen by ${Math.round(sr.right - window.innerWidth)}px`);
  }
  return out;
}

// Runs in the browser. Native Text defaults to flexShrink 0 and the web's does not, so a title that wraps in
// this web check runs into its badge, counter or button on a phone. Forces flexShrink 0 on the children of every
// row (flex, space-between, two or more children) and tags those rows. Returns how many rows it tagged.
function forceNoShrinkRows() {
  let tagged = 0;
  for (const row of document.querySelectorAll("*")) {
    if (row.hasAttribute("data-noshrink") || row.children.length < 2) continue;
    const cs = getComputedStyle(row);
    if (cs.display !== "flex" || cs.flexDirection !== "row" || cs.justifyContent !== "space-between") continue;
    row.setAttribute("data-noshrink", "");
    for (const kid of row.children) {
      kid.dataset.prevShrink = kid.style.flexShrink;
      kid.style.flexShrink = "0";
    }
    tagged++;
  }
  return tagged;
}

// Runs in the browser. Undoes forceNoShrinkRows.
function restoreNoShrinkRows() {
  for (const row of document.querySelectorAll("[data-noshrink]")) {
    row.removeAttribute("data-noshrink");
    for (const kid of row.children) {
      kid.style.flexShrink = kid.dataset.prevShrink ?? "";
      delete kid.dataset.prevShrink;
    }
  }
}

// Checks the rows of the open page as native Text lays them out. Only Builder screens: the rows there are
// the ones the sibling rule (CODING_STANDARDS section 7) covers.
async function checkNoShrinkRows(page, screen) {
  if (!screen.name.startsWith("Builder")) return [];
  await page.evaluate(forceNoShrinkRows);
  const out = [];
  try {
    for (const row of await page.$$("[data-noshrink]")) out.push(...(await page.evaluate(findLayoutViolations, row)));
  } finally {
    await page.evaluate(restoreNoShrinkRows);
  }
  return out.map((v) => `row, native text (flexShrink 0): ${v}`);
}

// Runs in the browser. True when the race card titled `name` has a plain row under its "Subraces / Variants:" label:
// the row for the race's own form, which is the card's title text inside that box.
function findPlainRaceRow(name) {
  const leaves = [...document.querySelectorAll("*")].filter((e) => e.children.length === 0);
  const title = leaves.find((e) => e.textContent.trim() === name);
  for (let card = title?.parentElement; card; card = card.parentElement) {
    const label = [...card.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim() === "Subraces / Variants:");
    if (label) return [...label.parentElement.querySelectorAll("*")].some((e) => e.children.length === 0 && e.textContent.trim() === name);
  }
  return false;
}

// Runs in the browser. The open modal dialog whose title is `title`, or null.
function findDialog(title) {
  const el = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim() === title);
  return el?.closest('[role="dialog"]') ?? null;
}

// The text of the smallest element that holds both needles: the card that shows a title and one of its spells.
function smallestTextWith([first, second]) {
  let best = "";
  for (const element of document.querySelectorAll("*")) {
    const text = element.innerText ?? "";
    if (text.includes(first) && text.includes(second) && (best === "" || text.length < best.length)) best = text;
  }
  return best;
}

// Runs in the browser. The tab content under the review notices box whose count row reads `count`: the element after the
// notices box, or null when that box is not on the screen. Its height and bottom edge are what the tab content gets.
function findTabContentBelowNotices(count) {
  const leaf = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim() === count);
  const header = leaf?.closest('button, [role="button"]');
  const content = header?.parentElement?.parentElement?.nextElementSibling;
  if (!content) return null;
  const r = content.getBoundingClientRect();
  return { height: r.height, bottom: r.bottom, viewport: window.innerHeight };
}

// Runs in the browser. The vertical gaps between neighbouring review Dismiss buttons, top to bottom.
function findDismissGaps() {
  const boxes = [...document.querySelectorAll('[aria-label^="Dismiss "]')]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.height > 0)
    .sort((a, b) => a.top - b.top);
  return boxes.slice(1).map((r, i) => r.top - boxes[i].bottom);
}

// Whether the first element the locator matches is visible, skipping matches inside the flow's identity
// side column. At 1024px and up that column repeats the character's abilities, subrace and background, so a
// step's own absence checks must not read its subtree; every other check (overflow, squeeze, fitsWidth,
// texts) still covers the column.
async function firstVisibleOutsideIdentitySide(locator) {
  for (const handle of await locator.elementHandles()) {
    const insideSide = await handle.evaluate((el) => document.querySelector('[data-testid="flow-identity-side"]')?.contains(el) ?? false);
    if (insideSide) continue;
    return await handle.isVisible();
  }
  return false;
}

// Runs in the browser. Whether the sheet's left rail (testID sheet-tab-rail) holds a visible button
// (a <button> or [role="button"]) with the given aria-label.
function findRailButton(label) {
  const rail = document.querySelector('[data-testid="sheet-tab-rail"]');
  if (!rail) return false;
  return [...rail.querySelectorAll("button, [role=\"button\"]")].some(
    (b) => b.getAttribute("aria-label") === label && b.getBoundingClientRect().height > 0,
  );
}

// Checks what a picker screen must show that the layout rules cannot see: texts, input placeholders and
// accessibility labels on the page (`labels` present, `absentLabels` gone), buttons inside the sheet's
// left rail (`railLabels`), and (`plainRaceRow`) the plain race row. Returns one message per missing control.
async function checkExpected(page, expect) {
  const out = [];
  if (expect.cardWithout) {
    const { title, spell, rows } = expect.cardWithout;
    const card = await page.evaluate(smallestTextWith, [title, spell]);
    if (card === "") out.push(`no "${title}" card shows "${spell}"`);
    for (const row of rows) {
      if (card.includes(row)) out.push(`the "${title}" card shows "${row}"`);
    }
  }
  // Present controls are waited for as conditions (the screen can render them a beat after its ready
  // text); absent ones are read once, after the settle.
  for (const text of expect.texts ?? []) {
    if (!(await page.getByText(text, { exact: true }).first().waitFor({ state: "visible", timeout: 5000 }).then(() => true).catch(() => false)))
      out.push(`missing "${text}"`);
  }
  // A pattern for text that varies with a roll (a card's outcome), where the exact text is not known in advance.
  for (const pattern of expect.textsMatching ?? []) {
    if (!(await page.getByText(pattern).first().waitFor({ state: "visible", timeout: 5000 }).then(() => true).catch(() => false)))
      out.push(`missing text matching ${pattern}`);
  }
  for (const placeholder of expect.placeholders ?? []) {
    if (!(await page.getByPlaceholder(placeholder).first().waitFor({ state: "visible", timeout: 5000 }).then(() => true).catch(() => false)))
      out.push(`missing the input with placeholder "${placeholder}"`);
  }
  // Every absent item is sampled over the same quiet window, the windows running side by side.
  const absentChecks = [
    ...(expect.absent ?? []).map((text) => ({
      shown: () => firstVisibleOutsideIdentitySide(page.getByText(text, { exact: true })),
      message: `"${text}" is shown but should not be`,
    })),
    ...(expect.absentMatching ?? []).map((pattern) => ({
      shown: () => firstVisibleOutsideIdentitySide(page.getByText(pattern)),
      message: `text matching ${pattern} is shown but should not be`,
    })),
    ...(expect.absentLabels ?? []).map((label) => ({
      shown: async () => (await page.getByLabel(label).count()) > 0,
      message: `the control labelled "${label}" is present but should not be`,
    })),
  ];
  const absentResults = await Promise.all(absentChecks.map((check) => assertAbsentFor(check.shown)));
  absentChecks.forEach((check, i) => {
    if (!absentResults[i]) out.push(check.message);
  });
  for (const label of expect.labels ?? []) {
    if (!(await page.getByLabel(label).first().waitFor({ state: "visible", timeout: 5000 }).then(() => true).catch(() => false)))
      out.push(`missing the control labelled "${label}"`);
  }
  for (const label of expect.railLabels ?? []) {
    if (!(await page.evaluate(findRailButton, label))) out.push(`the sheet tab rail has no visible button labelled "${label}"`);
  }
  for (const text of expect.disabled ?? []) {
    const { disabled, state } = await page.evaluate(buttonDisabled, text);
    if (disabled !== true) out.push(`"${text}" is not disabled (${state})`);
  }
  for (const text of expect.enabled ?? []) {
    const { disabled, state } = await page.evaluate(buttonDisabled, text);
    if (disabled !== false) out.push(`"${text}" is not enabled (${state})`);
  }
  if (expect.tabContentBelowNotices) {
    const { count, minHeight } = expect.tabContentBelowNotices;
    const box = await page.evaluate(findTabContentBelowNotices, count);
    if (!box) out.push(`no tab content found below the "${count}" notices box`);
    else {
      if (box.height < minHeight) out.push(`tab content below the notices is ${Math.round(box.height)}px tall, under ${minHeight}px`);
      if (box.bottom > box.viewport + 1) out.push(`tab content below the notices ends ${Math.round(box.bottom - box.viewport)}px below the window`);
    }
  }
  if (expect.dismissGapMin !== undefined) {
    const gaps = await page.evaluate(findDismissGaps);
    if (gaps.length === 0) out.push("no two Dismiss rows to compare");
    else if (Math.min(...gaps) < expect.dismissGapMin) out.push(`Dismiss buttons are ${Math.round(Math.min(...gaps))}px apart, under ${expect.dismissGapMin}px`);
  }
  if (expect.fitsWidth) {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 0) out.push(`the page scrolls sideways by ${overflow}px`);
  }
  if (expect.plainRaceRow && !(await page.evaluate(findPlainRaceRow, expect.plainRaceRow))) {
    out.push(`no plain "${expect.plainRaceRow}" row under "Subraces / Variants:"`);
  }
  return out;
}

// Visits one screen of SCREENS and checks it. Returns the number of violations (or 1 if it never became ready).
async function visitScreen(page, width, screen, state) {
  const prefix = `[${width}px ${screen.name}]`;
  const shotFile = join(SHOTS, `${screen.name.replace(/\W+/g, "-")}-${width}.png`);
  const ready = screen.modal ?? screen.ready;
  const readyLocator = typeof ready === "string" ? page.getByText(ready, { exact: true }) : page.getByText(ready);
  try {
    if (screen.modal || screen.fresh || state.route !== screen.route) {
      await gotoApp(page, `${BASE}${screen.route}`);
    }
    for (const tab of screen.tabs ?? []) {
      await page.getByText(tab, { exact: true }).first().click();
      await settle(page);
    }
    if (screen.open) await playSteps(page, screen.open);
    await readyLocator.first().waitFor({ state: "visible", timeout: 10000 });
  } catch {
    console.log(`${prefix} did not show ${typeof ready === "string" ? `"${ready}"` : ready} in time`);
    await page.screenshot({ path: shotFile }).catch(() => {});
    state.route = null;
    return 1;
  }
  if (screen.scrollTo) {
    await page.evaluate((needle) => {
      const el = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && (e.textContent || "").includes(needle));
      el?.scrollIntoView({ block: "center" });
    }, screen.scrollTo);
  }
  // A modal's dialog wrapper mounts a beat after its content, so wait for the wrapper that holds the title. A
  // modal opened over another one (the concentration save over the HP box) must not pass on the other's wrapper.
  if (screen.modal) await page.waitForFunction(findDialog, screen.modal, { timeout: 10000 }).catch(() => {});
  await settle(page, screen.modal ? '[role="dialog"]' : "body");
  state.route = screen.modal ? null : screen.route;
  let violations;
  if (screen.modal) {
    const root = await page.evaluateHandle(findDialog, screen.modal);
    if (!root.asElement()) {
      console.log(`${prefix} modal "${screen.modal}" not found`);
      await page.screenshot({ path: shotFile }).catch(() => {});
      return 1;
    }
    violations = await page.evaluate(findLayoutViolations, root);
    violations = [...violations, ...(await checkModalShape(page, width))];
  } else {
    violations = await page.evaluate(findLayoutViolations, null);
  }
  violations = [...violations, ...(await checkNoShrinkRows(page, screen))];
  // The DOM nested-button check runs on every visited screen, so it covers the React dev-mode console
  // error on its own when the run serves the production bundle (--prod), which does not log it.
  violations = [...violations, ...(await page.evaluate(findNestedButtonViolations, ""))];
  if (screen.headerName) violations = [...violations, ...(await page.evaluate(findHeaderNameViolations, { name: screen.headerName, width }))];
  if (screen.expect) violations = [...violations, ...(await checkExpected(page, screen.expect))];
  for (const v of violations) console.log(`${prefix} ${v}`);
  // The scenario's screenshot is written only when it failed or SHOTS_ONLY / shot: true selects it.
  if (violations.length > 0 || shotWanted(screen)) await page.screenshot({ path: shotFile });
  return violations.length;
}

// Visits the screens in SCREENS that ONLY selects, on one width's context.
async function checkScreens(ctx, width, variant) {
  const page = await ctx.newPage();
  const state = { route: null };
  let failures = 0;
  for (const screen of SCREENS) {
    if ((screen.seed ?? null) !== variant || !selected(screen.name)) continue;
    failures += await visitScreen(page, width, applyWideOverride(screen, width), state);
  }
  await closePage(page);
  return failures;
}



// Each module in scripts/layout-checks/ (imported in file-name order) exports `checks`, appended in that order.
const CHECK_MODULES_DIR = join(ROOT, "scripts", "layout-checks");
const checkModules = [];
for (const file of fs.readdirSync(CHECK_MODULES_DIR).filter((name) => name.endsWith(".mjs")).sort()) {
  checkModules.push(await import(pathToFileURL(join(CHECK_MODULES_DIR, file)).href));
}
// An entry with `integrated: true` runs only with --integrated, `integrated: false` only on the SRD Baseline; without the flag it runs on both.
const EXTRA_CHECKS = checkModules.flatMap((mod) => mod.checks).filter(
  (check) => check.integrated === undefined || check.integrated === INTEGRATED,
);

// Every scenario name of this run: the SCREENS entries of the active catalog, then the extra checks.
function scenarioNames() {
  return [...SCREENS.map((screen) => screen.name), ...EXTRA_CHECKS.map((check) => check.name)];
}

// Whether ONLY visits the scenario `name` (every scenario when ONLY is empty).
function selected(name) {
  return ONLY.length === 0 || ONLY.some((term) => name.toLowerCase().includes(term));
}

// The ONLY terms that no scenario name contains. Such a term is a typo, so it fails the run instead of visiting nothing.
function unmatchedOnlyTerms() {
  const names = scenarioNames().map((name) => name.toLowerCase());
  return ONLY.filter((term) => !names.some((name) => name.includes(term)));
}

// Runs every check at one width. The screens that name a seed variant run on their own context, seeded with it.
async function checkWidth(browser, seed, width) {
  let failures = await checkWidthSeeded(browser, seed, width, null);
  for (const variant of Object.keys(SEED_VARIANTS)) {
    if (SCREENS.some((screen) => screen.seed === variant && selected(screen.name))) {
      failures += await checkWidthSeeded(browser, SEED_VARIANTS[variant](seed), width, variant);
    }
  }
  return failures;
}

// One browser context at one width, seeded with `seed`: the default screens (variant null) and, for null only, the extra checks.
// Returns the number of violations.
async function checkWidthSeeded(browser, seed, width, variant) {
  const startedAt = Date.now();
  const ctx = await browser.newContext({ viewport: { width, height: 851 }, deviceScaleFactor: DSF, hasTouch: true, isMobile: true });
  // React logs "<button> cannot contain a nested <button>" as a console error when a pressable with a
  // button role wraps another one; collect those from every page of this width and fail the run on them.
  // Each entry names the page URL: the page may be closed by the time the run reports it, so no screenshot.
  const nestedConsoleErrors = [];
  ctx.on("page", (page) => {
    page.on("console", (msg) => {
      if (msg.type() === "error" && /cannot contain a nested/i.test(msg.text())) {
        nestedConsoleErrors.push({ text: msg.text().slice(0, 120), url: page.url() });
      }
    });
  });
  try {
    await ctx.addInitScript(seedBrowser, seed);
    let failures = await checkScreens(ctx, width, variant);
    if (variant === null) for (const check of EXTRA_CHECKS) if (selected(check.name)) failures += await check.run(ctx, width, check);
    const seen = new Set();
    for (const { text, url } of nestedConsoleErrors) {
      if (seen.has(text)) continue;
      seen.add(text);
      failures++;
      console.log(`[${width}px] console error: ${text} (page ${url})`);
    }
    return failures;
  } finally {
    // Failure screenshots still being written are awaited before the context they belong to closes.
    await Promise.allSettled([...failureShotsPending]);
    await ctx.close();
    console.log(`[${width}px] checks done in ${Math.round((Date.now() - startedAt) / 1000)}s`);
  }
}

// Runs every check at every width, MAX_PARALLEL widths at a time (a pool, so a width's context is closed before
// the next one opens). Returns the number of violations.
async function runChecks(browser) {
  const seed = buildSeed({ root: ROOT, integrated: INTEGRATED });
  setActiveSeed(seed);
  const queue = [...WIDTHS];
  let failures = 0;
  const worker = async () => {
    while (queue.length > 0) {
      // Await first: `failures += await ...` reads the total before the await and a parallel worker's
      // count added meanwhile is lost.
      const widthFailures = await checkWidth(browser, seed, queue.shift());
      failures += widthFailures;
    }
  };
  await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL, WIDTHS.length) }, worker));
  return failures;
}

let browser = null;

// Stops the browser and the server this script started, then exits with `code`.
async function shutdown(code) {
  await browser?.close().catch(() => {});
  await stopServer();
  process.exit(code);
}

async function main() {
  if (process.argv.includes("--list")) {
    console.log(JSON.stringify(SCREENS.map((screen) => screen.name), null, 2));
    return 0;
  }
  const unmatched = unmatchedOnlyTerms();
  if (unmatched.length > 0) {
    console.error(`ONLY matches no scenario: ${unmatched.map((term) => `"${term}"`).join(", ")}. Scenarios in this run: ${scenarioNames().join(", ")}`);
    return 2;
  }
  fs.mkdirSync(SHOTS, { recursive: true });
  try {
    browser = await chromium.launch();
  } catch (error) {
    console.error(`Could not launch Chromium (${error.message.split("\n")[0]}).\nInstall it once with: npx playwright install chromium`);
    return 2;
  }
  const logPath = join(SHOTS, "expo-server.log");
  if ((await httpStatus(BASE)) > 0) {
    // --prod checks the export it builds, so another server on BASE would be tested instead of the export.
    if (!DEV) {
      console.error(`Something already answers at ${BASE}. --prod needs the port free: stop that server or set BASE to another URL.`);
      return 2;
    }
    console.log(`Using the server already running at ${BASE}. If it started before your latest code change it may be stale; stop it and rerun to test fresh code.`);
  } else {
    console.log(`Starting ${DEV ? "the Expo web dev server" : "a static server over a fresh production export"} on port ${PORT} (log: ${logPath}).`);
    const state = await startServer(logPath);
    if (state !== "up") {
      console.error(
        state === "exited"
          ? `The server stopped before it answered 200 at ${BASE}. Server log: ${logPath}`
          : `No server answered 200 at ${BASE} within ${SERVER_WAIT_MS / 1000} s. Server log: ${logPath}`,
      );
      return 2;
    }
  }
  console.log(`Catalog: ${INTEGRATED ? "integrated (seeded)" : "SRD Baseline"}`);
  const failures = await runChecks(browser);
  console.log(failures === 0 ? "GREEN: no layout violations" : `RED: ${failures} violations`);
  return failures === 0 ? 0 : 1;
}

for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143]]) process.on(signal, () => shutdown(code));
// Last resort on any exit path: the server's process group must not outlive this script.
process.on("exit", () => signalChildGroups("SIGKILL"));

main().then(
  (code) => {
    // Stop the server and browser in one place: the `finally` equivalent for every return path above.
    return shutdown(code);
  },
  (error) => {
    console.error(error);
    return shutdown(1);
  },
);
