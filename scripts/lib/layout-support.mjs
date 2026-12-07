// Shared helpers of the layout check: the configuration the runner (scripts/layout-check.mjs) and the check modules
// (scripts/layout-checks/*.mjs) read, the screenshot and settle helpers, the browser-side layout probe, and the seed
// of the active run. This module imports nothing from the runner or from the check modules.
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { seedBrowser } from "./app-driver.mjs";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const BASE = process.env.BASE ?? "http://localhost:8099";
export const SHOTS = process.env.SHOTS ?? join(tmpdir(), "layout-check");
export const INTEGRATED = process.argv.includes("--integrated") || process.env.LAYOUT_INTEGRATED === "1";
// The deviceScaleFactor of the browser contexts (DSF env). 1 by default: a full run at 1 gives the
// same results as at 2 (GREEN, no violations), a little faster and with less memory.
export const DSF = Number(process.env.DSF ?? 1);
// The integrated run exists to catch long names and extra options, and those overflow at the narrowest
// width, so it runs at 320 only unless WIDTHS is set explicitly.
// Empty entries (a trailing comma) and non-numbers are dropped; a WIDTHS that names no width fails the run.
const WIDTHS_RAW = process.env.WIDTHS ?? (INTEGRATED ? "320" : "320,393,768,1280");
export const WIDTHS = WIDTHS_RAW.split(",").map((entry) => entry.trim()).filter(Boolean).map(Number).filter((width) => Number.isFinite(width) && width > 0);
if (WIDTHS.length === 0) throw new Error(`WIDTHS="${WIDTHS_RAW}" names no width (for example WIDTHS=393,768)`);
// The width the run-once checks use (the die-count cap, the result-card auto-dismiss): always the
// narrowest width of this run, so dropping a default width never drops the branch with it.
export const SINGLE_RUN_WIDTH = Math.min(...WIDTHS);
// Lowercase substrings from SHOTS_ONLY ("all" writes every screenshot). Unset by default: a scenario or
// extra check then writes its screenshot only when it fails or when it is marked shot: true.
const SHOTS_ONLY = (process.env.SHOTS_ONLY ?? "").split(",").map((term) => term.trim().toLowerCase()).filter(Boolean);
const SHOTS_ALL = SHOTS_ONLY.includes("all");

// The seed of the active run, set by the runner before the checks start. The live binding is read by the modules.
export let ACTIVE_SEED = null;
export function setActiveSeed(seed) {
  ACTIVE_SEED = seed;
}

// Whether the scenario or check `meta` ({ name, shot }) writes its screenshots this run when it does not
// fail: SHOTS_ALL, a SHOTS_ONLY substring match, or its own shot: true mark.
export function shotWanted(meta) {
  return SHOTS_ALL || meta.shot === true || SHOTS_ONLY.some((term) => meta.name.toLowerCase().includes(term));
}

// Writes the screenshot at `file` when the scenario or check `meta` is selected (see shotWanted).
export async function maybeShot(page, file, meta) {
  if (shotWanted(meta)) await page.screenshot({ path: file });
}

// A check's FAILED screenshot, written once at its first violation: failures always write a shot, even
// when SHOTS_ONLY does not select the check. The write is tracked per page, so closePage and gotoApp
// wait for it before they close or navigate the page, and checkWidth waits for every one before the
// context closes. A screenshot that cannot be taken is logged, not thrown.
const failureShotByPage = new WeakMap();
export const failureShotsPending = new Set();
export function shotFailed(page, meta, width) {
  const shot = page
    .screenshot({ path: join(SHOTS, `${meta.name.replace(/\W+/g, "-")}-FAILED-${width}.png`) })
    .then(
      () => {},
      (error) => console.log(`[${width}px] no failure screenshot for ${meta.name}: ${error.message.split("\n")[0]}`),
    );
  failureShotByPage.set(page, shot);
  failureShotsPending.add(shot);
  shot.finally(() => failureShotsPending.delete(shot));
  return shot;
}

// Resolves once the failure screenshot of `page`, if one was started, has been written or has failed.
export async function failureShotDone(page) {
  await failureShotByPage.get(page);
}

// Closes `page` after its failure screenshot, if any, has been written.
export async function closePage(page) {
  await failureShotDone(page);
  await page.close();
}

