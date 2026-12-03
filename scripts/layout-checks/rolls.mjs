// The roll checks of the Actions and Stats tabs: each roll badge rolls from the character's ledger, the keyboard path to the
// roll sheet and advantage are checked, and a roll leaves the stored character unchanged. The shared helpers are in
// scripts/lib/layout-support.mjs.

import { join } from "node:path";
import { CHARACTER_ID, ACTIONS_ID, WIZARD_ID } from "../lib/scenarios.mjs";
import { ACCENT_PALETTES, BASE_DARK_THEME } from "../../src/constants/theme.ts";
import {
  BASE,
  SHOTS,
  maybeShot,
  shotFailed,
  closePage,
  settle,
  gotoApp,
  findLayoutViolations,
  assertAbsentFor,
  readStoredCharacter,
  restoreSeededCharacter,
  hexToRgbString,
  SINGLE_RUN_WIDTH,
} from "../lib/layout-support.mjs";

// Runs in the browser. Returns the words of the text leaf `name` that the browser lays out across more than
// one line (a word split by a wrap), or null when no visible leaf shows the name.
function attackNameSplitWords(name) {
  const leaf = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim() === name && e.getBoundingClientRect().height > 0);
  if (!leaf) return null;
  const node = [...leaf.childNodes].find((n) => n.nodeType === Node.TEXT_NODE);
  if (!node) return null;
  const out = [];
  for (const m of node.textContent.matchAll(/\S+/g)) {
    const range = document.createRange();
    range.setStart(node, m.index);
    range.setEnd(node, m.index + m[0].length);
    const tops = [...range.getClientRects()].map((r) => r.top);
    // Fragments of one line share a top edge; a line below sits at least a line height lower.
    if (tops.length > 0 && Math.max(...tops) - Math.min(...tops) > 4) out.push(m[0]);
  }
  return out;
}

