// Responsive layout check at phone widths. Visits every screen in the shared scenario list from
// scripts/lib/scenarios.mjs (the character tabs and the
// Builder subtabs, including the race picker for a character with no race, the background picker and the
// Custom Background creator for one with no background, home, settings, and the Rest, Conditions and Create
// New Folder modals), the hit point modal (from the Stats HP number and the header HP badge), and the Active
// Wild Shape box (Stats tab, header badge, Features tab), and how modals close. On phone widths every modal
// is a bottom sheet: flush with the bottom edge with a strip of background above it, a drag handle labelled
// "Close" instead of a ✕, closing on backdrop tap, Escape, the handle and a swipe down; on wide screens a
// centred dialog of at most about 560px with a ✕. Closing paths of a modal holding unsaved input ask
// "Discard changes?" first. The Actions tab's roll badges roll attacks and damage from the ledger (the
// advantage roll sheet through the keyboard path, critical damage after a forced natural 20) without
// changing the stored character. The helpers that start the
// app and seed it are in scripts/lib/app-driver.mjs (see docs/agents/driving-the-app.md).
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
// The extra checks are the INLINE_CHECKS below plus one module per area in scripts/layout-checks/ (a `checks` array
// of { name, run, shot? }): a new check goes in its area's module, or in a new `*.mjs` file there. The shared helpers
// are in scripts/lib/layout-support.mjs.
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
import { buildScreens, buildSeed, CHARACTER_ID, DRAFT_ID, EDIT_BUILD_ID } from "./lib/scenarios.mjs";
import { applyWideOverride } from "./lib/scenario-override.mjs";
import { playSteps } from "./lib/web-steps.mjs";
import { ACCENT_PALETTES } from "../src/constants/theme.ts";
import { rollAccentId } from "../src/rules/rollColors.ts";
import {
  ACTIVE_SEED,
  BASE,
  DSF,
  INTEGRATED,
  ROOT,
  SHOTS,
  SINGLE_RUN_WIDTH,
  WIDTHS,
  assertAbsentFor,
  checkModalShape,
  closePage,
  failureShotsPending,
  findLayoutViolations,
  findNestedButtonViolations,
  gotoApp,
  hexToRgbString,
  maybeShot,
  setActiveSeed,
  settle,
  shotFailed,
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

// Waits until the saved settings hold the dice animation `mode`. The Options screen shows a choice at once but saves it
// through an async write queue; a reload, or closing the page, before that write lands starts the next page from the old
// setting. Resolves false when the setting is not saved within the timeout.
function waitForSavedDiceAnimation(page, mode) {
  return page
    .waitForFunction(
      (m) => {
        try {
          return JSON.parse(localStorage.getItem("@dnd5e_app_settings") ?? "null")?.diceAnimation === m;
        } catch {
          return false;
        }
      },
      mode,
      { timeout: 10000, polling: 50 },
    )
    .then(() => true)
    .catch(() => false);
}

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

// Runs in the browser. Whether the button labelled `text` is disabled, read from the aria-disabled that the Button
// sets on its touch target (the element with a tabindex). Null when no such label is on the page; `state` says what was read.
function buttonDisabled(text) {
  const el = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.includes(text));
  const target = el?.closest("[tabindex]");
  if (!target) {
    const near = [...document.querySelectorAll("*")].filter((e) => e.children.length === 0 && /Claim|Choose|Starting|Equipment/.test(e.textContent)).map((e) => e.textContent).slice(0, 10);
    return { disabled: null, state: `no button with that label; near: ${near.join(" | ")}` };
  }
  const aria = target.getAttribute("aria-disabled");
  return { disabled: aria === "true", state: `aria-disabled=${aria}` };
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
  // A modal's dialog wrapper mounts a beat after its content, so wait for it before settling on it.
  if (screen.modal) await page.waitForSelector('[role="dialog"]', { state: "attached", timeout: 10000 }).catch(() => {});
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
async function checkScreens(ctx, width) {
  const page = await ctx.newPage();
  const state = { route: null };
  let failures = 0;
  for (const screen of SCREENS) if (selected(screen.name)) failures += await visitScreen(page, width, applyWideOverride(screen, width), state);
  await closePage(page);
  return failures;
}

// Runs in the browser. The rects of the floating dice button and of the flow footer's controls — the wide
// footer (testID flow-wide-footer) holds the identity line (flow-identity-line) and the primary action
// (flow-primary-action); at 1024px and up the identity side column replaces the footer's identity line.
function findDiceButtonVsFlowFooter() {
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
  };
  return {
    button: rect(document.querySelector('[data-testid="dice-button"]')),
    footer: rect(document.querySelector('[data-testid="flow-wide-footer"]')),
    primary: rect(document.querySelector('[data-testid="flow-primary-action"]')),
    identity: rect(document.querySelector('[data-testid="flow-identity-line"]')),
  };
}

