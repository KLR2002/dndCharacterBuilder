// The sheet chrome and the Home layout: the tab bars and header of a character sheet at each width, and the card layout of
// the character list. The shared helpers are in scripts/lib/layout-support.mjs.

import { join } from "node:path";
import { CHARACTER_ID } from "../lib/scenarios.mjs";
import {
  BASE,
  SHOTS,
  maybeShot,
  shotFailed,
  closePage,
  settle,
  gotoApp,
  findNestedButtonViolations,
} from "../lib/layout-support.mjs";

// The sheet's chrome at one width: on phones one bottom bar holding all six tabs (each a 48dp target with
// an untruncated label), one compact header bar whose menu holds Level up and Edit Build, and the floating
// dice button above the bar; at 768px and up a left rail with the six tabs and the header actions, Stats in
// two columns, and no horizontal scroll. At every width the Stats roll badges must be centred in their card
// (within 2px) and sized to their content (height at most content plus padding and border).
async function checkSheetChrome(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px sheet chrome]`;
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
  const TAB_LABELS = ["Stats", "Actions", "Spells", "Inventory", "Features", "Journal"];

  await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);
  await page.getByText("Stats", { exact: true }).first().click();
  await page.getByText(/hit points/i).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => fail("the Stats tab did not load"));

  const chrome = await page.evaluate((labels) => {
    const bar = document.querySelector('[data-testid="sheet-tab-bar"]');
    const rail = document.querySelector('[data-testid="sheet-tab-rail"]');
    const header = document.querySelector('[data-testid="sheet-header"]');
    const button = document.querySelector('[data-testid="dice-button"]');
    const tabContent = document.querySelector('[data-testid="sheet-tab-content"]')?.firstElementChild ?? null;
    const rect = (el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    };
    const nav = bar ?? rail;
    const tabs = labels.map((label) => {
      const el = nav ? [...nav.querySelectorAll('[role="button"]')].find((b) => b.getAttribute("aria-label") === label) : null;
      if (!el) return { label, missing: true };
      const text = [...el.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim() === label);
      return {
        label,
        rect: rect(el),
        labelTruncated: text ? text.scrollWidth > text.clientWidth + 1 : null,
      };
    });
    const actions = ["Level up", "Edit Build"].map((label) => {
      const el = nav ? [...nav.querySelectorAll('[role="button"]')].find((b) => b.getAttribute("aria-label") === label) : null;
      return { label, present: !!el, rect: el ? rect(el) : null, visibleNow: !!el && el.getBoundingClientRect().height > 0 };
    });
    return {
      bar: bar ? rect(bar) : null,
      rail: rail ? rect(rail) : null,
      headerHeight: header ? rect(header).height : null,
      button: button ? rect(button) : null,
      tabContent: tabContent ? rect(tabContent) : null,
      tabs,
      actions,
      menuCount: document.querySelectorAll('[aria-label="Sheet menu"]').length,
      vw: window.innerWidth,
      vh: window.innerHeight,
      scrollW: document.documentElement.scrollWidth,
    };
  }, TAB_LABELS);

  if (width < 768) {
    if (!chrome.bar) fail("no bottom tab bar (data-testid=\"sheet-tab-bar\") on the phone sheet");
    else {
      if (Math.abs(chrome.bar.bottom - chrome.vh) > 1) fail(`the tab bar is not flush with the bottom edge (bottom ${Math.round(chrome.bar.bottom)} of ${chrome.vh})`);
      for (const tab of chrome.tabs) {
        if (tab.missing) {
          fail(`the tab bar has no "${tab.label}" tab`);
          continue;
        }
        if (tab.rect.height < 47.5) fail(`the "${tab.label}" tab target is ${Math.round(tab.rect.height)}px tall, under 48dp`);
        if (tab.labelTruncated) fail(`the "${tab.label}" tab label is truncated`);
        if (tab.rect.left < chrome.bar.left - 1 || tab.rect.right > chrome.bar.right + 1 || tab.rect.top < chrome.bar.top - 1)
          fail(`the "${tab.label}" tab sticks out of the bar`);
      }
      if (chrome.bar.height < 56) fail(`the tab bar is ${Math.round(chrome.bar.height)}px tall, under 56dp`);
    }
    if (chrome.headerHeight === null || chrome.headerHeight > 96) fail(`the header is ${chrome.headerHeight === null ? "missing" : Math.round(chrome.headerHeight) + "px tall"}, not one compact bar`);
    if (chrome.menuCount !== 1) fail(`the phone header has ${chrome.menuCount} "Sheet menu" buttons, expected 1`);
    // The four header controls — back, HP chip, AC chip, menu — share one 48dp height and one vertical
    // centre; at 320 nothing overflows the row, and the name keeps its ellipsis clipping.
    const controls = await page.evaluate(() => {
      const header = document.querySelector('[data-testid="sheet-header"]');
      const inner = header ? header.firstElementChild : null;
      const rect = (el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, centreY: (r.top + r.bottom) / 2 };
      };
      const found = {};
      for (const id of ["back", "hp", "ac", "menu"]) {
        const el = document.querySelector(`[data-testid="sheet-header-${id}"]`);
        found[id] = el ? rect(el) : null;
      }
      const nameBtn = document.querySelector('[aria-label="Edit character name"]');
      const nameText = nameBtn ? [...nameBtn.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim().length > 0) : null;
      const ncs = nameText ? getComputedStyle(nameText) : null;
      return {
        inner: inner ? { ...rect(inner), scrollWidth: inner.scrollWidth, clientWidth: inner.clientWidth } : null,
        controls: found,
        name: nameText && ncs ? { ...rect(nameText), textOverflow: ncs.textOverflow, overflow: ncs.overflow } : null,
      };
    });
    const controlIds = ["back", "hp", "ac", "menu"];
    for (const id of controlIds) if (!controls.controls[id]) fail(`the phone header has no ${id} control (data-testid="sheet-header-${id}")`);
    if (controlIds.every((id) => controls.controls[id])) {
      for (const id of controlIds) {
        const c = controls.controls[id];
        if (Math.abs(c.height - 48) > 1) fail(`the ${id} header control is ${Math.round(c.height * 10) / 10}px tall, not 48dp ±1`);
      }
      const centres = controlIds.map((id) => controls.controls[id].centreY);
      if (Math.max(...centres) - Math.min(...centres) > 1)
        fail(`the header controls' vertical centres span ${Math.round((Math.max(...centres) - Math.min(...centres)) * 10) / 10}px, not one shared centre ±1`);
      if (width === 320 && controls.inner) {
        for (const id of controlIds) {
          const c = controls.controls[id];
          if (c.left < controls.inner.left - 1 || c.right > controls.inner.right + 1)
            fail(`at 320 the ${id} control overflows the header row (${Math.round(c.left)}..${Math.round(c.right)} of row ${Math.round(controls.inner.left)}..${Math.round(controls.inner.right)})`);
        }
        if (controls.inner.scrollWidth > controls.inner.clientWidth + 1)
          fail(`at 320 the header row overflows by ${controls.inner.scrollWidth - controls.inner.clientWidth}px`);
      }
      if (!controls.name) fail("the header name is missing");
      else {
        if (controls.name.textOverflow !== "ellipsis" || controls.name.overflow !== "hidden")
          fail(`the header name lost its ellipsis clipping (text-overflow: ${controls.name.textOverflow}, overflow: ${controls.name.overflow})`);
        if (controls.inner && controls.name.right > controls.inner.right + 1)
          fail(`the header name overflows the row (right ${Math.round(controls.name.right)} over row right ${Math.round(controls.inner.right)})`);
      }
    }
    for (const action of chrome.actions) if (action.visibleNow) fail(`"${action.label}" is visible in the phone header before the menu opens`);
    if (chrome.button) {
      if (!chrome.bar) fail("cannot check the dice button against a missing bar");
      else if (chrome.button.bottom > chrome.bar.top + 1)
        fail(`the dice button covers the tab bar (button bottom ${Math.round(chrome.button.bottom)} over bar top ${Math.round(chrome.bar.top)})`);
      else if (Math.abs(chrome.bar.top - chrome.button.bottom - 16) > 1)
        fail(`the dice button floats ${Math.round(chrome.bar.top - chrome.button.bottom)}px above the tab bar, not 16px`);
    } else fail("no floating dice button on the sheet");
    // The tab's scroll view ends where the bar starts: no band of background between content and bar.
    if (!chrome.tabContent) fail("no tab content under the sheet (data-testid=\"sheet-tab-content\")");
    else if (chrome.bar && Math.abs(chrome.tabContent.bottom - chrome.bar.top) > 1)
      fail(`the tab content ends ${Math.round(chrome.bar.top - chrome.tabContent.bottom)}px above the tab bar (content bottom ${Math.round(chrome.tabContent.bottom)} over bar top ${Math.round(chrome.bar.top)})`);
    // The menu holds Level up and Edit Build as 48dp rows.
    await page.getByLabel("Sheet menu").first().click();
    await page.waitForSelector('[role="dialog"]', { state: "visible", timeout: 10000 }).catch(() => fail("the sheet menu did not open"));
    const menuRows = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      if (!dialog) return [];
      return ["Level up", "Edit Build"].map((label) => {
        const el = [...dialog.querySelectorAll('[role="button"]')].find((b) => b.getAttribute("aria-label") === label);
        return { label, height: el ? el.getBoundingClientRect().height : null };
      });
    });
    for (const row of menuRows) {
      if (row.height === null) fail(`the sheet menu has no "${row.label}" row`);
      else if (row.height < 47.5) fail(`the menu's "${row.label}" row is ${Math.round(row.height)}px tall, under 48dp`);
    }
    // No button in the sheet header, or in the open menu, may contain another button.
    for (const v of await page.evaluate(findNestedButtonViolations, '[data-testid="sheet-header"]')) fail(`nested button in the sheet header: ${v}`);
    for (const v of await page.evaluate(findNestedButtonViolations, '[role="dialog"]')) fail(`nested button in the sheet menu: ${v}`);
    await page.keyboard.press("Escape");
    await page.waitForSelector('[role="dialog"]', { state: "hidden", timeout: 10000 }).catch(() => fail("Escape did not close the sheet menu"));

    // The bar's height must be re-reported when the sheet regains focus: open Level up from the menu, go
    // back, and the dice button must sit at or above the bar's top again (a pushed screen resets the
    // obstruction to 0 when it pops).
    await page.getByLabel("Sheet menu").first().click();
    await page.getByLabel("Level up").first().click();
    await page.waitForURL(/\/levelup\//, { timeout: 15000 }).catch(() => fail("Level up did not open the Level-Up Flow"));
    await settle(page);
    await page.goBack();
    await page.getByText(/hit points/i).first().waitFor({ state: "visible", timeout: 15000 }).catch(() => fail("the sheet did not come back from Level up"));
    await settle(page);
    const afterBack = await page.evaluate(() => {
      const bar = document.querySelector('[data-testid="sheet-tab-bar"]');
      const button = document.querySelector('[data-testid="dice-button"]');
      if (!bar || !button) return null;
      return { barTop: bar.getBoundingClientRect().top, buttonBottom: button.getBoundingClientRect().bottom };
    });
    if (!afterBack) fail("no tab bar or dice button on the sheet after returning from Level up");
    else if (afterBack.buttonBottom > afterBack.barTop + 1)
      fail(`after returning from Level up the dice button covers the tab bar (button bottom ${Math.round(afterBack.buttonBottom)} over bar top ${Math.round(afterBack.barTop)})`);
  } else {
    if (chrome.bar) fail("the wide sheet still shows the phone bottom tab bar");
    if (!chrome.rail) fail("no left rail (data-testid=\"sheet-tab-rail\") at a wide width");
    else {
      for (const tab of chrome.tabs) {
        if (tab.missing) fail(`the rail has no "${tab.label}" tab`);
        else if (tab.rect.height < 47.5) fail(`the rail's "${tab.label}" tab is ${Math.round(tab.rect.height)}px tall, under 48dp`);
      }
      for (const action of chrome.actions) {
        if (!action.present) fail(`the rail has no "${action.label}" action`);
        else if (action.rect.height < 47.5) fail(`the rail's "${action.label}" action is ${Math.round(action.rect.height)}px tall, under 48dp`);
      }
    }
    if (chrome.menuCount !== 0) fail("the wide header still shows the phone menu button");
    if (chrome.headerHeight === null || chrome.headerHeight > 96) fail(`the wide header is ${chrome.headerHeight === null ? "missing" : Math.round(chrome.headerHeight) + "px tall"}, not one slim bar`);
    // Stats in two columns.
    const cols = await page.evaluate(() => {
      const side = document.querySelector('[data-testid="stats-col-side"]');
      const main = document.querySelector('[data-testid="stats-col-main"]');
      if (!side || !main) return null;
      const a = side.getBoundingClientRect();
      const b = main.getBoundingClientRect();
      return { side: { left: a.left, right: a.right, top: a.top, width: a.width }, main: { left: b.left, right: b.right, top: b.top, width: b.width } };
    });
    if (!cols) fail("the wide Stats tab is not split into its two columns (stats-col-side / stats-col-main)");
    else {
      if (cols.side.width <= 0 || cols.main.width <= 0) fail("one of the wide Stats columns has no width");
      if (cols.side.right > cols.main.left + 1) fail(`the Stats columns overlap (side right ${Math.round(cols.side.right)} over main left ${Math.round(cols.main.left)})`);
      if (Math.abs(cols.side.top - cols.main.top) > 2) fail(`the Stats columns do not start on the same row (tops ${Math.round(cols.side.top)} and ${Math.round(cols.main.top)})`);
    }
    if (chrome.scrollW > chrome.vw + 1) fail(`the wide sheet scrolls sideways by ${chrome.scrollW - chrome.vw}px`);
  }

  // The Stats roll badges: centred in their card and sized to their content, at every width.
  const badges = await page.evaluate(() => {
    const cards = ["str", "dex", "con", "int", "wis", "cha"].map((k) => ({
      name: k,
      card: document.querySelector(`[data-testid="ability-tile-${k}"]`),
      badge: document.querySelector(`[data-testid="roll-badge-check-${k}"]`),
    }));
    cards.push({
      name: "initiative",
      card: document.querySelector('[data-testid="stat-box-initiative"]'),
      badge: document.querySelector('[data-testid="roll-badge-initiative"]'),
    });
    return cards.map(({ name, card, badge }) => {
      if (!card || !badge) return { name, missing: true };
      const cr = card.getBoundingClientRect();
      const br = badge.getBoundingClientRect();
      const cs = getComputedStyle(badge);
      const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const borderY = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
      const contentH = Math.max(0, ...[...badge.children].map((c) => c.getBoundingClientRect().height));
      return {
        name,
        centerOff: Math.abs((br.left + br.right) / 2 - (cr.left + cr.right) / 2),
        height: br.height,
        contentPlusPad: contentH + padY + borderY,
      };
    });
  });
  for (const b of badges) {
    if (b.missing) {
      fail(`no ${b.name} Stats card or roll badge to measure`);
      continue;
    }
    if (b.centerOff > 2) fail(`the ${b.name} roll badge is ${Math.round(b.centerOff * 10) / 10}px off its card's centre axis`);
    if (b.height > b.contentPlusPad + 1)
      fail(`the ${b.name} roll badge is ${Math.round(b.height)}px tall, over its content plus padding (${Math.round(b.contentPlusPad)}px)`);
  }

  // The header's race/class line: on phones race • class and level (no size), whole; at 768px and up the
  // full line with the size. Neither may be truncated at any width.
  const headerLine = await page.evaluate(() => {
    const header = document.querySelector('[data-testid="sheet-header"]');
    if (!header) return null;
    const leaves = [...header.querySelectorAll("*")].filter((e) => e.children.length === 0 && e.getBoundingClientRect().height > 0);
    const sub = leaves.find((e) => e.textContent.includes("•"));
    if (!sub) return null;
    return { text: sub.textContent.trim(), sw: sub.scrollWidth, cw: sub.clientWidth };
  });
  if (!headerLine) fail("the sheet header's race/class line is missing");
  else {
    if (width < 768) {
      if (!/• Paladin 1$/.test(headerLine.text)) fail(`the phone header line is "${headerLine.text}", expected it to end with the class level ("• Paladin 1")`);
      if (/Medium/.test(headerLine.text)) fail(`the phone header line still shows the size: "${headerLine.text}"`);
    } else if (!/• Paladin 1 • Medium$/.test(headerLine.text)) fail(`the wide header line is "${headerLine.text}", expected the full line with the size`);
    if (headerLine.sw > headerLine.cw + 1)
      fail(`the header race/class line is truncated at ${width}px (${headerLine.sw}px of text in ${headerLine.cw}px): "${headerLine.text}"`);
  }

  // The four combat stat cards: four across, or 2x2 when the row is too narrow for four - never a 3+1 wrap -
  // with every label on one line and unclipped.
  const quads = await page.evaluate(() => {
    const ids = ["stat-box-ac", "stat-box-initiative", "stat-box-speed", "stat-box-proficiency"];
    return ids.map((id) => {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (!el) return { id, missing: true };
      const r = el.getBoundingClientRect();
      const label = [...el.querySelectorAll("*")].find((e) => e.children.length === 0 && /^[A-Z ]{4,}$/.test(e.textContent.trim()));
      return {
        id,
        top: r.top,
        width: r.width,
        labelSW: label ? label.scrollWidth : null,
        labelCW: label ? label.clientWidth : null,
        labelH: label ? label.getBoundingClientRect().height : null,
      };
    });
  });
  if (quads.some((q) => q.missing)) fail("missing one of the four combat stat boxes (stat-box-ac / -initiative / -speed / -proficiency)");
  else {
    const rows = new Map();
    for (const q of quads) {
      const key = Math.round(q.top);
      rows.set(key, (rows.get(key) ?? 0) + 1);
    }
    const pattern = [...rows.values()].sort((a, b) => b - a);
    const ok = (pattern.length === 1 && pattern[0] === 4) || (pattern.length === 2 && pattern[0] === 2 && pattern[1] === 2);
    if (!ok) fail(`the four stat cards lay out ${pattern.join("+")} at ${width}px, expected 4 across or 2x2, never 3+1`);
    for (const q of quads) {
      if (q.labelSW !== null && q.labelSW > q.labelCW + 1) fail(`the ${q.id} label is clipped (${q.labelSW}px of text in ${q.labelCW}px)`);
      if (q.labelH !== null && q.labelH > 14) fail(`the ${q.id} label wraps to ${Math.round(q.labelH)}px, over one 9px line`);
    }
  }

  // The rest button's label is "Take Rest" on one line (the short/long choice lives in the modal).
  const rest = await page.evaluate(() => {
    const leaves = [...document.querySelectorAll("*")].filter((e) => e.children.length === 0 && e.getBoundingClientRect().height > 0);
    const restLabel = leaves.find((e) => /Take Rest/.test(e.textContent));
    const condLabel = leaves.find((e) => /^Conditions \(/.test(e.textContent.trim()));
    if (!restLabel) return null;
    return { text: restLabel.textContent.trim(), h: restLabel.getBoundingClientRect().height, condH: condLabel ? condLabel.getBoundingClientRect().height : null };
  });
  if (!rest) fail("no Take Rest button on the Stats tab");
  else {
    if (rest.text !== "Take Rest") fail(`the rest button's label is "${rest.text}", expected "Take Rest"`);
    if (rest.condH !== null && rest.h > rest.condH + 2) fail(`the rest button's label wraps to ${Math.round(rest.h)}px at ${width}px, over the one-line "Conditions" label (${Math.round(rest.condH)}px)`);
  }

  await maybeShot(page, join(SHOTS, `SheetChrome-${width}.png`), meta);
  await closePage(page);
  return failures;
}