// The Actions tab's roll badges at one width: a weapon attack's "to hit" badge rolls a d20 with the
// ledger's bonus and offers "Roll damage" on the result card; the damage badge rolls the ledger's pool;
// the keyboard path (context-menu key on the focused badge) opens the roll sheet, and Advantage shows two
// d20s with the dropped one struck through; a forced natural 20 offers "Roll critical damage" with doubled
// dice and the modifier once; a spell attack row rolls its profile's bonus; flat or unparseable damage shows
// plain; tapping a row still opens its details; and every roll leaves the stored character (slots, uses,
// ammunition) unchanged.
async function checkActionRolls(ctx, width, meta) {
  const page = await ctx.newPage();
  // Same as in checkDiceTrayAndLog: the card-with-follow-up check fast-forwards the clock past the 8s
  // auto-dismiss timer instead of sleeping through it.
  await page.clock.install();
  await restoreSeededCharacter(page, CHARACTER_ID);
  const prefix = `[${width}px actions rolls]`;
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
  const shot = (name) => join(SHOTS, `ActionRolls-${name}-${width}.png`);
  const dialogSel = '[role="dialog"]';
  const cardSel = '[data-testid="result-card"]';
  const badgeText = (locator) => locator.textContent().then((t) => (t ?? "").replace(/[\uE000-\uF8FF]/g, "").trim());
  const readCard = () =>
    page.evaluate(() => {
      const card = document.querySelector('[data-testid="result-card"]');
      if (!card) return null;
      const chips = [...card.querySelectorAll('[data-testid="die-chip"]')].map((chip) => ({
        text: (chip.textContent ?? "").replace(/\s+/g, ""),
        struck: [...chip.querySelectorAll("*")].some((el) => getComputedStyle(el).textDecorationLine.includes("line-through")),
      }));
      const leaf = (re) => [...card.querySelectorAll("*")].find((e) => e.children.length === 0 && re.test((e.textContent ?? "").trim()))?.textContent.trim() ?? null;
      return {
        chips,
        modifier: card.querySelector('[data-testid="result-modifier"]')?.textContent ?? "",
        total: card.querySelector('[data-testid="result-total"]')?.textContent ?? "",
        source: card.querySelector('[data-testid="result-source"]')?.textContent ?? "",
        markers: ["Natural 20", "Natural 1", "Critical"].filter((m) => leaf(new RegExp(`^${m}$`))),
        followUp: leaf(/^Roll (critical )?damage$/),
      };
    });
  const storedCharacter = (id) => readStoredCharacter(page, id);
  const setFaces = (faces) => page.evaluate((f) => (window.__setRandomSource ? window.__setRandomSource(f) : "no hook"), faces);

  // The weapon attack row: badges read from the ledger, a tap rolls the attack.
  await gotoApp(page, `${BASE}/character/${ACTIONS_ID}`);
  await page.getByText("Actions", { exact: true }).first().click();
  await page.getByText(/equipped weapon attacks/i).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => fail("the Actions tab did not show EQUIPPED WEAPON ATTACKS"));
  const toHit = page.locator('[data-testid="roll-badge-attack-0-tohit"]');
  const damageBadge = page.locator('[data-testid="roll-badge-attack-0-damage"]');
  if (!(await toHit.isVisible().catch(() => false))) fail('no "to hit" roll badge on the weapon row');
  else if ((await badgeText(toHit)) !== "+5 to hit") fail(`the "to hit" badge reads "${await badgeText(toHit)}", expected "+5 to hit"`);
  if (!(await damageBadge.isVisible().catch(() => false))) fail("no damage roll badge on the weapon row");
  else if ((await badgeText(damageBadge)) !== "1d8 + 3 slashing") fail(`the damage badge reads "${await badgeText(damageBadge)}", expected "1d8 + 3 slashing"`);
  // The badges' accessible names carry the roll's source and value, not just the badge text.
  for (const name of ["Roll Longsword attack, +5", "Roll Longsword damage, 1d8 + 3"]) {
    if (!(await page.getByLabel(name, { exact: true }).first().isVisible().catch(() => false))) fail(`no badge accessible-labelled "${name}"`);
  }
  const before = await storedCharacter(ACTIONS_ID);
  if (!before) fail("the seeded character is not in storage");
  for (const v of await page.evaluate(findLayoutViolations, null)) fail(v);
  // The attack name keeps each word whole, and from 380 px to below the 600 px phone breakpoint the damage
  // badge sits under the to-hit badge instead of beside it.
  const splitWords = await page.evaluate(attackNameSplitWords, "Longsword");
  if (splitWords === null) fail('no "Longsword" title on the weapon row');
  else for (const w of splitWords) fail(`the attack name breaks inside the word "${w}" at ${width}px`);
  const toHitBox = await toHit.boundingBox();
  const damageBox = await damageBadge.boundingBox();
  if (width >= 380 && width < 600 && toHitBox && damageBox && damageBox.y < toHitBox.y + toHitBox.height - 1)
    fail(`the damage badge (top ${Math.round(damageBox.y)}px) sits beside the to-hit badge (bottom ${Math.round(toHitBox.y + toHitBox.height)}px) at ${width}px, expected it below`);
  await maybeShot(page, shot("tab"), meta);

  // Tap the "to hit" badge: a d20 +5, fixed to 15, so total 20, with "Roll damage" on the card and no details modal.
  if ((await setFaces([15])) === "no hook") fail("the test-only random-source hook (window.__setRandomSource) is not exposed on a seeded web build");
  await toHit.click();
  await page.waitForSelector(cardSel, { state: "visible", timeout: 10000 }).catch(() => fail("no result card after tapping the to-hit badge"));
  if (!(await assertAbsentFor(async () => (await page.locator(dialogSel).count()) > 0))) fail("tapping the badge opened the row's details modal");
  let card = await readCard();
  if (!card) fail("the result card disappeared before it could be read");
  else {
    if (card.source !== "Kara · Longsword attack") fail(`the attack card's source is "${card.source}", expected "Kara · Longsword attack"`);
    if (card.chips.length !== 1 || card.chips[0].text !== "15d20" || card.chips[0].struck) fail(`the attack card's faces are ${JSON.stringify(card.chips)}, expected one unstruck 15d20`);
    if (card.modifier !== "+5") fail(`the attack card's modifier is "${card.modifier}", expected "+5"`);
    if (card.total !== "20") fail(`the attack card's total is "${card.total}", expected "20"`);
    if (card.followUp !== "Roll damage") fail(`the attack card's follow-up is "${card.followUp}", expected "Roll damage"`);
  }
  await maybeShot(page, shot("attack"), meta);

  // The card body names the source and total for screen readers, and the follow-up button uses the
  // secondary style, not the accent fill (the screen below has its own primary action).
  if (!(await page.getByLabel("Kara · Longsword attack, total 20", { exact: true }).first().isVisible().catch(() => false)))
    fail('the result card body is not accessible-labelled "Kara · Longsword attack, total 20"');
  // The announcement is web's always-mounted live region, not the card (a card that mounts already
  // populated is not announced reliably); its text names the roll's source and total.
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
  const accentFill = hexToRgbString(ACCENT_PALETTES.crimson.primary);
  const secondaryFill = hexToRgbString(BASE_DARK_THEME.surfaceHighlight);
  const followUpBg = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="result-card"]');
    if (!card) return null;
    const strip = (t) => (t ?? "").replace(/[\uE000-\uF8FF]/g, "").trim();
    // The follow-up renders as a TouchableOpacity; walk up from its text leaf to the element
    // that carries the background fill.
    const leaf = [...card.querySelectorAll("*")].find((e) => e.children.length === 0 && strip(e.textContent) === "Roll damage");
    let el = leaf ?? null;
    while (el && getComputedStyle(el).backgroundColor === "rgba(0, 0, 0, 0)") el = el.parentElement;
    return el ? getComputedStyle(el).backgroundColor : null;
  });
  if (followUpBg === null) fail('no "Roll damage" button on the attack card to measure');
  else if (followUpBg === accentFill || followUpBg !== secondaryFill)
    fail(`the "Roll damage" follow-up's background is ${followUpBg}, expected the secondary fill ${secondaryFill} (not the accent fill ${accentFill}) while the screen below has its own primary action`);

  // The follow-up rolls the damage pool 1d8 + 3 (fixed face clamps to 8 on the d8).
  await page.getByText("Roll damage", { exact: true }).first().click();
  await page.waitForFunction(() => document.querySelector('[data-testid="result-source"]')?.textContent?.includes("damage"), null, { timeout: 10000, polling: 100 }).catch(() => fail("the damage follow-up did not replace the card"));
  card = await readCard();
  if (!card) fail("the damage card disappeared before it could be read");
  else {
    if (card.source !== "Kara · Longsword damage") fail(`the damage card's source is "${card.source}", expected "Kara · Longsword damage"`);
    if (card.chips.length !== 1 || card.chips[0].text !== "8d8") fail(`the damage card's faces are ${JSON.stringify(card.chips)}, expected one 8d8`);
    if (card.modifier !== "+3" || card.total !== "11") fail(`the damage card reads ${card.modifier} / ${card.total}, expected +3 / 11`);
    if (card.followUp !== null) fail(`the damage card offers a follow-up "${card.followUp}", expected none`);
  }

  // The keyboard path to the roll sheet: context-menu key on the focused badge, then Advantage with fixed faces 17 and 9.
  await setFaces([17, 9]);
  await toHit.focus();
  // The badge subscribes its key listener when React processes the focus event.
  await settle(page);
  await page.keyboard.press("ContextMenu");
  await page.waitForSelector(dialogSel, { state: "visible", timeout: 10000 }).catch(() => fail("the context-menu key on the focused badge did not open the roll sheet"));
  for (const label of ["Disadvantage", "Roll", "Advantage"]) {
    if (!(await page.getByText(label, { exact: true }).first().isVisible().catch(() => false))) fail(`the roll sheet does not show "${label}"`);
  }
  await maybeShot(page, shot("sheet"), meta);
  await page.getByText("Advantage", { exact: true }).first().click();
  await page.waitForSelector(dialogSel, { state: "hidden", timeout: 10000 }).catch(() => fail("the roll sheet did not close after choosing Advantage"));
  await page.waitForFunction(() => document.querySelector('[data-testid="result-card"] [data-testid="die-chip"]') !== null, null, { timeout: 10000, polling: 100 }).catch(() => fail("no result card after the sheet's Advantage"));
  card = await readCard();
  if (!card) fail("the advantage card disappeared before it could be read");
  else {
    if (card.chips.length !== 2 || card.chips.some((c) => !c.text.endsWith("d20"))) fail(`advantage shows ${JSON.stringify(card.chips)}, expected two d20s`);
    else if (card.chips.filter((c) => c.struck).length !== 1) fail(`advantage shows ${JSON.stringify(card.chips)}, expected exactly one struck through`);
    else if (card.chips.map((c) => Number(/(\d+)d20/.exec(c.text)?.[1])).join(",") !== "17,9") fail(`advantage faces are ${JSON.stringify(card.chips)}, expected 17 and 9`);
    if (card.total !== "22") fail(`the advantage total is "${card.total}", expected "22" (17 + 5)`);
    if (card.modifier !== "+5") fail(`the advantage card's modifier is "${card.modifier}", expected "+5"`);
  }
  await maybeShot(page, shot("advantage"), meta);

  // A forced natural 20: the card offers "Roll critical damage" and rolls doubled dice, modifier once.
  await setFaces([20]);
  await toHit.click();
  await page.waitForFunction(() => /Roll critical damage/.test(document.querySelector('[data-testid="result-card"]')?.textContent ?? ""), null, { timeout: 10000, polling: 100 }).catch(() => fail("a natural 20 did not offer \"Roll critical damage\""));
  // The page-clock time at which the follow-up card was first seen, the start of the window below.
  const followUpSeenAt = await page.evaluate(() => Date.now());
  card = await readCard();
  if (card) {
    if (!card.markers.includes("Natural 20")) fail(`the natural-20 card's markers are ${JSON.stringify(card.markers)}`);
    if (card.followUp !== "Roll critical damage") fail(`the natural-20 card's follow-up is "${card.followUp}", expected "Roll critical damage"`);
  }
  // A card that still offers a follow-up never auto-dismisses, even after the usual ~8s: the card must
  // stay shown until 8600ms after it was first seen with its follow-up.
  if (width === SINGLE_RUN_WIDTH) {
    const gap = followUpSeenAt + 8600 - (await page.evaluate(() => Date.now()));
    if (gap > 0) await page.clock.fastForward(gap);
    const stayed = await assertAbsentFor(async () => (await page.locator(cardSel).count()) === 0);
    if (!stayed) fail('the natural-20 card with a pending "Roll critical damage" follow-up auto-dismissed');
  }
  await page.getByText("Roll critical damage", { exact: true }).first().click();
  await page.waitForFunction(() => document.querySelector('[data-testid="result-source"]')?.textContent?.includes("damage"), null, { timeout: 10000, polling: 100 }).catch(() => fail("the critical damage follow-up did not roll"));
  card = await readCard();
  if (!card) fail("the critical damage card disappeared before it could be read");
  else {
    if (card.source !== "Kara · Longsword damage") fail(`the critical card's source is "${card.source}"`);
    if (card.chips.length !== 2 || card.chips.some((c) => c.text !== "8d8")) fail(`critical damage shows ${JSON.stringify(card.chips)}, expected two doubled 8d8 (faces clamp to 8)`);
    if (card.modifier !== "+3" || card.total !== "19") fail(`critical damage reads ${card.modifier} / ${card.total}, expected +3 / 19 (the modifier once)`);
    if (!card.markers.includes("Critical")) fail(`the critical card's markers are ${JSON.stringify(card.markers)}, expected Critical`);
  }
  await maybeShot(page, shot("critical"), meta);
  await setFaces(null);

  // Tapping the row (not the badge) still opens its details.
  await page.getByText("Longsword", { exact: true }).first().click();
  await page.waitForSelector(dialogSel, { state: "visible", timeout: 10000 }).catch(() => fail("tapping the weapon row did not open its details modal"));
  await page.keyboard.press("Escape");
  await page.waitForSelector(dialogSel, { state: "hidden", timeout: 10000 }).catch(() => fail("Escape did not close the details modal"));

  // A spell attack row rolls its casting profile's bonus; its non-pool damage label stays plain.
  await gotoApp(page, `${BASE}/character/${WIZARD_ID}`);
  await page.getByText("Actions", { exact: true }).first().click();
  await page.getByText(/spell attacks/i).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => fail("the Actions tab did not show SPELL ATTACKS"));
  // The snapshot window covers both seeded characters: Kara (a limited-use feature with a use left and
  // ammunition) and Elowen (spell slots left, a use left, ammunition). Loading a sheet normalizes the
  // stored record once, so the wizard's "before" is read after her page has loaded, before any roll.
  const beforeWizard = await storedCharacter(WIZARD_ID);
  if (!beforeWizard) fail("the seeded wizard is not in storage");
  const spellToHit = page.locator('[data-testid="roll-badge-spell-0-tohit"]');
  if (!(await spellToHit.isVisible().catch(() => false))) fail("the Fire Bolt row has no to-hit roll badge");
  else if ((await badgeText(spellToHit)) !== "+5 to hit") fail(`the spell badge reads "${await badgeText(spellToHit)}", expected "+5 to hit"`);
  if (!(await page.getByLabel("Roll Fire Bolt attack, +5", { exact: true }).first().isVisible().catch(() => false)))
    fail('no spell badge accessible-labelled "Roll Fire Bolt attack, +5"');
  if (!(await assertAbsentFor(async () => (await page.locator('[data-testid="roll-badge-spell-0-damage"]').count()) > 0))) fail('the "Cantrip scaling" damage shows a roll badge');
  const plainDamage = await page.evaluate(() => {
    const el = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim() === "Cantrip scaling");
    return el ? el.closest('[data-testid^="roll-badge"]') === null : false;
  });
  if (!plainDamage) fail('"Cantrip scaling" is inside a roll badge, expected plain text');
  // Only spells that make a spell attack get a "to hit" badge: Light and Mage Hand (rows 1 and 2) keep
  // their rows and their plain damage label, but no to-hit roll badge.
  for (const idx of [1, 2]) {
    if (!(await assertAbsentFor(async () => (await page.locator(`[data-testid="roll-badge-spell-${idx}-tohit"]`).count()) > 0)))
      fail(`spell row ${idx} (Light / Mage Hand, no spell attack) shows a "to hit" roll badge`);
  }
  await setFaces([11]);
  await spellToHit.click();
  await page.waitForSelector(cardSel, { state: "visible", timeout: 10000 }).catch(() => fail("no result card after tapping the spell badge"));
  card = await readCard();
  if (!card) fail("the spell card disappeared before it could be read");
  else {
    if (card.source !== "Elowen · Fire Bolt attack") fail(`the spell card's source is "${card.source}", expected "Elowen · Fire Bolt attack"`);
    if (card.chips.length !== 1 || card.chips[0].text !== "11d20") fail(`the spell card's faces are ${JSON.stringify(card.chips)}, expected one 11d20`);
    if (card.modifier !== "+5" || card.total !== "16") fail(`the spell card reads ${card.modifier} / ${card.total}, expected +5 / 16`);
    if (card.followUp !== null) fail(`the spell card offers a follow-up "${card.followUp}", expected none (no damage pool)`);
  }
  await setFaces(null);

  // The unarmed fallback row: the to-hit badge rolls, the flat damage shows plain.
  await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);
  await page.getByText("Actions", { exact: true }).first().click();
  await page.getByText(/attack action/i).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => fail("the Actions tab did not load for the unarmed fallback"));
  const unarmedToHit = page.locator('[data-testid="roll-badge-unarmed-tohit"]');
  if (!(await unarmedToHit.isVisible().catch(() => false))) fail("the unarmed fallback row has no to-hit roll badge");
  else if ((await badgeText(unarmedToHit)) !== "+3 to hit") fail(`the unarmed badge reads "${await badgeText(unarmedToHit)}", expected "+3 to hit"`);
  if (!(await page.getByLabel("Roll Unarmed Strike attack, +3", { exact: true }).first().isVisible().catch(() => false)))
    fail('no unarmed badge accessible-labelled "Roll Unarmed Strike attack, +3"');
  if (!(await assertAbsentFor(async () => (await page.locator('[data-testid="roll-badge-unarmed-damage"]').count()) > 0))) fail("the flat unarmed damage shows a roll badge");
  await setFaces([7]);
  await unarmedToHit.click();
  await page.waitForSelector(cardSel, { state: "visible", timeout: 10000 }).catch(() => fail("no result card after tapping the unarmed badge"));
  card = await readCard();
  if (!card) fail("the unarmed card disappeared before it could be read");
  else {
    if (card.source !== "Rendar · Unarmed Strike attack") fail(`the unarmed card's source is "${card.source}", expected "Rendar · Unarmed Strike attack"`);
    if (card.modifier !== "+3" || card.total !== "10") fail(`the unarmed card reads ${card.modifier} / ${card.total}, expected +3 / 10`);
    if (card.followUp !== null) fail(`the unarmed card offers a follow-up "${card.followUp}", expected none (flat damage)`);
  }
  await setFaces(null);

  // Nothing was spent: every roll above — the weapon attack, its damage, the critical damage and the
  // spell attack — left both stored characters byte-identical (slots, uses and ammunition included).
  const after = await storedCharacter(ACTIONS_ID);
  if (!after) fail("the seeded character vanished from storage");
  else if (JSON.stringify(after) !== JSON.stringify(before)) fail("the rolls changed the stored character (slots, uses or ammunition)");
  const afterWizard = await storedCharacter(WIZARD_ID);
  if (!afterWizard) fail("the seeded wizard vanished from storage");
  else if (JSON.stringify(afterWizard) !== JSON.stringify(beforeWizard)) fail("the spell attack changed the stored wizard (slots, uses or ammunition)");
  await closePage(page);
  return failures;
}