// The floating dice button, the tray's Roll Expression field and the session Roll Log at one width: the
// button opens the tray on the sheet; the field takes typed expressions (die buttons append, the modifier
// steps, the Disadvantage / Normal / Advantage choice only for a lone d20, Roll labelled with the text and
// disabled while the text does not parse, with the parser's message under the field); rolls show above the
// button with the right totals and headings; a Roll seeded through the publishing seam reads
// "Kara · Longsword attack" and sits above the tray's Rolls, newest first, when the card is tapped; a reload
// empties the log; on phones the button sits above the flow's bottom primary-action bar, never covering it.
async function checkDiceTrayAndLog(ctx, width, meta) {
  const page = await ctx.newPage();
  // The result-card auto-dismiss below is a setTimeout: the clock lets the check fast-forward past the
  // 8s instead of sleeping through it (real time still flows while installed, so every other wait on
  // this page behaves as usual).
  await page.clock.install();
  const prefix = `[${width}px dice tray]`;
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
  const shot = (name) => join(SHOTS, `DiceTray-${name}-${width}.png`);
  const dialogSel = '[role="dialog"]';
  const cardSel = '[data-testid="result-card"]';

  await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);
  const diceButton = page.getByLabel("Dice tray").first();
  if (!(await diceButton.isVisible())) fail("the floating dice button is not visible on the sheet");
  await diceButton.click();
  await page.waitForSelector(dialogSel, { state: "visible", timeout: 10000 }).catch(() => fail("the tray did not open from the floating button"));
  for (const v of await checkModalShape(page, width)) fail(v);
  await maybeShot(page, shot("tray"), meta);

  // 48dp touch targets: the Dice/Log segments, the mode segments and the removable pool chips.
  const segHeights = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return null;
    const pick = (text) => {
      const el = [...dialog.querySelectorAll('[role="button"],button')].find((e) => e.textContent.trim() === text && e.getBoundingClientRect().height > 0);
      return el ? el.getBoundingClientRect().height : null;
    };
    return { dice: pick("Dice"), log: pick("Log") };
  });
  if (!segHeights) fail("no tray dialog to measure the segment targets");
  else {
    if (segHeights.dice === null || segHeights.dice < 47.5) fail(`the "Dice" segment target is ${segHeights.dice}px tall, under 48dp`);
    if (segHeights.log === null || segHeights.log < 47.5) fail(`the "Log" segment target is ${segHeights.log}px tall, under 48dp`);
  }

  // The tray's Roll Expression field is the pool: die buttons append to it, the modifier stepper moves its
  // trailing modifier, and Roll reads "Roll <text>". Rolling empties it; closing without a Roll keeps it.
  const expression = page.getByLabel("Roll Expression", { exact: true });
  const fieldValue = () => expression.inputValue();
  const reopenTray = async () => {
    await page.getByLabel("Dice tray").first().click();
    await page.waitForSelector(dialogSel, { state: "visible", timeout: 10000 }).catch(() => fail("the tray did not reopen"));
  };
  const setFaces = (faces) => page.evaluate((f) => (window.__setRandomSource ? window.__setRandomSource(f) : "no hook"), faces);
  const cardMarkers = () =>
    page.evaluate(() => {
      const card = document.querySelector('[data-testid="result-card"]');
      if (!card) return null;
      return [...card.querySelectorAll("*")].filter((e) => e.children.length === 0 && /^(Natural 20|Natural 1|Critical)$/.test(e.textContent.trim())).map((e) => e.textContent.trim());
    });
  const cardSources = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="result-source"]')].map((e) => e.textContent));

  // The die count is capped at 100 per expression: 100d20 rolls, 101d20 disables Roll and says why.
  if (width === SINGLE_RUN_WIDTH) {
    await expression.fill("100d20");
    await page.getByText("Roll 100d20", { exact: true }).first().click();
    await page.waitForSelector(cardSel, { state: "visible", timeout: 10000 }).catch(() => fail("rolling 100d20 did not show a result card"));
    await reopenTray();
    await expression.fill("101d20");
    const over = await page.evaluate(buttonDisabled, "Roll 101d20");
    if (over.disabled !== true) fail(`"Roll 101d20" is not disabled over the 100-die cap (${over.state})`);
    if (!(await page.getByText("At most 100 dice per expression (this one has 101)", { exact: true }).isVisible().catch(() => false)))
      fail("no cap message under the field for 101d20");
    await expression.fill("");
  }

  // The empty field: Roll is disabled with no message, and the Advantage choice is absent.
  const emptyRoll = await page.evaluate(buttonDisabled, "Roll");
  if (emptyRoll.disabled !== true) fail(`"Roll" is not disabled while the field is empty (${emptyRoll.state})`);
  if (!(await assertAbsentFor(async () => (await page.getByText("Advantage", { exact: true }).count()) > 0))) fail('"Advantage" shows for an empty field');

  // Typing 2d6+3 and tapping d8 appends the die; the Roll button reads the text and rolls it.
  await expression.fill("2d6+3");
  await page.getByLabel("Add d8", { exact: true }).click();
  await settle(page);
  if ((await fieldValue()) !== "2d6+3+d8") fail(`after typing 2d6+3 and tapping d8 the field reads "${await fieldValue()}", expected "2d6+3+d8"`);
  if (!(await assertAbsentFor(async () => (await page.getByText("Advantage", { exact: true }).count()) > 0))) fail('"Advantage" shows for 2d6+3+d8');
  const rollLabel = "Roll 2d6+3+d8";
  const enabled = await page.evaluate(buttonDisabled, rollLabel);
  if (enabled.disabled !== false) fail(`"${rollLabel}" is not enabled (${enabled.state})`);
  await page.getByText(rollLabel, { exact: true }).first().click();

  // The tray rolled the text and closed; the result card shows the Roll, headed by its own text.
  await page.waitForSelector(cardSel, { state: "visible", timeout: 10000 }).catch(() => fail("no result card after the tray roll"));
  const roll = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="result-card"]');
    if (!card) return null;
    const chips = [...card.querySelectorAll('[data-testid="die-chip"]')].map((chip) => chip.textContent ?? "");
    const modifier = card.querySelector('[data-testid="result-modifier"]')?.textContent ?? "";
    const total = card.querySelector('[data-testid="result-total"]')?.textContent ?? "";
    const source = card.querySelector('[data-testid="result-source"]')?.textContent ?? "";
    return { chips, modifier, total, source };
  });
  if (!roll) fail("the result card disappeared before it could be read");
  else {
    if (roll.source !== "2d6+3+d8") fail(`the result card's source is "${roll.source}", expected "2d6+3+d8"`);
    const faces = roll.chips.map((chip) => Number(/(\d+)d\d+/.exec(chip)?.[1] ?? "NaN"));
    const parsedModifier = Number(/([+-]\d+)/.exec(roll.modifier)?.[1] ?? "NaN");
    const parsedTotal = Number(roll.total);
    if (roll.chips.length !== 3 || faces.some(Number.isNaN) || Number.isNaN(parsedModifier) || Number.isNaN(parsedTotal))
      fail(`the result card does not show three die chips, a modifier and a total: ${JSON.stringify(roll)}`);
    else if (parsedTotal !== faces.reduce((sum, face) => sum + face, 0) + parsedModifier)
      fail(`the result total ${parsedTotal} is not the faces ${faces.join("+")} ${roll.modifier}`);
  }

  // The Roll emptied the field.
  await reopenTray();
  if ((await fieldValue()) !== "") fail(`reopening the tray after a Roll reads "${await fieldValue()}", expected an empty field`);
  // Closing without a Roll keeps the text.
  await expression.fill("3d4");
  await page.keyboard.press("Escape");
  await page.waitForSelector(dialogSel, { state: "hidden", timeout: 10000 }).catch(() => fail("Escape did not close the tray"));
  await reopenTray();
  if ((await fieldValue()) !== "3d4") fail(`reopening the tray without a Roll reads "${await fieldValue()}", expected the kept "3d4"`);

  // A leading minus is not a Roll: Roll is disabled and the parser's message shows under the field.
  await expression.fill("-d6");
  const bad = await page.evaluate(buttonDisabled, "Roll -d6");
  if (bad.disabled !== true) fail(`"Roll -d6" is not disabled (${bad.state})`);
  if (!(await page.getByText("A roll cannot start with + or -", { exact: true }).isVisible().catch(() => false)))
    fail("no parse message under the field for -d6");

  // The Disadvantage / Normal / Advantage choice shows for a lone d20 with a modifier, not for 2d6.
  await expression.fill("d20+3");
  if (!(await page.getByText("Advantage", { exact: true }).first().isVisible().catch(() => false))) fail('"Advantage" does not show for d20+3');
  // The mode segments are 48dp targets too.
  const modeHeights = await page.evaluate(() =>
    ["Disadvantage", "Normal", "Advantage"].map((t) => {
      const el = [...document.querySelectorAll('[role="dialog"] [role="button"], [role="dialog"] button')].find((e) => e.textContent.trim() === t && e.getBoundingClientRect().height > 0);
      return el ? el.getBoundingClientRect().height : null;
    }),
  );
  for (const [i, h] of modeHeights.entries()) {
    if (h === null || h < 47.5) fail(`the "${["Disadvantage", "Normal", "Advantage"][i]}" mode segment is ${h}px tall, under 48dp`);
  }
  await expression.fill("2d6");
  if (!(await assertAbsentFor(async () => (await page.getByText("Advantage", { exact: true }).count()) > 0))) fail('"Advantage" shows for 2d6');
  // The modifier stepper moves the text's trailing modifier.
  await page.getByLabel("Modifier increase", { exact: true }).click();
  if ((await fieldValue()) !== "2d6+1") fail(`the modifier stepper reads "${await fieldValue()}" after one increase, expected "2d6+1"`);

  // A long expression: the Roll button's title shows at most 28 characters of it and an ellipsis, so the footer stays short.
  await expression.fill(Array.from({ length: 40 }, () => "d6").join("+"));
  const longRoll = await page.evaluate(() => {
    const el = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.startsWith("Roll d6+d6"));
    const target = el?.closest("[tabindex]");
    return target ? { label: el.textContent, height: target.getBoundingClientRect().height } : null;
  });
  if (!longRoll) fail("no Roll button for the 40-die expression");
  else {
    if (longRoll.label.length > "Roll ".length + 28 + 1) fail(`the Roll button title is ${longRoll.label.length} characters for a long expression, expected at most 34`);
    if (longRoll.height >= 120) fail(`the Roll button for a long expression is ${Math.round(longRoll.height)}px tall, expected under 120px`);
  }

  // Two Rolls from one expression: two result blocks, each headed by its own text, and each a d20 test.
  await expression.fill("d20,d20");
  await setFaces([20, 7]);
  await page.getByText("Roll d20,d20", { exact: true }).first().click();
  await page.waitForSelector(cardSel, { state: "visible", timeout: 10000 }).catch(() => fail("no result card after the d20,d20 roll"));
  await page
    .waitForFunction(() => document.querySelectorAll('[data-testid="result-block"]').length === 2, null, { timeout: 10000, polling: 100 })
    .catch(() => fail("the d20,d20 result card does not show two Roll blocks"));
  const sourcesTwo = await cardSources();
  if (JSON.stringify(sourcesTwo) !== JSON.stringify(["d20", "d20"])) fail(`the d20,d20 blocks are headed ${JSON.stringify(sourcesTwo)}, expected ["d20","d20"]`);
  const twoMarkers = await cardMarkers();
  if (JSON.stringify(twoMarkers) !== JSON.stringify(["Natural 20"])) fail(`the d20,d20 card shows ${JSON.stringify(twoMarkers)}, expected ["Natural 20"] for the first Roll only`);
  await setFaces(null);

  // The lone d20 with advantage: the Advantage choice rewrites the text to a(d20,d20)+3 and rolls it.
  await reopenTray();
  await expression.fill("d20+3");
  await page.getByText("Advantage", { exact: true }).first().click();
  if ((await fieldValue()) !== "a(d20,d20)+3") fail(`choosing Advantage reads "${await fieldValue()}", expected "a(d20,d20)+3"`);
  await setFaces([20, 3]);
  await page.getByText("Roll a(d20,d20)+3", { exact: true }).first().click();
  await page.waitForSelector(cardSel, { state: "visible", timeout: 10000 }).catch(() => fail("no result card after the advantage roll"));
  const advSources = await cardSources();
  if (JSON.stringify(advSources) !== JSON.stringify(["a(d20,d20)+3"])) fail(`the advantage card is headed ${JSON.stringify(advSources)}, expected ["a(d20,d20)+3"]`);
  const advMarkers = await cardMarkers();
  if (JSON.stringify(advMarkers) !== JSON.stringify(["Natural 20"])) fail(`the advantage roll shows ${JSON.stringify(advMarkers)}, expected ["Natural 20"]`);
  await setFaces(null);

  // A subtracted die shows a minus sign before its face: d20-d4 has a chip "−3d4" and no other minus.
  await reopenTray();
  await expression.fill("d20-d4");
  await setFaces([15, 3]);
  await page.getByText("Roll d20-d4", { exact: true }).first().click();
  await page.waitForSelector(cardSel, { state: "visible", timeout: 10000 }).catch(() => fail("no result card after the d20-d4 roll"));
  const subtractedChips = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="result-card"] [data-testid="die-chip"]')].map((chip) => chip.textContent ?? ""),
  );
  const minusChips = subtractedChips.filter((text) => text.includes("−"));
  if (minusChips.length !== 1 || !minusChips[0].includes("d4")) fail(`the d20-d4 chips are ${JSON.stringify(subtractedChips)}, expected one minus sign on the d4 chip`);
  await setFaces(null);

  // Seed a "Kara · Longsword attack" Roll through the publishing seam (no screen triggers it yet): the
  // card is replaced by it. The mount time is recorded for the auto-dismiss check below (the installed
  // clock also flows in real time, so only the remaining gap to the 8s mark is fast-forwarded).
  // The mount time is read on the page clock in the same evaluate that seeds the card, so every later
  // reading is on the clock the auto-dismiss timer runs on. Null when the hook is missing.
  const cardMountedAt = await page.evaluate(() => {
    const hook = window.__publishRoll;
    if (typeof hook !== "function") return null;
    const at = Date.now();
    hook({
      roll: { dice: [{ sides: 20, face: 15, dropped: false }], modifier: 5, total: 20 },
      source: "Longsword attack",
      characterName: "Kara",
    });
    return at;
  });
  if (cardMountedAt === null) fail("the test-only publishing hook (window.__publishRoll) is not exposed on a seeded web build");
  else {
    await page
      .waitForFunction(() => document.querySelector('[data-testid="result-source"]')?.textContent?.includes("Kara"), null, { timeout: 10000, polling: 100 })
      .catch(() => fail('the result card was not replaced by the seeded "Kara · Longsword attack" entry'));
    await maybeShot(page, shot("result"), meta);
    // The card's geometry: full width minus the 16px gutters on phones, at most 360px at the bottom-right
    // at wide widths, just above the floating button.
    const geo = await page.evaluate(() => {
      const card = document.querySelector('[data-testid="result-card"]');
      const button = document.querySelector('[data-testid="dice-button"]');
      if (!card || !button) return null;
      const r = card.getBoundingClientRect();
      const b = button.getBoundingClientRect();
      return { left: r.left, right: r.right, width: r.width, bottom: r.bottom, buttonTop: b.top, vw: window.innerWidth };
    });
    if (!geo) fail("no result card or dice button to measure");
    else {
      if (width < 600) {
        if (Math.abs(geo.left - 16) > 1 || Math.abs(geo.right - (geo.vw - 16)) > 1)
          fail(`the result card is not full width minus 16px gutters on a phone (left ${Math.round(geo.left)}, right ${Math.round(geo.right)} of ${geo.vw})`);
      } else {
        if (geo.width > 361) fail(`the result card is ${Math.round(geo.width)}px wide at a wide width, over 360px`);
        if (Math.abs(geo.right - (geo.vw - 16)) > 1) fail("the result card is not at the bottom-right at a wide width");
      }
      if (geo.bottom > geo.buttonTop + 1) fail(`the result card overlaps the floating button (card bottom ${Math.round(geo.bottom)}, button top ${Math.round(geo.buttonTop)})`);
    }
    // The announcement is web's always-mounted live region, whose text carries the roll's heading
    // and total. The card itself is never a live region: it mounts already populated after a
    // dismissal, which screen readers do not reliably announce.
    const region = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="dice-announce-region"]');
      return el ? { live: el.getAttribute("aria-live"), text: (el.textContent ?? "").trim() } : null;
    });
    if (!region) fail("the always-mounted announce live region is missing on web");
    else {
      if (region.live !== "polite") fail(`the announce region's aria-live is ${region.live}, expected "polite"`);
      if (!region.text.includes("Kara") || !region.text.includes("total 20"))
        fail(`the announce region's text is "${region.text}", expected the roll's heading and total`);
    }
    const cardLive = await page.evaluate(() => document.querySelector('[data-testid="result-card"]')?.getAttribute("aria-live") ?? null);
    if (cardLive !== null) fail(`the result card itself is a live region (aria-live ${cardLive}); the announce region is the only one on web`);
    if (!(await page.getByLabel("Kara · Longsword attack, total 20", { exact: true }).first().isVisible().catch(() => false)))
      fail('the result card body is not accessible-labelled "Kara · Longsword attack, total 20"');
    // Tapping the card opens the tray on the Log segment, newest first.
    await page.click('[data-testid="result-card-body"]');
    await page.waitForSelector(dialogSel, { state: "visible", timeout: 10000 }).catch(() => fail("tapping the result card did not open the tray"));
    const headings = await page.evaluate(() => [...document.querySelectorAll('[data-testid="log-entry-heading"]')].map((el) => el.textContent));
    // Newest first, one entry per Roll (a batch in expression order), each headed by its own text.
    // The 100d20 roll above happens only at the narrowest width of the run.
    const expectedHeadings = ["Kara · Longsword attack", "d20-d4", "a(d20,d20)+3", "d20", "d20", "2d6+3+d8", ...(width === SINGLE_RUN_WIDTH ? ["100d20"] : [])];
    if (JSON.stringify(headings) !== JSON.stringify(expectedHeadings))
      fail(`the Roll Log is not newest first, one entry per Roll: ${JSON.stringify(headings)}, expected ${JSON.stringify(expectedHeadings)}`);
    await maybeShot(page, shot("log"), meta);
    await page.keyboard.press("Escape");
    await page.waitForSelector(dialogSel, { state: "hidden", timeout: 10000 }).catch(() => fail("Escape did not close the tray"));
    // A card without a follow-up still auto-dismisses after about 8s — and the announce region
    // stays mounted afterwards, so the next Roll changes its text instead of mounting a populated one.
    if (width === SINGLE_RUN_WIDTH) {
      // The auto-dismiss timer runs from the card's mount on the page clock. Real time keeps flowing while
      // the clock is installed, so each forward covers only the gap from the page's current reading to the
      // target: the card must be shown at 7000ms after its mount and gone at 8600ms after it.
      const elapsedNow = async () => (await page.evaluate(() => Date.now())) - cardMountedAt;
      const elapsed = await elapsedNow();
      if (elapsed > 7000) {
        fail(`the result card's first check starts ${elapsed}ms after its mount, past the 7000ms mark: the page took too long to reach it`);
      } else {
        if (elapsed < 7000) await page.clock.fastForward(7000 - elapsed);
        if ((await page.locator(cardSel).count()) === 0) fail("the result card auto-dismissed before 7000ms of page time");
        const gap = 8600 - (await elapsedNow());
        if (gap > 0) await page.clock.fastForward(gap);
        const gone = await assertAbsentFor(async () => (await page.locator(cardSel).count()) > 0);
        if (!gone) fail("the result card without a follow-up did not auto-dismiss by 8600ms after its mount");
      }
      const regionAfter = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="dice-announce-region"]');
        return el ? { live: el.getAttribute("aria-live"), text: (el.textContent ?? "").trim() } : null;
      });
      if (!regionAfter) fail("after the card auto-dismissed the announce live region unmounted; it must stay mounted");
      else if (regionAfter.live !== "polite" || regionAfter.text !== "")
        fail(`after the auto-dismiss the announce region reads aria-live ${regionAfter.live} text "${regionAfter.text}", expected "polite" with cleared text`);
    }
  }

  // A reload empties the log: it is session app state, never stored.
  await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);
  await page.getByLabel("Dice tray").first().click();
  await page.waitForSelector(dialogSel, { state: "visible", timeout: 10000 }).catch(() => fail("the tray did not reopen after the reload"));
  await page.getByText("Log", { exact: true }).first().click();
  await settle(page);
  if (!(await page.getByText("No rolls yet.", { exact: true }).first().isVisible().catch(() => false)))
    fail("after a reload the Roll Log is not empty");
  await maybeShot(page, shot("log-empty"), meta);
  await closePage(page);

  // The padding follows the flow's own layout, whose wide breakpoint is FLOW_WIDE_MIN_WIDTH (768) in
  // src/components/creationFlow/FlowShell.tsx: below it the flow shows its bottom primary-action bar and
  // the button sits above that bar, never covering it, while the step scroll content pads its bottom by
  // the button's 56dp plus its 16dp gap so the button never covers the last rows; at 768px and up the flow
  // is wide and adds no extra bottom padding.
  {
    const flowPage = await ctx.newPage();
    await gotoApp(flowPage, `${BASE}/levelup/${EDIT_BUILD_ID}`);
    await flowPage.getByText(/Fighter/).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => fail("the Level-Up Flow did not load"));
    if (width < 768) {
      const geo = await flowPage.evaluate(() => {
        const bar = document.querySelector('[data-testid="levelup-bottom-bar"]');
        const button = document.querySelector('[data-testid="dice-button"]');
        if (!bar || !button) return null;
        const barRect = bar.getBoundingClientRect();
        const buttonRect = button.getBoundingClientRect();
        return { barTop: barRect.top, buttonBottom: buttonRect.bottom, buttonVisible: buttonRect.height > 0 && buttonRect.width > 0 };
      });
      if (!geo) fail("no bottom bar or dice button found in the Level-Up Flow");
      else {
        if (!geo.buttonVisible) fail("the dice button is not visible in the Level-Up Flow");
        if (geo.buttonBottom > geo.barTop + 1)
          fail(`the dice button covers the flow's bottom bar (button bottom ${Math.round(geo.buttonBottom)} over bar top ${Math.round(geo.barTop)})`);
      }
    }
    const scrollPad = await flowPage.evaluate(() => {
      const scroller = document.querySelector('[data-testid="levelup-step-scroll"]');
      if (!scroller) return null;
      let max = 0;
      for (const el of [scroller, ...scroller.querySelectorAll("*")]) {
        const p = parseFloat(getComputedStyle(el).paddingBottom) || 0;
        if (p > max) max = p;
      }
      return max;
    });
    if (scrollPad === null) fail("no step scroll content found in the Level-Up Flow");
    else if (width < 768 && scrollPad < 71)
      fail(`the flow's step scroll content pads its bottom by ${Math.round(scrollPad)}px, under the 72dp the floating dice button needs (56dp button + 16dp gap)`);
    else if (width >= 768 && scrollPad >= 71)
      fail(`at ${width}px (wide flow layout) the flow's step scroll content still pads its bottom by ${Math.round(scrollPad)}px for a corner button`);
    await maybeShot(flowPage, join(SHOTS, `DiceTray-flow-${width}.png`), meta);
    await closePage(flowPage);
  }

  // At 768px and up the flow shows its wide footer in the middle column while the floating dice button stays
  // in the viewport's bottom-right corner, so the footer must reserve the button's footprint: the button's
  // rect may intersect neither the footer's primary action nor its identity line — in the Creation Flow and
  // in the Level-Up Flow alike. (Below 768 the bar check above already keeps the button off the bar.)
  if (width >= 768) {
    const flows = [
      ["Creation Flow", `/build/${DRAFT_ID}?step=background`, "Create Custom"],
      ["Level-Up Flow", `/levelup/${EDIT_BUILD_ID}`, /Fighter/],
    ];
    for (const [flowName, route, ready] of flows) {
      const flowPage = await ctx.newPage();
      await gotoApp(flowPage, `${BASE}${route}`);
      const readyLocator = typeof ready === "string" ? flowPage.getByText(ready, { exact: true }) : flowPage.getByText(ready);
      if (!(await readyLocator.first().waitFor({ state: "visible", timeout: 10000 }).then(() => true).catch(() => false))) {
        fail(`${flowName} did not load (${route})`);
      } else {
        const geo = await flowPage.evaluate(findDiceButtonVsFlowFooter);
        if (!geo.button) fail(`no floating dice button in the ${flowName}`);
        else {
          for (const [what, rect] of [["primary action", geo.primary], ["identity line", geo.identity]]) {
            if (!rect) continue;
            const overX = Math.min(geo.button.right, rect.right) - Math.max(geo.button.left, rect.left);
            const overY = Math.min(geo.button.bottom, rect.bottom) - Math.max(geo.button.top, rect.top);
            if (overX > 1 && overY > 1)
              fail(
                `the dice button covers the ${flowName}'s footer ${what} by ${Math.round(overX)}x${Math.round(overY)}px ` +
                  `(button ${Math.round(geo.button.left)},${Math.round(geo.button.top)}-${Math.round(geo.button.right)},${Math.round(geo.button.bottom)} ` +
                  `over ${what} ${Math.round(rect.left)},${Math.round(rect.top)}-${Math.round(rect.right)},${Math.round(rect.bottom)})`,
              );
          }
        }
        await maybeShot(flowPage, join(SHOTS, `DiceTray-flow-footer-${flowName.replace(/\W+/g, "-")}-${width}.png`), meta);
      }
      await closePage(flowPage);
    }
  }
  return failures;
}

