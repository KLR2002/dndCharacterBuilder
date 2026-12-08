// The Journal tab's lore card for a Dragonborn (the Draconic Ancestry table in the first three sections). The seeded
// Human is switched to a Dragonborn in storage for this check and switched back afterwards.

import { join } from "node:path";
import { playStep } from "../lib/web-steps.mjs";
import { makeCatalogReader } from "../lib/app-driver.mjs";
import { BASE, INTEGRATED, ROOT, SHOTS, closePage, findLayoutViolations, gotoApp, readStoredCharacter, settle, shotFailed } from "../lib/layout-support.mjs";
import { WIZARD_ID } from "../lib/scenarios.mjs";

const catalogDir = INTEGRATED ? join(ROOT, "dnd5eToolsScrap", "data") : join(ROOT, "src", "data");
const DRAGONBORN = { name: "Dragonborn", source: makeCatalogReader(catalogDir).catalogSource("races", "Dragonborn") };
const TABLE_HEADER = "Dragon";
const TABLE_COLUMNS = 3;
const TABLE_ROWS = 11; // the header row and ten dragon types

// Runs in the browser. Finds the table by its header cell, then reads each row's cells and where they start, whether
// the table fits its scroll container, and which words are drawn on more than one line.
// The row element is the header cell's grandparent; its siblings are the other rows.
function readLoreTable(header) {
  const card = document.querySelector('[data-testid="race-lore-card"]');
  if (!card) return { error: "the Journal tab has no lore card" };
  const cardText = card.textContent;
  const leaf = [...card.querySelectorAll("*")].find((el) => el.children.length === 0 && el.textContent.trim() === header);
  if (!leaf) return { error: `the lore card has no table cell "${header}"`, cardText };
  const headerRow = leaf.parentElement?.parentElement;
  const table = headerRow?.parentElement;
  if (!headerRow || !table) return { error: "the table cell has no row above it", cardText };
  let scroller = table.parentElement;
  while (scroller && scroller !== card) {
    const overflow = getComputedStyle(scroller).overflowX;
    if (overflow === "auto" || overflow === "scroll") break;
    scroller = scroller.parentElement;
  }
  const rows = [...table.children].map((row) => [...row.children].map((cell) => cell.getBoundingClientRect().left));

  const brokenWords = [];
  for (const row of table.children) {
    for (const cell of row.children) {
      const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (const match of node.textContent.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          if (range.getClientRects().length > 1) brokenWords.push(match[0]);
        }
      }
    }
  }

  const scrollable = scroller && scroller !== card ? { scrollWidth: scroller.scrollWidth, clientWidth: scroller.clientWidth } : null;
  return {
    cardText,
    rows,
    brokenWords,
    scrollable,
    pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}

async function setStoredRace(page, race) {
  await page.evaluate(
    ({ id, race }) => {
      const list = JSON.parse(localStorage.getItem("@dnd5e_characters") ?? "[]");
      localStorage.setItem("@dnd5e_characters", JSON.stringify(list.map((c) => (c.id === id ? { ...c, race } : c))));
    },
    { id: WIZARD_ID, race },
  );
}

async function checkLoreTable(ctx, width, meta) {
  const prefix = `[${width}px lore table]`;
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

  await gotoApp(page, `${BASE}/character/${WIZARD_ID}`);
  const original = (await readStoredCharacter(page, WIZARD_ID))?.race;
  if (!original) fail("the seeded character has no stored race");
  try {
    if (original) {
      await setStoredRace(page, DRAGONBORN);
      await gotoApp(page, `${BASE}/character/${WIZARD_ID}`);
      await playStep(page, { tap: { text: "Journal", exact: true } });
      await page.getByText(/Dragonborn Lore & Biology/).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => fail("the Journal tab shows no Dragonborn Lore & Biology card"));

      await settle(page, '[data-testid="race-lore-card"]');
      const lore = await page.evaluate(readLoreTable, TABLE_HEADER);
      const loreCard = await page.locator('[data-testid="race-lore-card"]').elementHandle();
      for (const violation of await page.evaluate(findLayoutViolations, loreCard)) fail(`the lore card: ${violation}`);
      if (lore.error) {
        fail(lore.error);
      } else {
        for (const bad of ["|", "---", "**"]) {
          if (lore.cardText.includes(bad)) fail(`the lore card shows "${bad}" as text`);
        }
        if (lore.rows.length !== TABLE_ROWS) fail(`the table has ${lore.rows.length} rows, expected ${TABLE_ROWS} (header and ten)`);
        const header = lore.rows[0] ?? [];
        if (header.length !== TABLE_COLUMNS) fail(`the header row has ${header.length} cells, expected ${TABLE_COLUMNS}`);
        lore.rows.forEach((cells, r) => {
          if (cells.length !== header.length) return fail(`table row ${r} has ${cells.length} cells, the header has ${header.length}`);
          cells.forEach((left, c) => {
            if (Math.abs(left - header[c]) > 1) fail(`table row ${r} column ${c + 1} starts at ${left.toFixed(1)}px, the header column at ${header[c].toFixed(1)}px`);
          });
        });
        if (!lore.scrollable) fail("the table has no horizontal scroll container");
        else if (lore.scrollable.scrollWidth > lore.scrollable.clientWidth) fail(`the table is ${lore.scrollable.scrollWidth - lore.scrollable.clientWidth}px wider than its card and scrolls sideways`);
        for (const word of new Set(lore.brokenWords)) fail(`the word "${word}" is broken across lines`);
        if (lore.pageOverflow > 0) fail(`the page scrolls sideways by ${lore.pageOverflow}px`);
        await page.locator('[data-testid="race-lore-card"]').screenshot({ path: join(SHOTS, `RaceLoreTable-${width}.png`) });
      }
    }
  } finally {
    if (original) await setStoredRace(page, original);
    await closePage(page);
  }
  return failures;
}

export const checks = [{ name: "Race lore table", run: checkLoreTable }];