// The Stats tab's roll badges: a check, a save, a skill and initiative roll d20 + their bonus; the keyboard
// path to the roll sheet rolls with advantage (two d20s, one struck through); the initiative box still opens
// its breakdown modal when tapped outside the badge.
async function checkStatsRolls(ctx, width, meta) {
  const page = await ctx.newPage();
  await restoreSeededCharacter(page, CHARACTER_ID);
  const prefix = `[${width}px stats rolls]`;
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
  const shot = (name) => join(SHOTS, `StatsRolls-${name}-${width}.png`);
  const dialogSel = '[role="dialog"]';
  const cardSel = '[data-testid="result-card"]';
  const badgeText = (locator) => locator.textContent().then((t) => (t ?? "").replace(/[\uE000-\uF8FF]/g, "").trim());
  const readCard = () =>
    page.evaluate(() => {
      const card = document.querySelector('[data-testid="result-card"]');
      if (!card) return null;
      const chips = [...card.querySelectorAll('[data-testid="die-chip"]')].map((chip) => ({
        text: (chip.textContent ?? "").replace(/\s+/g, ""),
        struck: [...chip.querySelectorAll("*")].some((el) => getComputedStyle(el).textDecorationLine.includes("line-through")),
      }));
      const leaf = (re) => [...card.querySelectorAll("*")].find((e) => e.children.length === 0 && re.test((e.textContent ?? "").trim()))?.textContent.trim() ?? null;
      return {
        chips,
        modifier: card.querySelector('[data-testid="result-modifier"]')?.textContent ?? "",
        total: card.querySelector('[data-testid="result-total"]')?.textContent ?? "",
        source: card.querySelector('[data-testid="result-source"]')?.textContent ?? "",
        markers: ["Natural 20", "Natural 1", "Critical"].filter((m) => leaf(new RegExp(`^${m}$`))),
        followUp: leaf(/^Roll (critical )?damage$/),
      };
    });
  const setFaces = (faces) => page.evaluate((f) => (window.__setRandomSource ? window.__setRandomSource(f) : "no hook"), faces);
  const dismissCard = async () => {
    await page.getByLabel("Dismiss result").click({ timeout: 3000 }).catch(() => {});
    await page.waitForSelector(cardSel, { state: "hidden", timeout: 3000 }).catch(() => {});
  };

  await gotoApp(page, `${BASE}/character/${CHARACTER_ID}`);
  await page.getByText("Stats", { exact: true }).first().click();
  await page.getByText(/ability scores/i).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => fail("the Stats tab did not load"));

  // Every ability check, the proficient save, a skill and initiative are roll badges with the engine's bonus.
  const badges = [
    ["str check", '[data-testid="roll-badge-check-str"]', "+1"],
    ["dex check", '[data-testid="roll-badge-check-dex"]', "+0"],
    ["con check", '[data-testid="roll-badge-check-con"]', "+0"],
    ["int check", '[data-testid="roll-badge-check-int"]', "+0"],
    ["wis check", '[data-testid="roll-badge-check-wis"]', "+0"],
    ["cha check", '[data-testid="roll-badge-check-cha"]', "+0"],
    ["wis save", '[data-testid="roll-badge-save-wis"]', "+2"],
    ["athletics", '[data-testid="roll-badge-skill-athletics"]', "+1"],
    ["initiative", '[data-testid="roll-badge-initiative"]', "+0"],
  ];
  for (const [name, sel, label] of badges) {
    const loc = page.locator(sel);
    if (!(await loc.isVisible().catch(() => false))) fail(`the Stats tab has no ${name} roll badge`);
    else if ((await badgeText(loc)) !== label) fail(`the ${name} badge reads "${await badgeText(loc)}", expected "${label}"`);
  }
  // The badges' accessible names carry the roll's source and value, so a screen reader can tell ~30
  // badges apart ("Roll Strength check, +1", not "Roll +1").
  for (const name of ["Roll Strength check, +1", "Roll Dexterity check, +0", "Roll Wisdom save, +2", "Roll Athletics, +1", "Roll Initiative, +0"]) {
    if (!(await page.getByLabel(name, { exact: true }).first().isVisible().catch(() => false))) fail(`no badge accessible-labelled "${name}"`);
  }
  for (const v of await page.evaluate(findLayoutViolations, null)) fail(v);
  await maybeShot(page, shot("tab"), meta);

  if ((await setFaces([12])) === "no hook") fail("the test-only random-source hook (window.__setRandomSource) is not exposed on a seeded web build");

  // Tap the Strength check badge: d20 + 1, fixed to 12, so total 13, logged as "Rendar · Strength check".
  await page.locator('[data-testid="roll-badge-check-str"]').click();
  await page.waitForSelector(cardSel, { state: "visible", timeout: 10000 }).catch(() => fail("no result card after tapping the Strength check badge"));
  if (!(await assertAbsentFor(async () => (await page.locator(dialogSel).count()) > 0))) fail("tapping the check badge opened a modal");
  let card = await readCard();
  if (!card) fail("the check card disappeared before it could be read");
  else {
    if (card.source !== "Rendar · Strength check") fail(`the check card's source is "${card.source}", expected "Rendar · Strength check"`);
    if (card.chips.length !== 1 || card.chips[0].text !== "12d20" || card.chips[0].struck) fail(`the check card's faces are ${JSON.stringify(card.chips)}, expected one unstruck 12d20`);
    if (card.modifier !== "+1" || card.total !== "13") fail(`the check card reads ${card.modifier} / ${card.total}, expected +1 / 13`);
    if (card.followUp !== null) fail(`the check card offers a follow-up "${card.followUp}", expected none`);
  }
  await maybeShot(page, shot("check"), meta);
  await dismissCard();

  // The Wisdom save: d20 + 2, fixed to 5, so total 7.
  await setFaces([5]);
  await page.locator('[data-testid="roll-badge-save-wis"]').click();
  await page.waitForSelector(cardSel, { state: "visible", timeout: 10000 }).catch(() => fail("no result card after tapping the Wisdom save badge"));
  card = await readCard();
  if (!card) fail("the save card disappeared before it could be read");
  else {
    if (card.source !== "Rendar · Wisdom save") fail(`the save card's source is "${card.source}", expected "Rendar · Wisdom save"`);
    if (card.chips.length !== 1 || card.chips[0].text !== "5d20" || card.chips[0].struck) fail(`the save card's faces are ${JSON.stringify(card.chips)}, expected one unstruck 5d20`);
    if (card.modifier !== "+2" || card.total !== "7") fail(`the save card reads ${card.modifier} / ${card.total}, expected +2 / 7`);
  }
  await maybeShot(page, shot("save"), meta);
  await dismissCard();

  // The Athletics skill: d20 + 1, fixed to 18, so total 19.
  await setFaces([18]);
  await page.locator('[data-testid="roll-badge-skill-athletics"]').click();
  await page.waitForSelector(cardSel, { state: "visible", timeout: 10000 }).catch(() => fail("no result card after tapping the Athletics badge"));
  card = await readCard();
  if (!card) fail("the skill card disappeared before it could be read");
  else {
    if (card.source !== "Rendar · Athletics") fail(`the skill card's source is "${card.source}", expected "Rendar · Athletics"`);
    if (card.chips.length !== 1 || card.chips[0].text !== "18d20" || card.chips[0].struck) fail(`the skill card's faces are ${JSON.stringify(card.chips)}, expected one unstruck 18d20`);
    if (card.modifier !== "+1" || card.total !== "19") fail(`the skill card reads ${card.modifier} / ${card.total}, expected +1 / 19`);
  }
  await maybeShot(page, shot("skill"), meta);
  await dismissCard();

  // The keyboard path to the roll sheet on the initiative badge: the context-menu key opens it, Advantage
  // rolls two d20s (17 and 3) with the lower struck through, total 17 with the +0 initiative.
  await setFaces([17, 3]);
  const initiativeBadge = page.locator('[data-testid="roll-badge-initiative"]');
  await initiativeBadge.focus();
  // The badge subscribes its key listener when React processes the focus event.
  await settle(page);
  await page.keyboard.press("ContextMenu");
  await page.waitForSelector(dialogSel, { state: "visible", timeout: 10000 }).catch(() => fail("the context-menu key on the focused initiative badge did not open the roll sheet"));
  for (const label of ["Disadvantage", "Roll", "Advantage"]) {
    if (!(await page.getByText(label, { exact: true }).first().isVisible().catch(() => false))) fail(`the roll sheet does not show "${label}"`);
  }
  await maybeShot(page, shot("sheet"), meta);
  await page.getByText("Advantage", { exact: true }).first().click();
  await page.waitForSelector(dialogSel, { state: "hidden", timeout: 10000 }).catch(() => fail("the roll sheet did not close after choosing Advantage"));
  await page.waitForFunction(() => document.querySelector('[data-testid="result-card"] [data-testid="die-chip"]') !== null, null, { timeout: 10000, polling: 100 }).catch(() => fail("no result card after the sheet's Advantage"));
  card = await readCard();
  if (!card) fail("the advantage card disappeared before it could be read");
  else {
    if (card.source !== "Rendar · Initiative") fail(`the initiative card's source is "${card.source}", expected "Rendar · Initiative"`);
    if (card.chips.length !== 2 || card.chips.some((c) => !c.text.endsWith("d20"))) fail(`advantage shows ${JSON.stringify(card.chips)}, expected two d20s`);
    else if (card.chips.filter((c) => c.struck).length !== 1) fail(`advantage shows ${JSON.stringify(card.chips)}, expected exactly one struck through`);
    else if (card.chips.map((c) => Number(/(\d+)d20/.exec(c.text)?.[1])).join(",") !== "17,3") fail(`advantage faces are ${JSON.stringify(card.chips)}, expected 17 and 3`);
    else if (!card.chips[1].struck) fail(`the dropped d20 is ${JSON.stringify(card.chips)}, expected the 3 struck through`);
    // A zero modifier renders no modifier chip on the card, so the modifier element is absent.
    if (card.modifier !== "" || card.total !== "17") fail(`the advantage card reads ${card.modifier} / ${card.total}, expected no modifier / 17 (17 kept)`);
  }
  await maybeShot(page, shot("advantage"), meta);
  await setFaces(null);
  await dismissCard();

  // Tapping the initiative box outside the badge still opens its breakdown modal.
  await page.getByText("INITIATIVE", { exact: true }).first().click();
  await page.waitForSelector(dialogSel, { state: "visible", timeout: 10000 }).catch(() => fail("tapping the initiative box did not open its breakdown modal"));
  await page.keyboard.press("Escape");
  await page.waitForSelector(dialogSel, { state: "hidden", timeout: 10000 }).catch(() => fail("Escape did not close the breakdown modal"));

  await closePage(page);
  return failures;
}

export const checks = [
  { name: "Actions rolls", run: checkActionRolls },
  { name: "Stats rolls", run: checkStatsRolls },
];