// Whether a die's fill ("rgb(r,g,b)") is the accent hex scaled down by one shade factor, as the solid dice
// are lit: the red channel fixes the factor, and the other two channels must follow it.
function isAccentShade(fill, hex) {
  const m = /^rgb\((\d+),(\d+),(\d+)\)$/.exec(fill ?? "");
  if (!m) return false;
  const n = Number.parseInt(hex.slice(1), 16);
  const base = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const shade = Number(m[1]) / base[0];
  if (shade < 0.25 || shade > 1.01) return false;
  return [1, 2].every((i) => Math.abs(Number(m[i + 1]) - shade * base[i]) <= 2);
}

// The canvases the dice are drawn on: the Tumble row's (in the result card) and the Throw layer's.
const TUMBLE_CANVAS = '[data-testid="dice-solids"] canvas';
const THROW_CANVAS = '[data-testid="throw-layer"] canvas';

// Runs in the page: the opaque canvas pixels in a 20px disc at the centre of a die's hidden label element
// (its fills, numerals and pips). Its die lies on the canvas at that centre, once it has stopped.
function discPixelsOf({ testId, canvasSel }) {
  const label = document.querySelector(`[data-testid="${testId}"]`);
  const canvas = document.querySelector(canvasSel);
  if (!label || !canvas || canvas.width === 0) return [];
  const box = label.getBoundingClientRect();
  const canvasBox = canvas.getBoundingClientRect();
  const scale = canvas.width / canvasBox.width;
  const ctx = canvas.getContext("2d");
  const cx = box.left + box.width / 2 - canvasBox.left;
  const cy = box.top + box.height / 2 - canvasBox.top;
  const pixels = [];
  for (let dx = -10; dx <= 10; dx += 2.5) {
    for (let dy = -10; dy <= 10; dy += 2.5) {
      const [r, g, b, a] = ctx.getImageData(Math.round((cx + dx) * scale), Math.round((cy + dy) * scale), 1, 1).data;
      if (a === 255) pixels.push([r, g, b]);
    }
  }
  return pixels;
}

