import test from "node:test";
import assert from "node:assert/strict";
import { raceLoreSections, loreIconName, type RaceLoreSource } from "../src/rules/raceLore.ts";
import { loadSrdCatalog, loadTestCatalog } from "./testUtils.ts";
import type { RaceData } from "../src/types/dnd5e.ts";

const race = (description: string, traits: { name: string; description: string }[] = []): RaceLoreSource => ({
  description,
  traits,
});

test("each heading of the description is one section, in order", () => {
  const sections = raceLoreSections(
    race("### Alpha\n\nFirst text.\n\n### Beta\n\nSecond text.", [
      { name: "Alpha", description: "First text." },
      { name: "Beta", description: "Second text." },
    ]),
  );
  assert.deepEqual(sections, [
    { title: "Alpha", content: "First text." },
    { title: "Beta", content: "Second text." },
  ]);
});

test("a trait its description already has as a section is not shown twice", () => {
  const sections = raceLoreSections(
    race("### Age\n\nAdults at fifteen.", [
      { name: "Age", description: "Adults at fifteen." },
      { name: "Size", description: "Medium." },
    ]),
  );
  assert.deepEqual(
    sections.map((s) => s.title),
    ["Age", "Size"],
  );
  assert.equal(sections.filter((s) => s.title === "Age").length, 1);
});

test("text before the first heading is an Overview section, and blank text is not", () => {
  const withIntro = raceLoreSections(race("A short introduction.\n\n### Age\n\nAdults at fifteen."));
  assert.deepEqual(withIntro[0], { title: "Overview", content: "A short introduction." });
  assert.equal(withIntro[1].title, "Age");

  const blankIntro = raceLoreSections(race("  \n\n### Age\n\nAdults at fifteen."));
  assert.deepEqual(
    blankIntro.map((s) => s.title),
    ["Age"],
  );
});

test("a deeper heading stays inside its section and is not a section of its own", () => {
  const sections = raceLoreSections(race("### Ancestry\n\nPick one.\n\n#### Red\n\nFire.\n\n#### Blue\n\nCold."));
  assert.deepEqual(sections, [{ title: "Ancestry", content: "Pick one.\n\n#### Red\n\nFire.\n\n#### Blue\n\nCold." }]);
});

test("a heading directly followed by a deeper heading keeps that heading's text", () => {
  const sections = raceLoreSections(race("### Ancestry\n#### Red\nFire."));
  assert.deepEqual(sections, [{ title: "Ancestry", content: "#### Red\nFire." }]);
});

test("a heading with no body is not a section and loses no text", () => {
  const sections = raceLoreSections(race("### Empty\n\n### Filled\n\nSome text."));
  assert.deepEqual(sections, [{ title: "Filled", content: "Some text." }]);
});

test("text after a trait inside the description stays in the last section", () => {
  const sections = raceLoreSections(race("### Size\n\nMedium.\n\nA closing note about height.", [{ name: "Size", description: "Medium." }]));
  assert.deepEqual(sections, [{ title: "Size", content: "Medium.\n\nA closing note about height." }]);
});

test("a trait the description lacks is appended with its own text", () => {
  const sections = raceLoreSections(
    race("### Age\n\nAdults at fifteen.", [
      { name: "Age", description: "Adults at fifteen." },
      { name: "Burrow Sense", description: "You can dig." },
    ]),
  );
  assert.deepEqual(sections[1], { title: "Burrow Sense", content: "You can dig." });
});

test("a race with traits and no description shows its traits", () => {
  const sections = raceLoreSections({
    description: "",
    traits: [
      { name: "Keen Eyes", description: "Sharp sight." },
      { name: "Quick Hands", description: "" },
    ],
  });
  assert.deepEqual(sections, [{ title: "Keen Eyes", content: "Sharp sight." }]);
});

test("a race with neither a description nor traits gives no sections", () => {
  assert.deepEqual(raceLoreSections({ description: null, traits: [] }), []);
});

test("icons follow the title, matching age as a whole word only", () => {
  assert.equal(loreIconName("Age"), "hourglass-outline");
  assert.equal(loreIconName("Size"), "body-outline");
  assert.equal(loreIconName("Languages"), "chatbubble-ellipses-outline");
  assert.equal(loreIconName("Alignment"), "compass-outline");
  assert.equal(loreIconName("Damage Resistance"), "information-circle-outline");
  assert.equal(loreIconName("Savage Attacks"), "information-circle-outline");
  assert.equal(loreIconName("Draconic Ancestry"), "information-circle-outline");
});

const RACE_CHECKS = (races: RaceData[]) => {
  for (const race of races) {
    const label = `${race.name} (${race.source})`;
    const sections = raceLoreSections(race);
    const titles = sections.map((s) => s.title);
    for (const s of sections) {
      assert.ok(!s.title.startsWith("#"), `${label}: title "${s.title}" starts with #`);
      assert.ok(s.content.replace(/#/g, "").trim() !== "", `${label}: section "${s.title}" holds only #`);
      for (const line of s.content.split("\n")) {
        assert.ok(!/^#{1,3} /.test(line), `${label}: section "${s.title}" has a heading line "${line}"`);
      }
    }
    assert.equal(new Set(titles).size, titles.length, `${label}: duplicate section titles ${titles.join(", ")}`);
    const intro = (race.description ?? "").split(/^### /m)[0].trim();
    assert.equal(titles.includes("Overview"), intro !== "", `${label}: Overview does not match the text before the first heading`);
    // Every line of the description that is not a heading reaches some section.
    const shown = new Set(sections.flatMap((s) => s.content.split("\n").map((l) => l.trim())));
    for (const line of (race.description ?? "").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || /^### /.test(trimmed)) continue;
      assert.ok(shown.has(trimmed), `${label}: description line lost: "${trimmed}"`);
    }
  }
};

test("the SRD Human's lore is its three sections, each once", () => {
  const human = loadSrdCatalog<RaceData[]>("races").find((race) => race.name === "Human");
  assert.ok(human, "the SRD Baseline has a Human");
  assert.deepEqual(
    raceLoreSections(human).map((s) => s.title),
    ["Age", "Size", "Languages"],
  );
});

test("every race of the SRD Baseline gives clean lore sections", () => {
  RACE_CHECKS(loadSrdCatalog<RaceData[]>("races"));
});

test("every race of the integrated catalog gives clean lore sections", () => {
  RACE_CHECKS(loadTestCatalog<RaceData[]>("races"));
});