// Runs in the browser (handed to page.evaluate as one object): resolves once the web fonts are ready,
// the element `probeSel` exists, and its layout signature — its rect and scroll size, the document's
// scroll size and element count — is unchanged across two animation frames, or after `maxMs` at the
// latest, so a screen with a continuous animation cannot stall the run.
function settleProbe({ probeSel, maxMs }) {
  return (async () => {
    try {
      await document.fonts.ready;
    } catch {
      // Fonts that never finish loading must not stall the run.
    }
    const deadline = performance.now() + maxMs;
    let prev = null;
    let frames = 0;
    await new Promise((done) => {
      const tick = () => {
        const el = document.querySelector(probeSel);
        if (el) {
          const r = el.getBoundingClientRect();
          // The visible text joins the signature, so a text change (a label that swaps, a result that
          // arrives) keeps the page unsettled even when no box moved.
          const text = document.body ? document.body.innerText : "";
          let hash = 0;
          for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0;
          const now = [
            r.left, r.top, r.width, r.height, el.scrollWidth, el.scrollHeight,
            document.documentElement.scrollWidth, document.documentElement.scrollHeight,
            document.querySelectorAll("*").length, text.length, hash,
          ].join(",");
          if (prev !== null && now === prev) return done();
          prev = now;
        }
        if (performance.now() >= deadline || ++frames > 600) return done();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  })();
}

// Waits until the page has settled (see settleProbe). `probe` is a CSS selector that must exist and hold
// a stable layout, defaulting to the body. A failed read is logged once per run: the check goes on with
// an unsettled page rather than stopping, but the cause stays visible.
let settleErrorLogged = false;
export async function settle(page, probe, maxMs = 4000) {
  await page.evaluate(settleProbe, { probeSel: probe ?? "body", maxMs }).catch((error) => {
    if (settleErrorLogged) return;
    settleErrorLogged = true;
    console.log(`settle: the page could not be measured (${error.message.split("\n")[0]}); later checks read an unsettled page`);
  });
}

// Waits for an open modal's shell — the dialog wrapper mounts a beat after the modal content — and then
// for the page to settle on the dialog.
export async function settleDialog(page) {
  await page.waitForSelector('[role="dialog"] [data-testid="modal-sheet"]', { state: "attached", timeout: 10000 }).catch(() => {});
  await settle(page, '[role="dialog"]');
}

// Navigates to `url` and waits until the app is interactive: the load event, then the root layout's
// mount effect — on an E2E web build it exposes the test-only publishing hook, so the hook's presence
// proves React hydrated and the press handlers are attached — then ready fonts and an unchanged layout
// across two animation frames. This replaces networkidle plus a fixed sleep.
export async function gotoApp(page, url) {
  await failureShotDone(page);
  await page.goto(url, { waitUntil: "load", timeout: 120000 });
  await page
    .waitForFunction(() => typeof window.__publishRoll === "function", null, { timeout: 30000, polling: 100 })
    .catch(() => {
      throw new Error(`the server at ${BASE} was not built with EXPO_PUBLIC_E2E (stale server?): window.__publishRoll never appeared on ${url}`);
    });
  // The saved settings and characters load after the first render; the app marks them in state with __appReady.
  await page.waitForFunction(() => window.__appReady === true, null, { timeout: 30000, polling: 100 });
  await settle(page);
}

// Runs in the browser. Returns one message per layout violation inside `root` (an element handle,
// or the whole document when null).
export function findLayoutViolations(root) {
  const nodes = (root ?? document).querySelectorAll("*");
  const out = [];
  const scrollerX = (el) => /(auto|scroll)/.test(getComputedStyle(el).overflowX);
  for (const el of nodes) {
    const r = el.getBoundingClientRect();
    if (r.height === 0) continue;
    const text = (el.textContent || "").trim();
    // Inputs have no text content, so they are named by their placeholder.
    const label = text || el.getAttribute("placeholder") || el.tagName.toLowerCase();
    const fontSize = parseFloat(getComputedStyle(el).fontSize) || 14;
    const lines = r.height / (fontSize * 1.25);
    // Squeezed means many lines of short text (a narrow column), not a long paragraph at a normal width.
    if (el.children.length === 0 && text.length >= 20 && lines >= 5 && text.length / lines < 25)
      out.push(`squeezed text (${Math.round(r.width)}px wide, ${Math.round(r.height)}px tall, ~${Math.round(lines)} lines of ~${Math.round(text.length / lines)} characters): "${text.slice(0, 40)}"`);
    if (r.width === 0) continue;
    const p = el.parentElement;
    if (!p || scrollerX(p)) continue;
    let inScroller = false;
    for (let a = p; a; a = a.parentElement) if (scrollerX(a) && a !== document.documentElement && a !== document.body) { inScroller = true; break; }
    if (inScroller) continue;
    const pr = p.getBoundingClientRect();
    if (pr.width > 0 && r.right > pr.right + 1) out.push(`sticks out of its parent by ${Math.round(r.right - pr.right)}px: "${label.slice(0, 40)}"`);
  }
  return [...new Set(out)];
}

// Samples `shown` (an async check that resolves true while the item is on the page) every 100ms for `ms`.
// Resolves true when the item never appeared in the window, false the first time it did: an absence
// holds across a quiet window, not on a single read.
export async function assertAbsentFor(shown, ms = 400) {
  const end = Date.now() + ms;
  for (;;) {
    if (await shown()) return false;
    if (Date.now() >= end) return true;
    await new Promise((done) => setTimeout(done, 100));
  }
}

// A browser context at `width` without touch, seeded as the runner seeds its per-width contexts (the same viewport,
// device scale and seed). A check that needs a fine pointer (a mouse) on the page uses it, since the runner's contexts
// are touch-emulated. The caller closes it.
export async function newFinePointerContext(browser, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 851 }, deviceScaleFactor: DSF, hasTouch: false, isMobile: false });
  await ctx.addInitScript(seedBrowser, ACTIVE_SEED);
  return ctx;
}