// Whether a pixel is a grey of a dropped die: its three channels are close and it is not black.
function isGreyPixel([r, g, b]) {
  const max = Math.max(r, g, b);
  return max >= 30 && max - Math.min(r, g, b) <= 16;
}

// Runs in the page: how many opaque pixels of the whole canvas `canvasSel` are in a shade of the accent `hex`
// (the same rule as isAccentShade, on the canvas's own pixels). -1 when the canvas is not drawn yet.
function accentPixelsOnCanvas({ canvasSel, hex }) {
  const canvas = document.querySelector(canvasSel);
  if (!canvas || canvas.width === 0) return -1;
  const n = Number.parseInt(hex.slice(1), 16);
  const base = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] !== 255 || data[i] < 30 || base[0] === 0) continue;
    const shade = data[i] / base[0];
    if (shade < 0.25 || shade > 1.01) continue;
    if (Math.abs(data[i + 1] - shade * base[1]) <= 2 && Math.abs(data[i + 2] - shade * base[2]) <= 2) count++;
  }
  return count;
}

// Starts an in-page sampler that records the solid dice's canvas on every animation frame: the pixels
// change as the dice turn. Run before the roll so the samples
// cover the tumble itself; the sampler runs until 3s after the die first appeared (at most 15s), since
// the dice mount a beat after the card, once their lazy chunk loads.
function startDieSampling(p) {
  return p.evaluate(() => {
    window.__dieT0 = performance.now();
    window.__dieMountT = null;
    window.__dieSamples = [];
    const tick = () => {
      const now = performance.now() - window.__dieT0;
      const canvas = document.querySelector('[data-testid="dice-solids"] canvas');
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx && canvas.width > 0) {
        // The pose is a hash of the canvas pixels: every turn of a die changes some of them.
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let hash = 0;
        for (let i = 0; i < data.length; i += 16) hash = (Math.imul(hash, 31) + data[i] * 3 + data[i + 1] * 5 + data[i + 2] * 7 + data[i + 3]) | 0;
        if (window.__dieMountT === null) window.__dieMountT = now;
        window.__dieSamples.push({ t: now, pose: String(hash) });
      }
      const limit = window.__dieMountT === null ? 15000 : window.__dieMountT + 3000;
      if (now < limit) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

// Resolves once the sampler's clock passes `untilT` (the settle budget, 3s after the roll): { samples }.
function readDieSamples(p, untilT) {
  return p.evaluate(
    (until) =>
      new Promise((resolve) => {
        const done = () => {
          if (performance.now() - window.__dieT0 >= until) resolve({ samples: window.__dieSamples });
          else setTimeout(done, 50);
        };
        done();
      }),
    untilT,
  );
}

// The solid dice of a Roll in the result card: with the dice animation on (no saved value, no reduced
// motion) the text total is shown while the dice are still tumbling and they settle on the Roll's faces
// in the accent colour, a dropped d20 included but grey once it has stopped; the cap of ten solids, the
// d3 that stays digital, and the d100 pair are counted; with the animation off in Options (and kept off
// across a reload), or with reduced motion emulated and no setting saved, no dice mount and the text
// appears at once; the Options switch shows the effective state.
async function checkDiceAnimation(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px dice animation]`;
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
  const shot = (name) => join(SHOTS, `DiceAnimation-${name}-${width}.png`);
  const dialogSel = '[role="dialog"]';
  const cardSel = '[data-testid="result-card"]';
  const diceSel = '[data-testid^="die-solid-"]';
  const accentHex = ACCENT_PALETTES.crimson.primary;
  const accentBorderRgb = hexToRgbString(ACCENT_PALETTES.crimson.border);

  // A dice animation segment's rendered border: the accent border when selected, not when not
  // (react-native-web does not map accessibilityState to aria-selected, so read the style).
  const segmentBorder = async (p, mode) =>
    p.evaluate((testId) => {
      const el = document.querySelector(`[data-testid="${testId}"]`);
      return el ? getComputedStyle(el).borderColor : null;
    }, `dice-animation-${mode}`);

  // The sampler's clock (ms since the sampler started) at the last tray roll: the settle budget counts from it.
  let rollAt = null;
  const rollTrayPool = async (p, expression = "1d6+1d8+3") => {
    await p.getByLabel("Dice tray").first().click();
    await p.waitForSelector(dialogSel, { state: "visible", timeout: 10000 }).catch(() => fail("the tray did not open"));
    await p.getByLabel("Roll Expression", { exact: true }).fill(expression);
    await settle(p);
    // Read just before the tap, so the roll itself falls after this reading and the budget never starts late.
    rollAt = await p.evaluate(() => performance.now() - window.__dieT0);
    await p.getByText(`Roll ${expression}`, { exact: true }).first().click();
    await p.waitForSelector(cardSel, { state: "visible", timeout: 10000 }).catch(() => fail("no result card after the tray roll"));
  };

  await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);

  // Animation on by default (no saved setting, no reduced motion): the total is there while the
  // dice still tumble, the faces shown match the Roll's chips, the dice carry the accent colour.
  // The pose sampler starts before the roll: under load the die can mount and finish tumbling before
  // a sampler started after the roll would begin.
  // The die's chunk compiles on its first use in the dev server, which takes seconds and would be charged
  // to the measured roll below. A roll in a warm-up page of this context loads it first.
  const warm = await ctx.newPage();
  await gotoApp(warm, `${BASE}/character/${CHARACTER_ID}`);
  await rollTrayPool(warm);
  await warm.waitForSelector('[data-testid="die-solid-0"]', { state: "visible", timeout: 10000 }).catch(() => fail("the warm-up roll mounted no animated die"));
  await closePage(warm);
  await startDieSampling(page);
  await rollTrayPool(page);
  const dieMounted = await page.waitForSelector('[data-testid="die-solid-0"]', { state: "visible", timeout: 10000 }).catch(() => null);
  if (!dieMounted) fail("with the dice animation on, no solid die mounted in the result card");
  else {
    const early = await page.evaluate(() => {
      const card = document.querySelector('[data-testid="result-card"]');
      return { total: card?.querySelector('[data-testid="result-total"]')?.textContent ?? null };
    });
    // The pose samples, taken on every animation frame in the page, prove an animation ran from the
    // poses themselves, not from wall-clock frame timing: under load two samples 120ms apart can
    // land in the same frame. A die that never animates yields one constant pose and still fails.
    // The samples cover the 3s budget counted from the roll, not from the die's mount.
    const { samples } = await readDieSamples(page, rollAt + 3000);
    const timed = samples.filter((s) => s.t >= rollAt).map((s) => ({ t: s.t - rollAt, pose: s.pose }));
    if (early.total === null) fail("the text total was not shown while the dice animation was still running");
    // The die mounts a beat after the roll (its chunk loads first), so its first sample marks the mount.
    // Under load that can take longer than the tumble itself, so the tumble is measured from the first
    // pose change, not from the roll.
    const mountT = timed.length > 0 ? timed[0].t : null;
    if (mountT === null || mountT > 3000)
      fail(`no solid die mounted within 3s of the roll (${mountT === null ? "none appeared" : `first seen at ${Math.round(mountT)}ms`})`);
    const changes = [];
    for (let i = 1; i < timed.length; i++) if (timed[i].pose !== timed[i - 1].pose) changes.push(timed[i].t);
    if (changes.length === 0) fail("the die's pose did not change within 3s of the roll: no tumble ran");
    // A real tumble yields dozens of distinct poses; a die that never animates yields at most two
    // (its mount pose and its final one), so three distinct poses prove an animation ran. The poses must
    // also differ between two samples more than 100ms apart, so one frame's jitter cannot pass.
    const poses = [...new Set(timed.map((s) => s.pose))];
    const changesOverWindow = timed.some((a) => timed.some((b) => b.t - a.t > 100 && b.pose !== a.pose));
    if (poses.length < 3 || !changesOverWindow)
      fail(`the die pose took only ${poses.length} distinct values across ${timed.length} sampled frames after the roll: no animation ran with the dice animation on`);
    // The tumble runs from its first pose change to its last one, and must take at most 1.2s.
    const tumbleMs = changes[changes.length - 1] - changes[0];
    if (tumbleMs > 1200)
      fail(`the dice tumbled for ${Math.round(tumbleMs)}ms (first pose change at ${Math.round(changes[0])}ms, last at ${Math.round(changes[changes.length - 1])}ms): limit 1200ms`);

    const faces = await page.evaluate(() => {
      const card = document.querySelector('[data-testid="result-card"]');
      if (!card) return null;
      const chips = [...card.querySelectorAll('[data-testid="die-chip"]')].map((c) => c.textContent ?? "");
      const dice = [...card.querySelectorAll('[data-testid^="die-solid-"]')].map((d) => d.getAttribute("aria-label") ?? "");
      const total = card.querySelector('[data-testid="result-total"]')?.textContent ?? "";
      return { chips, dice, total };
    });
    if (!faces) fail("the result card disappeared before its dice could be read");
    else {
      const chipFaces = faces.chips.map((chip) => Number(/(\d+)d\d+/.exec(chip)?.[1] ?? "NaN"));
      const shownFaces = faces.dice.map((label) => Number(/showing (\d+)/.exec(label)?.[1] ?? "NaN"));
      if (chipFaces.length !== 2 || shownFaces.length !== 2 || chipFaces.some(Number.isNaN) || shownFaces.some(Number.isNaN))
        fail(`the card does not show two chips and two animated dice: ${JSON.stringify(faces)}`);
      else if (chipFaces.join(",") !== shownFaces.join(","))
        fail(`the animated faces ${shownFaces.join(",")} do not match the Roll's chips ${chipFaces.join(",")}`);
      else if (Number(faces.total) !== chipFaces.reduce((sum, face) => sum + face, 0) + 3)
        fail(`the total ${faces.total} is not the faces plus +3`);
      for (const testId of ["die-solid-0", "die-solid-1"]) {
        const pixels = await page.evaluate(discPixelsOf, { testId, canvasSel: TUMBLE_CANVAS });
        if (!pixels.some((px) => isAccentShade(`rgb(${px.join(",")})`, accentHex)))
          fail(`${testId} has no pixel in a shade of the accent ${accentHex} at its centre (${pixels.length} opaque pixels sampled)`);
      }
    }
    await maybeShot(page, shot("animated"), meta);
  }

  // A dropped d20 of a seeded Roll animates too, but muted.
  const seeded = await page.evaluate(() => {
    const hook = window.__publishRoll;
    if (typeof hook !== "function") return false;
    hook({
      roll: { dice: [{ sides: 20, face: 17, dropped: false }, { sides: 20, face: 9, dropped: true }], modifier: 5, total: 22 },
      source: "Longsword attack",
      characterName: "Kara",
      d20Mode: "advantage",
    });
    return true;
  });
  if (!seeded) fail("the test-only publishing hook (window.__publishRoll) is not exposed on a seeded web build");
  else {
    await page.waitForSelector('[data-testid="die-solid-1"]', { state: "visible", timeout: 10000 }).catch(() => fail("the dropped d20 did not mount as an animated die"));
    const label = await page.evaluate(() => document.querySelector('[data-testid="die-solid-1"]')?.getAttribute("aria-label") ?? "");
    if (!label.includes("9") || !label.toLowerCase().includes("dropped")) fail(`the dropped d20's label is "${label}", expected its face 9 marked dropped`);
    // The dropped die turns grey once it has stopped, within the settle budget; the kept die stays in the accent.
    // Polls the canvas until the dropped die shows only greys and the kept die shows its accent, or 3s pass.
    const mutedBy = Date.now() + 3000;
    let muted = false;
    while (!muted && Date.now() < mutedBy) {
      const dropped = await page.evaluate(discPixelsOf, { testId: "die-solid-1", canvasSel: TUMBLE_CANVAS });
      const kept = await page.evaluate(discPixelsOf, { testId: "die-solid-0", canvasSel: TUMBLE_CANVAS });
      muted = dropped.length > 0 && dropped.every(isGreyPixel) && kept.some((px) => isAccentShade(`rgb(${px.join(",")})`, accentHex));
      if (!muted) await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!muted) fail("the dropped d20 is not grey within 3s of the roll, or the kept d20 is not in the accent colour");
    await maybeShot(page, shot("dropped"), meta);

    // One Roll of every solid type, shot mid-turn and at rest for the look review.
    const published = await page.evaluate(() => {
      const hook = window.__publishRoll;
      if (typeof hook !== "function") return false;
      const dice = [4, 6, 8, 10, 12, 20, 100].map((sides) => ({ sides, face: sides === 100 ? 42 : sides, dropped: sides === 12 }));
      hook({ roll: { dice, modifier: 0, total: 0 }, source: "Shapes", characterName: "Kara", d20Mode: "normal" });
      return true;
    });
    if (published) {
      await page.waitForTimeout(120);
      await maybeShot(page, shot("mixed-mid-turn"), meta);
      await page.waitForTimeout(1600);
      await maybeShot(page, shot("mixed-at-rest"), meta);
    }

    // Solid dice of other Rolls: fourteen d6 draw the cap of ten and list all fourteen chips; a d3 with a d6
    // draws the d6 alone; a d100 draws its tens die (labelled) and its units die; every die is inside the card.
    const shapes = [
      { expression: "14d6", solids: 10, chips: 14, label: "d6 showing " },
      { expression: "1d3+1d6", solids: 1, chips: 2, label: "d6 showing " },
      { expression: "1d100", solids: 2, chips: 1, label: "d100 showing " },
    ];
    for (const shape of shapes) {
      await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);
      await rollTrayPool(page, shape.expression);
      await page.waitForSelector('[data-testid="die-solid-0"]', { state: "visible", timeout: 10000 }).catch(() => fail(`no solid die mounted for ${shape.expression}`));
      const counted = await page.evaluate(() => {
        const card = document.querySelector('[data-testid="result-card"]');
        const cardBox = card?.getBoundingClientRect();
        const cells = [...document.querySelectorAll('[data-testid^="die-solid-"]')];
        const outside = cells.filter((cell) => {
          const r = cell.getBoundingClientRect();
          return !cardBox || r.left < cardBox.left - 0.5 || r.right > cardBox.right + 0.5 || r.top < cardBox.top - 0.5 || r.bottom > cardBox.bottom + 0.5;
        }).length;
        const row = document.querySelector('[data-testid="dice-solids"]');
        return {
          solids: cells.length,
          chips: card ? card.querySelectorAll('[data-testid="die-chip"]').length : 0,
          outside,
          labels: cells.map((cell) => cell.getAttribute("aria-label") ?? ""),
          canvases: row ? row.querySelectorAll("canvas").length : 0,
          svgs: row ? row.querySelectorAll("svg").length : 0,
        };
      });
      // The row repeats what the chips and the result block announce, so it is hidden from screen readers.
      const rowHidden = await page.evaluate(() => document.querySelector('[data-testid="dice-solids"]')?.getAttribute("aria-hidden"));
      if (rowHidden !== "true") fail(`${shape.expression}: the solid dice row is aria-hidden="${rowHidden}", expected "true"`);
      if (counted.canvases !== 1 || counted.svgs !== 0)
        fail(`${shape.expression}: the solid dice row holds ${counted.canvases} canvases and ${counted.svgs} SVG elements, expected one canvas and none`);
      if (counted.solids !== shape.solids) fail(`${shape.expression} mounted ${counted.solids} solid dice, expected ${shape.solids}`);
      if (counted.chips !== shape.chips) fail(`${shape.expression} lists ${counted.chips} chips, expected ${shape.chips}`);
      if (counted.outside > 0) fail(`${shape.expression}: ${counted.outside} solid dice stick out of the result card`);
      if (counted.labels[0] !== undefined && !counted.labels[0].startsWith(shape.label)) fail(`${shape.expression}: the first die is labelled "${counted.labels[0]}"`);
      if (shape.expression === "1d100" && counted.labels[1] !== "") fail(`1d100: the units die is labelled "${counted.labels[1]}", expected no label`);
    }
  }

  // The Options dice animation choice selects Tumble with no saved value and no reduced motion; choosing Off persists.
  const offSel = '[data-testid="dice-animation-off"]';
  const tumbleSel = '[data-testid="dice-animation-tumble"]';
  await gotoApp(page, `${BASE}/options`);
  await settle(page);
  if (!(await page.locator(offSel).first().isVisible().catch(() => false))) fail('the Options screen has no "Off" dice animation segment');
  else {
    if ((await segmentBorder(page, "tumble")) !== accentBorderRgb) fail(`Tumble is not selected by default (border ${await segmentBorder(page, "tumble")}, expected ${accentBorderRgb})`);
    if ((await segmentBorder(page, "off")) === accentBorderRgb) fail("Off is selected by default");
    await page.locator(offSel).first().click();
    await settle(page);
    if (!(await waitForSavedDiceAnimation(page, "off"))) fail("choosing Off was not saved");
    if ((await segmentBorder(page, "off")) !== accentBorderRgb) fail(`tapping Off did not select it (border ${await segmentBorder(page, "off")}, expected ${accentBorderRgb})`);
    if ((await segmentBorder(page, "tumble")) === accentBorderRgb) fail("Tumble stayed selected after tapping Off");
    await maybeShot(page, shot("options-off"), meta);
  }

  // With the setting off (and kept off across a reload) no animation runs, the text is at once.
  await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);
  await rollTrayPool(page);
  const offState = await page.evaluate(() => ({
    total: document.querySelector('[data-testid="result-total"]')?.textContent ?? null,
    dice: document.querySelectorAll('[data-testid^="die-solid-"]').length,
  }));
  if (offState.total === null) fail("with the setting off, the text total was not shown at once");
  if (offState.dice !== 0) fail(`with the setting off, ${offState.dice} animated dice mounted`);
  // Fixed wait on purpose: nothing observable can stand in for it — the check is that no die mounts
  // within this window after the roll, which only the passing of time can prove.
  await page.waitForTimeout(900);
  if (!(await assertAbsentFor(async () => (await page.locator(diceSel).count()) !== 0))) fail("with the setting off, animated dice mounted later");
  await maybeShot(page, shot("off"), meta);

  // Choosing Tumble again brings the animated dice back into a new Roll.
  await gotoApp(page, `${BASE}/options`);
  await settle(page);
  await page.locator(tumbleSel).first().click();
  await settle(page);
  if ((await segmentBorder(page, "tumble")) !== accentBorderRgb) fail(`tapping Tumble did not select it (border ${await segmentBorder(page, "tumble")}, expected ${accentBorderRgb})`);
  if (!(await waitForSavedDiceAnimation(page, "tumble"))) fail("choosing Tumble was not saved");
  await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);
  await rollTrayPool(page);
  if (!(await page.waitForSelector(diceSel, { state: "visible", timeout: 10000 }).catch(() => null))) fail("with Tumble chosen again, no animated die mounted in a new Roll");

  // Reduced motion emulated and no saved setting (a fresh context) — no animation either.
  const rctx = await ctx.browser().newContext({
    viewport: { width, height: 851 },
    deviceScaleFactor: DSF,
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
  });
  try {
    await rctx.addInitScript(seedBrowser, ACTIVE_SEED);
    const rpage = await rctx.newPage();
    await gotoApp(rpage, `${BASE}/character/${CHARACTER_ID}`);
    await rollTrayPool(rpage);
    const rmState = await rpage.evaluate(() => ({
      total: document.querySelector('[data-testid="result-total"]')?.textContent ?? null,
      dice: document.querySelectorAll('[data-testid^="die-solid-"]').length,
    }));
    if (rmState.total === null) fail("with reduced motion emulated and no saved setting, the text total was not shown at once");
    if (rmState.dice !== 0) fail(`with reduced motion emulated and no saved setting, ${rmState.dice} animated dice mounted`);
    // Fixed wait on purpose, same as above: only the passing of time proves no die mounts later.
    await rpage.waitForTimeout(900);
    if (!(await assertAbsentFor(async () => (await rpage.locator(diceSel).count()) !== 0))) fail("with reduced motion emulated, animated dice mounted later");
    await gotoApp(rpage, `${BASE}/options`);
    await settle(rpage);
    if (!(await rpage.locator(offSel).first().isVisible().catch(() => false))) fail('the Options screen has no "Off" dice animation segment under reduced motion');
    else if ((await segmentBorder(rpage, "off")) !== accentBorderRgb)
      fail(`with reduced motion emulated and no saved setting, Off is not selected (border ${await segmentBorder(rpage, "off")}, expected ${accentBorderRgb})`);
    await maybeShot(rpage, shot("reduced-motion"), meta);
    await closePage(rpage);
  } finally {
    await rctx.close();
  }

  await closePage(page);
  return failures;
}

