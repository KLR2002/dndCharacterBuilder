// The Home row's race and class line lists every class with its level. The seeded Sorcerer 3 / Warlock 2 reads
// "Human • Sorcerer 3 / Warlock 2" on one line that stays inside its text column at every width. The shared helpers
// are in scripts/lib/layout-support.mjs.

import { join } from "node:path";
import { BASE, SHOTS, closePage, gotoApp, maybeShot, settle, shotFailed } from "../lib/layout-support.mjs";

const EXPECTED = "Human • Sorcerer 3 / Warlock 2";

// Runs in the browser. The smallest element whose text is the line, with its line count (distinct text row tops)
// and its box and its parent's box.
function classLine(text) {
  const el = [...document.querySelectorAll("*")].find(
    (e) => e.children.length === 0 && e.textContent.trim() === text && e.getBoundingClientRect().height > 0,
  );
  if (!el) return null;
  const range = document.createRange();
  range.selectNodeContents(el);
  const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
  const box = el.getBoundingClientRect();
  const parent = el.parentElement.getBoundingClientRect();
  return { lines: tops.size, box: { left: box.left, right: box.right }, parent: { left: parent.left, right: parent.right } };
}

async function checkHomeClassLevels(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px home class line]`;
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
  const seren = await page.getByText("Seren", { exact: true }).first().waitFor({ state: "visible", timeout: 10000 }).then(() => true, () => false);
  if (!seren) {
    fail(`the home list shows no "Seren" card`);
    await closePage(page);
    return failures;
  }
  await settle(page);
  await maybeShot(page, join(SHOTS, `HomeClassLevels-${width}.png`), meta);

  const line = await page.evaluate(classLine, EXPECTED);
  if (!line) {
    fail(`the home row line is not "${EXPECTED}"`);
  } else {
    if (line.lines !== 1) fail(`the home row line wraps to ${line.lines} lines at ${width}px, expected one line`);
    if (line.box.right > line.parent.right + 1 || line.box.left < line.parent.left - 1)
      fail(`the home row line overflows its text column at ${width}px`);
  }
  await closePage(page);
  return failures;
}

export const checks = [{ name: "Home line lists every class with its levels", run: checkHomeClassLevels }];
