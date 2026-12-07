// The portrait thumbnails: the square box on the Journal tab and the card thumbnail on Home that show a character's
// picture (PORTRAIT_URI, a 3:1 image) are square and filled from the picture's centre, not stretched or letterboxed.
// The shared helpers are in scripts/lib/layout-support.mjs.

import { join } from "node:path";
import { playStep } from "../lib/web-steps.mjs";
import { BASE, SHOTS, closePage, gotoApp, shotFailed } from "../lib/layout-support.mjs";
import { CHARACTER_ID, PORTRAIT_URI } from "../lib/scenarios.mjs";

// Runs in the browser. Marks the visible box that shows the picture `src` with `data-portrait-check` = `label`, and
// returns its size and the CSS fit of the picture. react-native-web's Image is a box holding a child view that is the
// one painted with the picture as its background-image (the fit is on that child) and the picture's hidden <img>.
function markPortraitBox({ src, label }) {
  const imgs = [...document.querySelectorAll("img")].filter((img) => img.getAttribute("src") === src);
  const visible = imgs.map((img) => img.parentElement).filter((box) => box && box.getClientRects().length > 0);
  if (visible.length !== 1) return { count: visible.length };
  const box = visible[0];
  box.setAttribute("data-portrait-check", label);
  const rect = box.getBoundingClientRect();
  const painted = getComputedStyle(box.firstElementChild);
  return { count: 1, width: rect.width, height: rect.height, size: painted.backgroundSize, position: painted.backgroundPosition };
}

// Runs in the browser, on a PNG of the box given as base64. The share of a 9x9 grid of points inside the box's
// middle 80% that is green. A centre crop of the picture is all green; a stretched or letterboxed one is not.
async function greenShare(pngBase64) {
  const blob = await (await fetch(`data:image/png;base64,${pngBase64}`)).blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0);
  let green = 0;
  let total = 0;
  for (let i = 1; i <= 9; i++) {
    for (let j = 1; j <= 9; j++) {
      const [r, g, b, a] = ctx.getImageData(Math.round((bitmap.width * i) / 10), Math.round((bitmap.height * j) / 10), 1, 1).data;
      total++;
      if (a > 200 && r < 80 && g > 160 && b < 80) green++;
    }
  }
  return green / total;
}

// Checks one thumbnail on the page: exactly one visible box, square, cover-fitted from the centre, and its pixels
// green all the way across. Each violation is reported through `fail`.
async function checkThumbnail(page, where, fail) {
  const label = `portrait-${where.toLowerCase()}`;
  const box = await page.evaluate(markPortraitBox, { src: PORTRAIT_URI, label });
  if (box.count !== 1) {
    fail(`the ${where} shows ${box.count} portrait thumbnail(s), expected 1`);
    return;
  }
  if (Math.abs(box.width - box.height) > 1 || box.width === 0) {
    fail(`the ${where} portrait box is ${Math.round(box.width)} x ${Math.round(box.height)}, expected a square`);
  }
  if (box.size !== "cover") fail(`the ${where} portrait is drawn with background-size "${box.size}", expected "cover"`);
  if (box.position !== "50% 50%") fail(`the ${where} portrait is positioned at "${box.position}", expected the centre`);
  const png = await page.locator(`[data-portrait-check="${label}"]`).screenshot({ path: join(SHOTS, `Portrait-${where}.png`) });
  const share = await page.evaluate(greenShare, png.toString("base64"));
  if (share < 0.95) {
    fail(`the ${where} portrait is not a centre crop of the picture: ${Math.round(share * 100)}% of its middle is the picture's green third`);
  }
}

// The Journal tab's portrait box and Home's card thumbnail of the seeded character (Rendar) with the wide picture.
async function checkPortraitThumbnails(ctx, width, meta) {
  const prefix = `[${width}px portrait thumbnails]`;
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
  const pictureShown = () =>
    page.waitForFunction((src) => [...document.querySelectorAll("img")].some((img) => img.getAttribute("src") === src), PORTRAIT_URI, {
      timeout: 10000,
    });

  await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);
  await playStep(page, { tap: { text: "Journal", exact: true } });
  await page.getByText(/character name/i).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
  await pictureShown().catch(() => fail("the Journal tab shows no picture"));
  await checkThumbnail(page, "Journal", fail);

  await gotoApp(page, `${BASE}/`);
  await page.getByText(/5e Character Builder/).first().waitFor({ state: "visible", timeout: 10000 });
  await pictureShown().catch(() => fail("the Home list shows no picture"));
  await checkThumbnail(page, "Home", fail);

  await closePage(page);
  return failures;
}

export const checks = [{ name: "Portrait thumbnails", run: checkPortraitThumbnails }];