// The checks that open their own page rather than a SCREENS entry. Each is a scenario, so ONLY selects it by name.
// The Throw animation: the dice fly over the screen from the floating button, each in its Roll's accent,
// the result card waits until they stop, a tap during flight shows it at once, a Roll mid-flight replaces
// the dice, and the dice are gone after the fade. The physics is seeded, so every run throws the same dice.
async function checkDiceThrow(ctx, width, meta) {
  const prefix = `[${width}px dice throw]`;
  let failures = 0;
  const tctx = await ctx.browser().newContext({
    viewport: { width, height: 851 },
    deviceScaleFactor: DSF,
    hasTouch: true,
    isMobile: true,
  });
  try {
    await tctx.addInitScript(seedBrowser, ACTIVE_SEED);
    const page = await tctx.newPage();
    let failedShotTaken = false;
    const fail = (msg) => {
      failures++;
      console.log(`${prefix} ${msg}`);
      if (!failedShotTaken) {
        failedShotTaken = true;
        shotFailed(page, meta, width);
      }
    };
    const dialogSel = '[role="dialog"]';
    const cardSel = '[data-testid="result-card"]';
    const shot = (name) => join(SHOTS, `DiceThrow-${name}-${width}.png`);
    const throwDiceLabels = () =>
      page.evaluate(() => [...document.querySelectorAll('[data-testid^="throw-die-"]')].map((el) => el.getAttribute("aria-label")));
    const waitForDiceCount = (count, timeout) =>
      page
        .waitForFunction((n) => document.querySelectorAll('[data-testid^="throw-die-"]').length === n, count, { timeout, polling: 50 })
        .then(() => true)
        .catch(() => false);
    // Page errors and console errors, and what the page shows just after a Roll tap, for the failure message.
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message.split("\n")[0].slice(0, 200)));
    page.on("console", (message) => {
      if (message.type() === "error") pageErrors.push(message.text().split("\n")[0].slice(0, 200));
    });
    let shownAfterTap = null;
    const rollThrow = async (expression) => {
      await page.getByLabel("Dice tray").first().click();
      await page.waitForSelector(dialogSel, { state: "visible", timeout: 10000 }).catch(() => fail("the tray did not open"));
      await page.getByLabel("Roll Expression", { exact: true }).fill(expression);
      await page.getByText(`Roll ${expression}`, { exact: true }).first().click();
      shownAfterTap = await page.evaluate(() => ({
        trayOpen: !!document.querySelector('[role="dialog"]'),
        throwLayer: !!document.querySelector('[data-testid="throw-layer"]'),
        dice: document.querySelectorAll('[data-testid^="throw-die-"]').length,
        resultCard: !!document.querySelector('[data-testid="result-card"]'),
      }));
    };

    await gotoApp(page, `${BASE}/options`);
    await settle(page);
    const throwSel = '[data-testid="dice-animation-throw"]';
    if (!(await page.locator(throwSel).first().isVisible().catch(() => false))) {
      fail('the Options screen has no "Throw" dice animation segment');
      return failures;
    }
    await page.locator(throwSel).first().click();
    await settle(page);
    if (!(await waitForSavedDiceAnimation(page, "throw"))) fail("choosing Throw was not saved");
    const borders = await page.evaluate(() => ({
      throw: getComputedStyle(document.querySelector('[data-testid="dice-animation-throw"]')).borderColor,
      off: getComputedStyle(document.querySelector('[data-testid="dice-animation-off"]')).borderColor,
    }));
    if (borders.throw === borders.off) fail("tapping Throw did not select it");

    await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);
    if (!(await page.evaluate(() => typeof window.__setThrowRandom === "function"))) {
      fail("the E2E build exposes no __setThrowRandom hook");
      return failures;
    }
    await page.evaluate(() => window.__setThrowRandom(1));
    // Counts the canvas repaints, so the checks can see whether the Throw keeps painting.
    await page.evaluate(() => {
      window.__clears = 0;
      const proto = CanvasRenderingContext2D.prototype;
      const clearRect = proto.clearRect;
      proto.clearRect = function (...args) {
        window.__clears++;
        return clearRect.apply(this, args);
      };
    });

    // Two Rolls, one die each: the dice fly, the card waits, and each die wears its Roll's accent.
    const first = ACCENT_PALETTES.crimson;
    const second = ACCENT_PALETTES[rollAccentId("crimson", 1)];
    const expected = [first.primary, second.primary];
    // The accent of a die while it flies: the canvas holds pixels in that shade, polled for up to 1.5 s.
    const accentPixelsInFlight = async (hex) => {
      const until = Date.now() + 1500;
      let count = 0;
      while (count <= 0 && Date.now() < until) {
        count = await page.evaluate(accentPixelsOnCanvas, { canvasSel: THROW_CANVAS, hex });
        if (count <= 0) await page.waitForTimeout(50);
      }
      return count;
    };
    await rollThrow("d6,d8");
    // The first Throw mounts ThrowLayer, a lazy chunk (about 540 modules) that a fresh dev server bundles on first
    // request. In CI that request comes while the server still bundles the app for four widths, and it can take
    // longer than ten seconds; the wait ends as soon as the two dice fly.
    if (!(await waitForDiceCount(2, 60000))) {
      // What the page shows instead, so a failure says whether the Roll ran at all.
      const seen = await page.evaluate(() => ({
        trayOpen: !!document.querySelector('[role="dialog"]'),
        resultCard: !!document.querySelector('[data-testid="result-card"]'),
        throwLayer: !!document.querySelector('[data-testid="throw-layer"]'),
        savedAnimation: (() => {
          try {
            return JSON.parse(localStorage.getItem("@dnd5e_app_settings") ?? "null")?.diceAnimation ?? null;
          } catch {
            return "unreadable";
          }
        })(),
      }));
      fail(
        `expected two thrown dice, saw ${JSON.stringify(await throwDiceLabels())} (${JSON.stringify(seen)}; just after the tap ${JSON.stringify(shownAfterTap)}; errors ${JSON.stringify(pageErrors.slice(-5))})`,
      );
    }
    else {
      const flight = await page.evaluate(() => {
        const dice = [...document.querySelectorAll('[data-testid^="throw-die-"]')];
        const layer = document.querySelector('[data-testid="throw-layer"]');
        const canvas = layer?.querySelector("canvas");
        const box = canvas?.getBoundingClientRect();
        return {
          labels: dice.map((el) => el.getAttribute("aria-label")),
          centres: dice.map((el) => {
            const r = el.getBoundingClientRect();
            return [r.x + r.width / 2, r.y + r.height / 2];
          }),
          canvases: layer ? layer.querySelectorAll("canvas").length : 0,
          polygons: layer ? layer.querySelectorAll("polygon").length : 0,
          canvasBox: box ? [box.width, box.height] : null,
          card: !!document.querySelector('[data-testid="result-card"]'),
          size: [window.innerWidth, window.innerHeight],
        };
      });
      if (flight.card) fail("the result card is up while the dice fly");
      if (flight.canvases !== 1) fail(`the Throw layer holds ${flight.canvases} canvases while the dice fly, expected one`);
      if (flight.polygons !== 0) fail(`the Throw layer draws ${flight.polygons} SVG polygons, expected none`);
      if (!flight.canvasBox || Math.abs(flight.canvasBox[0] - flight.size[0]) > 1 || Math.abs(flight.canvasBox[1] - flight.size[1]) > 1)
        fail(`the Throw canvas is ${JSON.stringify(flight.canvasBox)}, not the ${flight.size[0]}x${flight.size[1]} window`);
      flight.centres.forEach(([x, y], i) => {
        if (x < 0 || x > flight.size[0] || y < 0 || y > flight.size[1]) fail(`die ${i} centre (${Math.round(x)}, ${Math.round(y)}) is outside the viewport`);
      });
      for (const hex of new Set(expected)) {
        if ((await accentPixelsInFlight(hex)) <= 0) fail(`no pixel of the Throw canvas is in the accent ${hex} while the dice fly`);
      }
      await maybeShot(page, shot("mid-flight"), meta);
    }

    await page.waitForSelector(cardSel, { state: "visible", timeout: 8000 }).catch(() => fail("no result card after the dice stopped"));
    // Once stopped, each die lies at its label: most of the disc at its centre is in its Roll's accent.
    for (const [i, hex] of expected.entries()) {
      const pixels = await page.evaluate(discPixelsOf, { testId: `throw-die-${i}`, canvasSel: THROW_CANVAS });
      const share = pixels.filter((px) => isAccentShade(`rgb(${px.join(",")})`, hex)).length / Math.max(1, pixels.length);
      if (pixels.length === 0 || share < 0.5) fail(`die ${i} has ${Math.round(share * 100)}% accent pixels at its centre (${pixels.length} sampled), expected ${hex}`);
    }
    const blocks = await page.evaluate(() =>
      [...document.querySelectorAll('[data-testid="result-card-body"]')].map((el) => el.getAttribute("aria-label")),
    );
    const faces = (await throwDiceLabels()).map((label) => Number(/showing (\d+)/.exec(label ?? "")?.[1]));
    if (blocks.length !== 2) fail(`expected two result blocks, saw ${JSON.stringify(blocks)}`);
    else
      blocks.forEach((label, i) => {
        const total = Number(/total (\d+)/.exec(label ?? "")?.[1]);
        if (total !== faces[i]) fail(`block ${i + 1} total ${total} is not the face ${faces[i]} of its die`);
      });

    // A tap during a Throw shows the card at once and clears the dice.
    if (!(await waitForDiceCount(0, 12000))) fail("the dice of the first Throw did not clear");
    await rollThrow("d6,d8");
    if (!(await waitForDiceCount(2, 10000))) fail("expected two dice for the tap check");
    const repaints = () => page.evaluate(() => window.__clears);
    const beforeWait = await repaints();
    await page.waitForTimeout(200);
    if ((await repaints()) <= beforeWait) fail("the Throw canvas is not repainted while the dice fly");
    await page.mouse.click(Math.round(width / 2), 300);
    if (!(await page.waitForSelector(cardSel, { state: "visible", timeout: 1000 }).catch(() => null))) fail("a tap during the flight did not show the result card at once");
    if (!(await waitForDiceCount(0, 1000))) fail("a tap during the flight did not clear the dice at once");
    // After the tap the layer is gone: nothing may paint on its canvas any more.
    const afterTap = await repaints();
    await page.waitForTimeout(400);
    if ((await repaints()) !== afterTap) fail("the Throw keeps painting after a tap cleared the dice");

    // A Roll mid-flight replaces the dice in the air: only its own die is left.
    await page.waitForSelector(cardSel, { state: "detached", timeout: 12000 }).catch(() => null);
    await rollThrow("d6,d8");
    if (!(await waitForDiceCount(2, 10000))) fail("expected two dice before the mid-flight Roll");
    await page.getByLabel("Dice tray").first().click();
    await page.waitForSelector(dialogSel, { state: "visible", timeout: 10000 }).catch(() => fail("the tray did not open mid-flight"));
    await page.getByLabel("Roll Expression", { exact: true }).fill("d4");
    await page.getByText("Roll d4", { exact: true }).first().click();
    if (!(await waitForDiceCount(1, 3000))) fail(`a Roll mid-flight left ${JSON.stringify(await throwDiceLabels())}`);
    else if (!(await throwDiceLabels())[0]?.startsWith("d4 showing")) fail(`the dice left by the mid-flight Roll are ${JSON.stringify(await throwDiceLabels())}`);

    // After the d4 stops the screen under the layer works: the floating dice button opens the tray.
    await page.waitForSelector(cardSel, { state: "visible", timeout: 10000 }).catch(() => fail("no result card after the mid-flight Roll stopped"));
    await page.getByLabel("Dice tray").first().click();
    if (!(await page.waitForSelector(dialogSel, { state: "visible", timeout: 3000 }).catch(() => null))) fail("the dice button did not work after the Throw stopped");

    // After the fade no Throw dice remain.
    await page.keyboard.press("Escape");
    if (!(await waitForDiceCount(0, 12000))) fail(`dice remain after the fade: ${JSON.stringify(await throwDiceLabels())}`);
    const canvasesAfterFade = await page.evaluate(() => document.querySelectorAll("canvas").length);
    if (canvasesAfterFade !== 0) fail(`${canvasesAfterFade} canvases remain after the fade, expected none`);

    // A Roll with a dropped die: once it stops the dropped die's disc is grey, and the kept die's is in the accent.
    await rollThrow("a(d20,d20)");
    if (!(await waitForDiceCount(2, 10000))) fail(`expected two dice for the advantage Roll, saw ${JSON.stringify(await throwDiceLabels())}`);
    await page.waitForSelector(cardSel, { state: "visible", timeout: 10000 }).catch(() => fail("no result card after the advantage Roll"));
    const advantageLabels = await throwDiceLabels();
    const droppedIndex = advantageLabels.findIndex((label) => label?.endsWith(", dropped"));
    if (droppedIndex < 0) fail(`no thrown die of the advantage Roll is dropped: ${JSON.stringify(advantageLabels)}`);
    else {
      const keptIndex = 1 - droppedIndex;
      const greys = await page.evaluate(discPixelsOf, { testId: `throw-die-${droppedIndex}`, canvasSel: THROW_CANVAS });
      const greyShare = greys.filter(isGreyPixel).length / Math.max(1, greys.length);
      if (greys.length === 0 || greyShare < 0.5) fail(`the dropped die has ${Math.round(greyShare * 100)}% grey pixels at its centre, expected most of them`);
      const kept = await page.evaluate(discPixelsOf, { testId: `throw-die-${keptIndex}`, canvasSel: THROW_CANVAS });
      const keptShare = kept.filter((px) => isAccentShade(`rgb(${px.join(",")})`, first.primary)).length / Math.max(1, kept.length);
      if (kept.length === 0 || keptShare < 0.5) fail(`the kept die has ${Math.round(keptShare * 100)}% accent pixels at its centre, expected ${first.primary}`);
      await maybeShot(page, shot("settled-dropped"), meta);
    }
    await page.waitForSelector(cardSel, { state: "detached", timeout: 12000 }).catch(() => null);
    if (!(await waitForDiceCount(0, 8000))) fail(`dice remain after the advantage Roll: ${JSON.stringify(await throwDiceLabels())}`);

    // A Roll with no solid dice (d3) made mid-flight replaces the Throw: the older Throw never shows over it.
    await rollThrow("d6,d8");
    if (!(await waitForDiceCount(2, 10000))) fail("expected two dice before the d3 Roll");
    await page.getByLabel("Dice tray").first().click();
    await page.waitForSelector(dialogSel, { state: "visible", timeout: 10000 }).catch(() => fail("the tray did not open before the d3 Roll"));
    await page.getByLabel("Roll Expression", { exact: true }).fill("d3");
    await page.getByText("Roll d3", { exact: true }).first().click();
    await page.waitForSelector(cardSel, { state: "visible", timeout: 3000 }).catch(() => fail("no result card after the d3 Roll"));
    if (!(await waitForDiceCount(0, 8000))) fail(`the d3 Roll left dice in the air: ${JSON.stringify(await throwDiceLabels())}`);
    const replaced = await page.evaluate(() =>
      [...document.querySelectorAll('[data-testid="result-card-body"]')].map((el) => el.getAttribute("aria-label")),
    );
    if (replaced.length !== 1 || !replaced[0]?.startsWith("d3, total "))
      fail(`after the d3 Roll the result card shows ${JSON.stringify(replaced)}, expected only the d3 Roll`);
    return failures;
  } finally {
    await tctx.close();
  }
}