// The stored Character by id, read from the browser's localStorage.
export function readStoredCharacter(page, id) {
  return page.evaluate((charId) => JSON.parse(localStorage.getItem("@dnd5e_characters") ?? "[]").find((c) => c.id === charId) ?? null, id);
}

// Puts the seeded copy of character `id` back in storage on every load of `page`. The seed is written once per
// width's context, so without this a check that reads exact numbers off the character sees whatever earlier
// scenarios at that width changed (rolling abilities on Rendar's builder resets his base scores).
export function restoreSeededCharacter(page, id) {
  const seeded = ACTIVE_SEED.characters.find((c) => c.id === id);
  return page.addInitScript((c) => {
    const list = JSON.parse(localStorage.getItem("@dnd5e_characters") ?? "[]");
    localStorage.setItem("@dnd5e_characters", JSON.stringify(list.map((x) => (x.id === c.id ? c : x))));
  }, seeded);
}

// True when a visible leaf element shows exactly `text` (the stack can keep a hidden copy of the
// previous screen, so a plain first() locator can wait on the hidden one).
export async function waitForVisibleText(page, text) {
  return page
    .waitForFunction(
      (needle) =>
        [...document.querySelectorAll("*")].some(
          (e) => e.children.length === 0 && e.textContent.trim() === needle && e.getBoundingClientRect().height > 0
        ),
      text,
      { timeout: 10000, polling: 100 }
    )
    .then(() => true)
    .catch(() => false);
}

// Checks the shape of the open modal against its width: on phones a bottom sheet flush with the bottom
// edge and full width, a visible strip of background above it (at least about 10% of the screen), a handle
// labelled "Close" at its top and no ✕; on wide screens a centred dialog of at most about 560px with a ✕
// and no handle. Returns one message per violation.
export async function checkModalShape(page, width) {
  const shape = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const sheet = dialog?.querySelector('[data-testid="modal-sheet"]') ?? null;
    if (!sheet) return null;
    const r = sheet.getBoundingClientRect();
    const handle = sheet.querySelector('[aria-label="Close"][role="button"]');
    const hr = handle?.getBoundingClientRect();
    const hasCloseX = [...dialog.querySelectorAll("*")].some(
      (e) => e.children.length === 0 && e.textContent.trim() === "✕",
    );
    return {
      rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width },
      vw: window.innerWidth,
      vh: window.innerHeight,
      handle: hr ? { top: hr.top, bottom: hr.bottom } : null,
      hasCloseX,
    };
  });
  if (!shape) return ['no open modal sheet (data-testid="modal-sheet")'];
  const { rect, vw, vh } = shape;
  const out = [];
  if (width < 600) {
    if (rect.bottom < vh - 1)
      out.push(`the sheet is not flush with the bottom edge (bottom ${Math.round(rect.bottom)}px of ${vh}px)`);
    if (rect.left > 1 || rect.right < vw - 1)
      out.push(`the sheet is not full width (${Math.round(rect.left)}..${Math.round(rect.right)}px of ${vw}px)`);
    if (rect.top < vh * 0.09)
      out.push(`the background strip above the sheet is only ${Math.round(rect.top)}px (${((rect.top / vh) * 100).toFixed(1)}% of ${vh}px), under about 10%`);
    if (shape.hasCloseX) out.push("the phone sheet shows a ✕ button");
    if (!shape.handle) out.push('the phone sheet has no handle labelled "Close"');
    else if (shape.handle.bottom > rect.top + 48) out.push('the "Close" handle is not at the top of the sheet');
  } else {
    if (rect.width > 561) out.push(`the dialog is ${Math.round(rect.width)}px wide, over about 560px`);
    if (rect.bottom >= vh - 1) out.push("the wide-screen dialog sits on the bottom edge instead of centred");
    if (Math.abs(rect.top - (vh - rect.bottom)) > 2)
      out.push(`the dialog is not centred (${Math.round(rect.top)}px above, ${Math.round(vh - rect.bottom)}px below)`);
    if (!shape.hasCloseX) out.push("the wide-screen dialog has no ✕ button");
    if (shape.handle) out.push("the wide-screen dialog shows a drag handle");
  }
  return out;
}

