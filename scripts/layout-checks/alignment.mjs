// The alignment grid on the Journal tab and the stored alignment outside the nine. The grid is the 3x3 of
// `testID="alignment-grid"`: nine buttons named by their full alignment, in row/column order, at least 44 px, with
// the selected one marked by aria-pressed and its full name shown to the right. The shared helpers are in
// scripts/lib/layout-support.mjs.

import { join } from "node:path";
import { playStep } from "../lib/web-steps.mjs";
import { BASE, SHOTS, closePage, gotoApp, readStoredCharacter, restoreSeededCharacter, shotFailed, waitForVisibleText } from "../lib/layout-support.mjs";
import { CHARACTER_ID, REVIEW_DRAFT_ID } from "../lib/scenarios.mjs";

const NAMES = [
  "Lawful Good", "Neutral Good", "Chaotic Good",
  "Lawful Neutral", "True Neutral", "Chaotic Neutral",
  "Lawful Evil", "Neutral Evil", "Chaotic Evil",
];
const CODES = ["LG", "NG", "CG", "LN", "N", "CN", "LE", "NE", "CE"];
const JOURNAL_ROUTE = `/character/${CHARACTER_ID}`;
const REVIEW_ROUTE = `/build/${REVIEW_DRAFT_ID}?step=review`;

// Runs in the browser. The visible grid cells in document order, and every visible leaf whose whole text is one of the
// nine full names (the selected name to the right of the grid, or a stray pill).
function readAlignmentDom(names) {
  const visible = (el) => el.getClientRects().length > 0;
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  const cells = [...document.querySelectorAll('[role="button"][aria-label]')]
    .filter((el) => names.includes(el.getAttribute("aria-label")) && visible(el))
    .map((el) => ({
      label: el.getAttribute("aria-label"),
      code: el.textContent.trim(),
      pressed: el.getAttribute("aria-pressed"),
      ...box(el),
    }));
  const leaves = [...document.querySelectorAll("*")]
    .filter((el) => el.children.length === 0 && visible(el) && names.includes(el.textContent.trim()))
    .map((el) => ({ text: el.textContent.trim(), ...box(el) }));
  const grid = document.querySelector('[data-testid="alignment-grid"]');
  const gridBox = grid && visible(grid) ? box(grid) : null;
  const hasOtherText = (needle) =>
    [...document.querySelectorAll("*")].some((el) => el.children.length === 0 && visible(el) && el.textContent.trim() === needle);
  const gridTexts = grid
    ? [...grid.querySelectorAll("*")]
        .filter((el) => el.children.length === 0 && visible(el) && el.textContent.trim() !== "")
        .map((el) => el.textContent.trim())
    : [];
  const genderInput = document.querySelector('input[placeholder="e.g. Female / Male / Non-binary"]');
  const alignmentLabel = [...document.querySelectorAll("*")].find(
    (el) => el.children.length === 0 && visible(el) && el.textContent.trim() === "Alignment",
  );
  const span =
    genderInput && alignmentLabel
      ? {
          input: box(genderInput),
          wrapper: box(genderInput.parentElement),
          alignmentWrapper: box(alignmentLabel.parentElement),
        }
      : null;
  return {
    cells,
    leaves,
    gridBox,
    gridTexts,
    span,
    oldTextField: document.querySelectorAll('input[placeholder="e.g. Chaotic Good"]').length,
    unalignedText: hasOtherText("Unaligned"),
  };
}

async function readDom(page) {
  return page.evaluate(readAlignmentDom, NAMES);
}

// The grid shows the nine codes and, with a selection, its full name; any other text (a heading) is a violation.
function textViolations(dom, selected) {
  const allowed = new Set([...CODES, ...(selected ? [selected] : [])]);
  return [...new Set(dom.gridTexts.filter((text) => !allowed.has(text)))];
}

// Writes the character's alignment into storage and loads the route with it. A check uses this, not
// restoreSeededCharacter, because that helper rewrites the seeded copy on every load of its page.
async function openWithAlignment(page, { id, route, alignment }) {
  await gotoApp(page, `${BASE}${route}`);
  await page.evaluate(
    ({ id, alignment }) => {
      const list = JSON.parse(localStorage.getItem("@dnd5e_characters") ?? "[]");
      localStorage.setItem("@dnd5e_characters", JSON.stringify(list.map((c) => (c.id === id ? { ...c, alignment } : c))));
    },
    { id, alignment },
  );
  await gotoApp(page, `${BASE}${route}`);
}