// The first animated Roll of a fresh page, with Throw or Tumble chosen: the Roll shows its solids (a canvas in
// the dice's accent), and every request the page makes is for the app's own origin, so the dice need no file
// from anywhere else. The setting for Throw is saved by an earlier page of the same browser context; the page
// under test is a fresh load of the app.
async function checkDiceFreshPage(ctx, width, meta, animation) {
  const prefix = `[${width}px dice fresh page ${animation}]`;
  let failures = 0;
  const tctx = await ctx.browser().newContext({
    viewport: { width, height: 851 },
    deviceScaleFactor: DSF,
    hasTouch: true,
    isMobile: true,
  });
  try {
    await tctx.addInitScript(seedBrowser, ACTIVE_SEED);
    const fail = (msg) => {
      failures++;
      console.log(`${prefix} ${msg}`);
    };
    if (animation === "throw") {
      const setup = await tctx.newPage();
      await gotoApp(setup, `${BASE}/options`);
      await settle(setup);
      const throwSel = '[data-testid="dice-animation-throw"]';
      if (!(await setup.locator(throwSel).first().isVisible().catch(() => false))) {
        fail('the Options screen has no "Throw" dice animation segment');
        await closePage(setup);
        return failures;
      }
      await setup.locator(throwSel).first().click();
      await settle(setup);
      if (!(await waitForSavedDiceAnimation(setup, "throw"))) fail("choosing Throw was not saved");
      await closePage(setup);
    }

    const page = await tctx.newPage();
    const requested = [];
    page.on("request", (request) => requested.push(request.url()));
    await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);
    if (animation === "throw") {
      if (!(await page.evaluate(() => typeof window.__setThrowRandom === "function"))) {
        fail("the E2E build exposes no __setThrowRandom hook");
        return failures;
      }
      await page.evaluate(() => window.__setThrowRandom(1));
    }
    await page.getByLabel("Dice tray").first().click();
    await page.waitForSelector('[role="dialog"]', { state: "visible", timeout: 10000 }).catch(() => fail("the dice tray did not open"));
    await page.getByLabel("Roll Expression", { exact: true }).fill("d6,d8");
    await page.getByText("Roll d6,d8", { exact: true }).first().click();

    const canvasSel = animation === "throw" ? THROW_CANVAS : TUMBLE_CANVAS;
    const crimson = ACCENT_PALETTES.crimson.primary;
    const until = Date.now() + 8000;
    let accent = 0;
    while (accent <= 0 && Date.now() < until) {
      accent = await page.evaluate(accentPixelsOnCanvas, { canvasSel, hex: crimson });
      if (accent <= 0) await page.waitForTimeout(100);
    }
    if (accent <= 0) fail(`the first Roll on a fresh page shows no ${animation} solid in the accent ${crimson}`);

    const origin = new URL(BASE).origin;
    const foreign = requested.filter((url) => /^https?:/.test(url) && new URL(url).origin !== origin);
    if (foreign.length > 0) fail(`the page requested files from outside the app: ${foreign.join(", ")}`);
    if (requested.some((url) => /canvaskit|skia|\.wasm(\?|$)/i.test(url))) fail(`the page requested a drawing library: ${requested.filter((url) => /canvaskit|skia|\.wasm/i.test(url)).join(", ")}`);
    await closePage(page);
    return failures;
  } finally {
    await tctx.close();
  }
}