// Closes the open modal through the shell's own close control at the current width: the handle labelled
// "Close" on phones, the ✕ button on wide screens.
export async function closeModalViaShell(page) {
  const handle = page.locator('[aria-label="Close"][role="button"]').first();
  if ((await handle.count()) > 0) await handle.click({ timeout: 5000 });
  else await page.getByText("✕", { exact: true }).first().click({ timeout: 5000 });
}

// Drags the top of the sheet's content (just below the handle) downward with the mouse, the web form of
// the phone's swipe-down: only the sheet's drag handler can close the modal from there, not a button press.
// False when no sheet was found.
export async function swipeSheetDown(page) {
  // The dialog wrapper mounts a beat after the modal content, so wait for it before looking for the sheet.
  await page.waitForSelector('[role="dialog"] [data-testid="modal-sheet"]', { state: "attached", timeout: 10000 }).catch(() => {});
  const pt = await page.evaluate(() => {
    const sheet = document.querySelector('[role="dialog"] [data-testid="modal-sheet"]');
    if (!sheet) return null;
    const r = sheet.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + 44 };
  });
  if (!pt) return false;
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(pt.x, pt.y + i * 24, { steps: 2 });
  await page.mouse.up();
  return true;
}

// Runs in the browser. The open hit point modal (normal or wild shape): the smallest ancestor of its Amount field that holds the title and the buttons.
export function findHpModal() {
  for (let a = document.querySelector('[aria-label="Amount"]'); a; a = a.parentElement) {
    const text = a.textContent || "";
    if ((text.includes("Hit Points") || text.includes("Wild Shape HP")) && text.includes("Set to")) return a;
  }
  return null;
}

// Runs in the browser. Whether the button labelled `text` is disabled, read from the aria-disabled that the Button
// sets on its touch target (the element with a tabindex). Null when no such label is on the page; `state` says what was read.
export function buttonDisabled(text) {
  const el = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.includes(text));
  const target = el?.closest("[tabindex]");
  if (!target) {
    const near = [...document.querySelectorAll("*")].filter((e) => e.children.length === 0 && /Claim|Choose|Starting|Equipment/.test(e.textContent)).map((e) => e.textContent).slice(0, 10);
    return { disabled: null, state: `no button with that label; near: ${near.join(" | ")}` };
  }
  const aria = target.getAttribute("aria-disabled");
  return { disabled: aria === "true", state: `aria-disabled=${aria}` };
}

// "#rrggbb" as the CSS rgb() string getComputedStyle returns.
export function hexToRgbString(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

// Runs in the browser. No <button> or [role="button"] may contain another one: React logs "cannot contain
// a nested <button>" for it and the inner control is not reliably tappable. `scopeSelector` is a CSS selector
// to search inside, or null/"" for the whole document. Returns one message per offending outer button.
export function findNestedButtonViolations(scopeSelector) {
  const root = scopeSelector ? document.querySelector(scopeSelector) : document;
  const out = [];
  if (!root) return out;
  for (const b of root.querySelectorAll('button, [role="button"]')) {
    const inner = b.querySelectorAll('button, [role="button"]');
    if (inner.length > 0) {
      const name = b.getAttribute("aria-label") || (b.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30);
      out.push(`the button "${name}" contains ${inner.length} nested button(s)`);
    }
  }
  return [...new Set(out)];
}