async function openJournal(page) {
  await playStep(page, { tap: { text: "Journal", exact: true } });
  await page.getByText(/character name/i).first().waitFor({ state: "visible", timeout: 10000 });
}

async function tapCell(page, name) {
  await page.getByRole("button", { name, exact: true }).click();
  await page.waitForTimeout(150);
}

async function checkAlignmentGrid(ctx, width, meta) {
  const prefix = `[${width}px alignment grid]`;
  const page = await ctx.newPage();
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
  const shot = (name) => page.locator('[data-testid="alignment-grid"]').screenshot({ path: join(SHOTS, `Alignment-${width}-${name}.png`) });
  const stored = async () => (await readStoredCharacter(page, CHARACTER_ID))?.alignment ?? "";

  await openWithAlignment(page, { id: CHARACTER_ID, route: JOURNAL_ROUTE, alignment: "" });
  await openJournal(page);

  const empty = await readDom(page);
  if (empty.oldTextField > 0) fail("the Journal tab still has the alignment text field");
  for (const text of textViolations(empty, undefined)) fail(`the grid shows "${text}", expected only the nine codes`);
  if (empty.unalignedText) fail('the Journal tab shows "Unaligned"');
  if (empty.leaves.length > 0) fail(`the Journal tab shows alignment text with nothing selected: ${empty.leaves.map((l) => l.text).join(", ")}`);
  if (!empty.gridBox) {
    fail("the Journal tab has no alignment grid (testID alignment-grid)");
    await closePage(page);
    return failures;
  }

  const labels = empty.cells.map((c) => c.label);
  const codes = empty.cells.map((c) => c.code);
  if (empty.cells.length !== 9) fail(`the grid has ${empty.cells.length} cells, expected 9`);
  if (JSON.stringify(labels) !== JSON.stringify(NAMES)) fail(`the grid cells are named ${labels.join(", ")}, expected row/column order`);
  if (JSON.stringify(codes) !== JSON.stringify(CODES)) fail(`the grid codes are ${codes.join(" ")}, expected ${CODES.join(" ")}`);
  for (const cell of empty.cells) {
    if (cell.width < 43.5 || cell.height < 43.5) fail(`the "${cell.label}" cell is ${Math.round(cell.width)} x ${Math.round(cell.height)}, expected at least 44`);
    if (cell.pressed !== "false") fail(`the "${cell.label}" cell has aria-pressed="${cell.pressed}" with nothing selected`);
  }
  for (let row = 0; row < 3; row++) {
    const r = empty.cells.slice(row * 3, row * 3 + 3);
    if (r.some((c) => Math.abs(c.top - r[0].top) > 1)) fail(`row ${row + 1} of the grid is not level`);
    for (let col = 1; col < 3; col++) if (r[col].left <= r[col - 1].left) fail(`row ${row + 1} columns are out of order`);
  }
  for (let col = 0; col < 3; col++) {
    const c = [0, 1, 2].map((row) => empty.cells[row * 3 + col]);
    if (c.some((x) => Math.abs(x.left - c[0].left) > 1)) fail(`column ${col + 1} of the grid is not aligned`);
  }

  if (empty.span) {
    const { input, wrapper, alignmentWrapper } = empty.span;
    if (Math.abs(wrapper.width - alignmentWrapper.width) > 1 || Math.abs(input.width - wrapper.width) > 1) {
      fail(`the Gender field is ${Math.round(input.width)} px wide in a ${Math.round(wrapper.width)} px column, expected the card width (${Math.round(alignmentWrapper.width)} px)`);
    }
  } else {
    fail("the Journal tab has no Gender field next to an Alignment label");
  }
  await shot("empty");

  await tapCell(page, "Lawful Good");
  if ((await stored()) !== "Lawful Good") fail(`tapping "Lawful Good" stored "${await stored()}"`);
  const picked = await readDom(page);
  for (const text of textViolations(picked, "Lawful Good")) fail(`the grid shows "${text}" beside the codes`);
  const pressed = picked.cells.filter((c) => c.pressed === "true").map((c) => c.label);
  if (JSON.stringify(pressed) !== JSON.stringify(["Lawful Good"])) fail(`aria-pressed is true on ${pressed.join(", ") || "no cell"}, expected "Lawful Good"`);
  const rightOfGrid = picked.leaves.find((l) => l.text === "Lawful Good");
  const gridRight = Math.max(...picked.cells.map((c) => c.right));
  if (!rightOfGrid) fail('the selected name "Lawful Good" is not shown');
  else if (rightOfGrid.left < gridRight) fail('the selected name is not to the right of the grid');
  await shot("selected");

  await openWithAlignment(page, { id: CHARACTER_ID, route: JOURNAL_ROUTE, alignment: "Lawful Good" });
  await openJournal(page);
  const reloaded = await readDom(page);
  if (!reloaded.leaves.some((l) => l.text === "Lawful Good") || !reloaded.cells.some((c) => c.label === "Lawful Good" && c.pressed === "true")) {
    fail("the selected alignment is not shown after a reload");
  }

  await tapCell(page, "Chaotic Neutral");
  if ((await stored()) !== "Chaotic Neutral") fail(`changing to "Chaotic Neutral" stored "${await stored()}"`);
  const changed = await readDom(page);
  if (changed.leaves.some((l) => l.text === "Lawful Good") || !changed.leaves.some((l) => l.text === "Chaotic Neutral")) {
    fail('after tapping "Chaotic Neutral" the grid does not show it alone');
  }
  for (const text of textViolations(changed, "Chaotic Neutral")) fail(`the grid shows "${text}" beside the codes`);
  await shot("longest");

  await tapCell(page, "Chaotic Neutral");
  if ((await stored()) !== "") fail(`tapping the selected cell again stored "${await stored()}", expected nothing`);
  const cleared = await readDom(page);
  for (const text of textViolations(cleared, undefined)) fail(`the grid shows "${text}" after clearing`);
  if (cleared.leaves.length > 0 || cleared.cells.some((c) => c.pressed === "true")) fail("tapping the selected cell again did not clear the selection");

  const gridBox = cleared.gridBox;
  await page.mouse.click(gridBox.right + 24, (gridBox.top + gridBox.bottom) / 2);
  await page.waitForTimeout(150);
  if ((await stored()) !== "") fail(`tapping beside the grid stored "${await stored()}"`);

  await restoreSeededCharacter(page, CHARACTER_ID);
  await gotoApp(page, `${BASE}${JOURNAL_ROUTE}`);
  await closePage(page);
  return failures;
}