// With the Dice Animation Off no canvas is mounted: not while a Roll is made, and not after several Rolls.
async function checkDiceOffCanvas(ctx, width, meta) {
  const prefix = `[${width}px dice off canvas]`;
  let failures = 0;
  const tctx = await ctx.browser().newContext({
    viewport: { width, height: 851 },
    deviceScaleFactor: DSF,
    hasTouch: true,
    isMobile: true,
  });
  try {
    await tctx.addInitScript(seedBrowser, ACTIVE_SEED);
    const fail = (msg) => {
      failures++;
      console.log(`${prefix} ${msg}`);
    };
    const setup = await tctx.newPage();
    await gotoApp(setup, `${BASE}/options`);
    await settle(setup);
    const offSel = '[data-testid="dice-animation-off"]';
    if (!(await setup.locator(offSel).first().isVisible().catch(() => false))) {
      fail('the Options screen has no "Off" dice animation segment');
      await closePage(setup);
      return failures;
    }
    await setup.locator(offSel).first().click();
    await settle(setup);
    if (!(await waitForSavedDiceAnimation(setup, "off"))) fail("choosing Off was not saved");
    await closePage(setup);

    const page = await tctx.newPage();
    await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);
    for (const expression of ["d6,d8", "a(d20,d20)+d100", "d20"]) {
      await page.getByLabel("Dice tray").first().click();
      await page.waitForSelector('[role="dialog"]', { state: "visible", timeout: 10000 }).catch(() => fail("the dice tray did not open"));
      await page.getByLabel("Roll Expression", { exact: true }).fill(expression);
      await page.getByText(`Roll ${expression}`, { exact: true }).first().click();
      await page.waitForSelector('[data-testid="result-card"]', { state: "visible", timeout: 8000 }).catch(() => fail(`no result card for ${expression}`));
      for (let sample = 0; sample < 5; sample++) {
        const canvases = await page.evaluate(() => document.querySelectorAll("canvas").length);
        if (canvases !== 0) fail(`with the Dice Animation off, ${canvases} canvases are mounted during ${expression}`);
        await page.waitForTimeout(100);
      }
    }
    await closePage(page);
    return failures;
  } finally {
    await tctx.close();
  }
}