// Home at one width: a single-column list on phones, a multi-column card grid at 768px and up, no HP badge on
// any entry, and every finished entry carrying its Lvl badge (drafts read "Draft · <step>").
async function checkHomeLayout(ctx, width, meta) {
  const page = await ctx.newPage();
  const prefix = `[${width}px home layout]`;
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
  // The entry list renders after the header: wait for the first entry before measuring the layout.
  await page.locator('[data-testid^="home-entry-"]').first().waitFor({ state: "visible", timeout: 10000 }).catch(() => {});

  const layout = await page.evaluate(() => {
    const entries = [...document.querySelectorAll('[data-testid^="home-entry-"]')].map((el) => {
      const r = el.getBoundingClientRect();
      const leaves = [...el.querySelectorAll("*")].filter((e) => e.children.length === 0);
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        width: r.width,
        hasLvl: leaves.some((e) => /^Lvl \d+$/.test(e.textContent.trim())),
        isDraft: leaves.some((e) => /^Draft · /.test(e.textContent.trim())),
      };
    });
    const hpBadge = [...document.querySelectorAll("*")].some(
      (e) => e.children.length === 0 && /^HP: /.test(e.textContent.trim()) && e.getBoundingClientRect().height > 0,
    );
    return { entries, hpBadge, vw: window.innerWidth };
  });

  // No button on Home may contain another button (the entry cards' action buttons must be siblings of the
  // entry's main region, not children of it).
  for (const v of await page.evaluate(findNestedButtonViolations, "")) fail(`nested button on Home: ${v}`);

  if (layout.entries.length < 2) fail(`only ${layout.entries.length} home entries found, expected several`);
  if (layout.hpBadge) fail("a home entry still shows an HP badge");
  for (const [i, entry] of layout.entries.entries()) {
    if (!entry.isDraft && !entry.hasLvl) fail(`home entry ${i} is finished but carries no Lvl badge`);
    if (entry.isDraft && entry.hasLvl) fail(`home entry ${i} is a draft but carries a Lvl badge`);
  }
  if (width < 768) {
    // The list ends with the uncategorized rows, which set the reference column. Entries inside folders
    // are indented to its right by at most MAX_FOLDER_INDENT, and an indented entry is narrower by its indent.
    const MAX_FOLDER_INDENT = 48;
    const reference = layout.entries.at(-1)?.left ?? 0;
    const inColumn = (entry) => Math.abs(entry.left - reference) <= 2;
    const columnCount = layout.entries.filter(inColumn).length;
    if (columnCount < 10) fail(`only ${columnCount} home entries share the list's left column, expected at least 10 uncategorized rows`);
    for (const [i, entry] of layout.entries.entries()) {
      const indent = entry.left - reference;
      if (indent < -2 || indent > MAX_FOLDER_INDENT) fail(`home entry ${i} is not in the single list column (left ${Math.round(entry.left)} vs ${Math.round(reference)})`);
      if (inColumn(entry) && entry.width < (layout.vw - 32) * 0.75) fail(`home entry ${i} is only ${Math.round(entry.width)}px wide, not a full-width list row`);
    }
  } else {
    const gridPair = layout.entries.some((a, i) =>
      layout.entries.some((b, j) => j > i && Math.abs(a.top - b.top) <= 2 && Math.abs(a.left - b.left) > 20),
    );
    if (!gridPair) fail("no two home entries share a row: the wide Home is not a grid");
    // Every card keeps its column width: a lone last card must not grow to full width.
    const widths = [...new Set(layout.entries.map((e) => Math.round(e.width)))];
    if (widths.length > 1 && Math.max(...widths) - Math.min(...widths) > 2)
      fail(`the wide grid's entries have unequal widths (${widths.join(", ")}px): a lone last card grew past its column`);
    // The grid's outer edges are the search bar's: the first card of every row starts at the search
    // bar's left edge, the last card of a full row ends at its right edge (±1px), and the cards have
    // equal widths and equal gaps.
    const edges = await page.evaluate(() => {
      const search = document.querySelector('[data-testid="home-search-bar"]');
      const sr = search ? search.getBoundingClientRect() : null;
      const grids = [...document.querySelectorAll('[data-testid="home-grid"]')];
      const entries = [...document.querySelectorAll('[data-testid^="home-entry-"]')].map((el) => {
        const r = el.getBoundingClientRect();
        const grid = el.closest('[data-testid="home-grid"]');
        return { left: r.left, right: r.right, top: r.top, width: r.width, grid: grid ? grids.indexOf(grid) : -1 };
      });
      return { search: sr ? { left: sr.left, right: sr.right } : null, entries };
    });
    if (!edges.search) fail('no search bar (data-testid="home-search-bar") to align the grid against');
    else {
      const cols = width >= 1200 ? 3 : 2;
      const cardWidths = edges.entries.map((e) => e.width);
      if (cardWidths.length > 1 && Math.max(...cardWidths) - Math.min(...cardWidths) > 1)
        fail(`the wide grid's cards have unequal widths (${Math.round(Math.min(...cardWidths))}..${Math.round(Math.max(...cardWidths))}px)`);
      const grids = new Map();
      for (const e of edges.entries) {
        if (!grids.has(e.grid)) grids.set(e.grid, []);
        grids.get(e.grid).push(e);
      }
      const gaps = [];
      for (const entries of grids.values()) {
        const rows = new Map();
        for (const e of entries) {
          const key = [...rows.keys()].find((k) => Math.abs(k - e.top) <= 2);
          if (key === undefined) rows.set(e.top, [e]);
          else rows.get(key).push(e);
        }
        for (const row of rows.values()) {
          row.sort((a, b) => a.left - b.left);
          if (Math.abs(row[0].left - edges.search.left) > 1)
            fail(`a grid row's first card starts ${Math.round(row[0].left - edges.search.left)}px away from the search bar's left edge (${Math.round(row[0].left)} vs ${Math.round(edges.search.left)})`);
          if (row.length === cols && Math.abs(row[row.length - 1].right - edges.search.right) > 1)
            fail(`a full grid row's last card ends ${Math.round(row[row.length - 1].right - edges.search.right)}px away from the search bar's right edge (${Math.round(row[row.length - 1].right)} vs ${Math.round(edges.search.right)})`);
          for (let i = 1; i < row.length; i++) gaps.push(row[i].left - row[i - 1].right);
        }
      }
      if (gaps.length > 1 && Math.max(...gaps) - Math.min(...gaps) > 1)
        fail(`the wide grid's gaps are unequal (${Math.round(Math.min(...gaps))}..${Math.round(Math.max(...gaps))}px)`);
    }
  }
  await maybeShot(page, join(SHOTS, `HomeLayout-${width}.png`), meta);
  await closePage(page);
  return failures;
}

export const checks = [
  { name: "Sheet chrome", run: checkSheetChrome },
  { name: "Home layout", run: checkHomeLayout },
];