async function checkUnalignedText(ctx, width, meta) {
  const prefix = `[${width}px unaligned text]`;
  const page = await ctx.newPage();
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

  await openWithAlignment(page, { id: CHARACTER_ID, route: "/", alignment: "Unaligned" });
  if (!(await waitForVisibleText(page, "Unaligned"))) fail('Home does not show "Unaligned"');

  await gotoApp(page, `${BASE}${JOURNAL_ROUTE}`);
  await openJournal(page);
  const journal = await readDom(page);
  if (journal.cells.some((c) => c.pressed === "true")) fail("a grid cell is selected for a value outside the nine");
  if (journal.leaves.length > 0) fail(`the Journal tab shows ${journal.leaves.map((l) => l.text).join(", ")} beside the grid`);
  if (journal.unalignedText) fail('the Journal tab shows "Unaligned"');

  await openWithAlignment(page, { id: REVIEW_DRAFT_ID, route: REVIEW_ROUTE, alignment: "Unaligned" });
  if (!(await waitForVisibleText(page, "Unaligned"))) fail('the Review step does not show "Unaligned"');

  await restoreSeededCharacter(page, CHARACTER_ID);
  await restoreSeededCharacter(page, REVIEW_DRAFT_ID);
  await gotoApp(page, `${BASE}/`);
  await closePage(page);
  return failures;
}

export const checks = [
  { name: "Alignment grid", run: checkAlignmentGrid },
  { name: "Alignment outside the nine", run: checkUnalignedText },
];