// A batch of Rolls published through the publishing seam (`__publishRolls`) at one width: the result card
// stacks one block per Roll with its own total and no grand total, each block's left bar takes the accent
// its position gets (the first in the selected accent, crimson by default), the card stays inside the
// viewport, and past its maximum height it scrolls. The Roll Log lists the batch in order, newest batch
// first, with a dot per Roll of a multi-Roll batch; a one-Roll publish shows no bar and no dot.
async function checkDiceBatch(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px dice batch]`;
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
  const shot = (name) => join(SHOTS, `DiceBatch-${name}-${width}.png`);
  const cardSel = '[data-testid="result-card"]';
  const blockSel = '[data-testid="result-block"]';
  const dialogSel = '[role="dialog"]';
  const publish = (inputs) =>
    page.evaluate((list) => {
      const hook = window.__publishRolls;
      if (typeof hook !== "function") return false;
      hook(list);
      return true;
    }, inputs);
  const waitForBlocks = (count) =>
    page
      .waitForFunction((n) => document.querySelectorAll('[data-testid="result-block"]').length === n, count, { timeout: 10000, polling: 100 })
      .catch(() => fail(`the result card did not show ${count} Roll blocks`));
  // The colour each Roll of a batch takes, at its position: the accent sequence of the selected accent.
  const expectedBar = (index) => hexToRgbString(ACCENT_PALETTES[rollAccentId("crimson", index)].primary);

  await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);

  const batchOfThree = [
    { roll: { dice: [{ sides: 20, face: 15, dropped: false }], modifier: 5, total: 20 }, source: "Dice tray", label: "d20+5" },
    { roll: { dice: [{ sides: 6, face: 4, dropped: false }, { sides: 6, face: 2, dropped: false }], modifier: 0, total: 6 }, source: "Dice tray", label: "2d6" },
    { roll: { dice: [{ sides: 8, face: 8, dropped: false }], modifier: -1, total: 7 }, source: "Dice tray", label: "d8-1" },
  ];
  if (!(await publish(batchOfThree))) fail("the test-only publishing hook (window.__publishRolls) is not exposed on a seeded web build");
  await waitForBlocks(3);
  await maybeShot(page, shot("three"), meta);

  const three = await page.evaluate(
    ({ blockSel, cardSel }) => {
      const card = document.querySelector(cardSel);
      if (!card) return null;
      const blocks = [...document.querySelectorAll(blockSel)];
      const r = card.getBoundingClientRect();
      return {
        totals: blocks.map((b) => b.querySelector('[data-testid="result-total"]')?.textContent ?? null),
        totalsInCard: card.querySelectorAll('[data-testid="result-total"]').length,
        bars: blocks.map((b) => getComputedStyle(b).borderLeftColor),
        barWidths: blocks.map((b) => getComputedStyle(b).borderLeftWidth),
        card: { top: r.top, bottom: r.bottom, left: r.left, right: r.right },
        vw: window.innerWidth,
        vh: window.innerHeight,
      };
    },
    { blockSel, cardSel },
  );
  if (!three) fail("no result card to measure after the batch of three");
  else {
    if (JSON.stringify(three.totals) !== JSON.stringify(["20", "6", "7"]))
      fail(`the three blocks show totals ${JSON.stringify(three.totals)}, expected ["20","6","7"]`);
    if (three.totalsInCard !== 3) fail(`the card shows ${three.totalsInCard} totals for three Rolls: a grand total must not be shown`);
    three.bars.forEach((bar, index) => {
      if (bar !== expectedBar(index)) fail(`Roll ${index + 1} of the batch has bar ${bar}, expected ${expectedBar(index)}`);
    });
    if (new Set(three.bars).size !== 3) fail(`the three bars are not all different: ${JSON.stringify(three.bars)}`);
    const { card, vw, vh } = three;
    if (card.left < 0 || card.right > vw || card.top < 0 || card.bottom > vh)
      fail(`the result card sticks out of the ${vw}x${vh} viewport: left ${Math.round(card.left)}, top ${Math.round(card.top)}, right ${Math.round(card.right)}, bottom ${Math.round(card.bottom)}`);
  }

  // A batch taller than the card's maximum height scrolls inside it and stays on screen.
  const tall = Array.from({ length: 12 }, (_, i) => ({
    roll: { dice: [{ sides: 20, face: i + 1, dropped: false }], modifier: 0, total: i + 1 },
    source: "Dice tray",
    label: `d20 #${i + 1}`,
  }));
  await publish(tall);
  await waitForBlocks(12);
  const scroll = await page.evaluate(
    ({ cardSel, blockSel }) => {
      const card = document.querySelector(cardSel);
      const block = document.querySelector(blockSel);
      if (!card || !block) return null;
      let scroller = block.parentElement;
      while (scroller && !["auto", "scroll"].includes(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
      if (!scroller) return { scroller: false };
      const overflowing = scroller.scrollHeight > scroller.clientHeight;
      scroller.scrollTop = scroller.scrollHeight;
      const r = card.getBoundingClientRect();
      return {
        scroller: true,
        overflowing,
        scrolled: scroller.scrollTop > 0,
        cardHeight: r.height,
        maxHeight: window.innerHeight * 0.6,
        top: r.top,
        bottom: r.bottom,
        vh: window.innerHeight,
      };
    },
    { cardSel, blockSel },
  );
  if (!scroll) fail("no result card to measure after the batch of twelve");
  else if (!scroll.scroller) fail("the result card's Roll blocks are not in a scrolling container");
  else {
    if (!scroll.overflowing) fail("the batch of twelve does not overflow the result card: the scroll check proves nothing");
    if (!scroll.scrolled) fail("the result card does not scroll its batch of twelve");
    if (scroll.cardHeight > scroll.maxHeight + 1) fail(`the result card is ${Math.round(scroll.cardHeight)}px tall, over 60% of the ${scroll.vh}px window`);
    if (scroll.top < 0 || scroll.bottom > scroll.vh) fail("the tall result card sticks out of the viewport");
  }
  await maybeShot(page, shot("twelve"), meta);

  // A one-Roll publish shows one block with no bar.
  const single = { roll: { dice: [{ sides: 20, face: 12, dropped: false }], modifier: 0, total: 12 }, source: "Dice tray", label: "d20 solo" };
  await publish([single]);
  await waitForBlocks(1);
  const soloBar = await page.evaluate((blockSel) => getComputedStyle(document.querySelector(blockSel)).borderLeftWidth, blockSel);
  if (soloBar !== "0px") fail(`a one-Roll batch shows a ${soloBar} left bar, expected none`);

  // The Roll Log, newest batch first: the single, then the twelve, then the three; a dot per Roll of a
  // multi-Roll batch, in that Roll's accent.
  await page.click('[data-testid="result-card-body"]');
  await page.waitForSelector(dialogSel, { state: "visible", timeout: 10000 }).catch(() => fail("tapping the result card did not open the tray"));
  const log = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="log-entry-heading"]')].map((heading) => {
      const dot = heading.parentElement?.querySelector('[data-testid="log-entry-dot"]');
      return { heading: heading.textContent, dot: dot ? getComputedStyle(dot).backgroundColor : null };
    }),
  );
  const expectedLog = [
    { heading: "d20 solo", dot: null },
    ...tall.map((_, i) => ({ heading: `d20 #${i + 1}`, dot: expectedBar(i) })),
    ...batchOfThree.map((input, i) => ({ heading: input.label, dot: expectedBar(i) })),
  ];
  if (JSON.stringify(log) !== JSON.stringify(expectedLog))
    fail(`the Roll Log is not the batches newest first with a dot per multi-Roll Roll: ${JSON.stringify(log)}`);
  await maybeShot(page, shot("log"), meta);
  await page.keyboard.press("Escape");
  await page.waitForSelector(dialogSel, { state: "hidden", timeout: 10000 }).catch(() => fail("Escape did not close the tray"));

  await closePage(page);
  return failures;
}

const INLINE_CHECKS = [
  { name: "Dice tray and Roll Log", run: checkDiceTrayAndLog, shot: true },
  { name: "Dice batch", run: checkDiceBatch, shot: true },
  { name: "Dice animation", run: checkDiceAnimation },
  { name: "Dice throw animation", run: checkDiceThrow, shot: true },
  { name: "Dice fresh page throw", run: (ctx, width, meta) => checkDiceFreshPage(ctx, width, meta, "throw") },
  { name: "Dice fresh page tumble", run: (ctx, width, meta) => checkDiceFreshPage(ctx, width, meta, "tumble") },
  { name: "Dice off canvas", run: checkDiceOffCanvas },
];

// Each module in scripts/layout-checks/ (imported in file-name order) exports `checks`, appended after the inline list.
const CHECK_MODULES_DIR = join(ROOT, "scripts", "layout-checks");
const checkModules = [];
for (const file of fs.readdirSync(CHECK_MODULES_DIR).filter((name) => name.endsWith(".mjs")).sort()) {
  checkModules.push(await import(pathToFileURL(join(CHECK_MODULES_DIR, file)).href));
}
// An entry with `integrated: true` runs only with --integrated, `integrated: false` only on the SRD Baseline; without the flag it runs on both.
const EXTRA_CHECKS = [...INLINE_CHECKS, ...checkModules.flatMap((mod) => mod.checks)].filter(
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

// Runs every check at one width, on that width's own browser context. Returns the number of violations.
async function checkWidth(browser, seed, width) {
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
    let failures = await checkScreens(ctx, width);
    for (const check of EXTRA_CHECKS) if (selected(check.name)) failures += await check.run(ctx, width, check);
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
