import test from "node:test";
import assert from "node:assert/strict";
import { ALL_BOOKS } from "../src/constants/books.ts";
import { makeChar } from "./testUtils.ts";
import { characterSpeeds, shownSpeedModes } from "../src/rules/speed.ts";
import { beastSpeedLine } from "../src/rules/wildShape.ts";

// A made-up swimmer: walk 30 and swim 30, passed to the speed reader as the race.
const swimmer = { name: "Test Swimmer", speed: { walk: 30, swim: 30 }, traits: [] };
const opts = (walk: number) => ({ race: { ...swimmer, speed: { walk, swim: 30 } }, activeBooks: ALL_BOOKS });

test("Grappled sets walk and swim to 0, each detail naming Grappled", () => {
  const speeds = characterSpeeds(makeChar({ conditions: ["Grappled"] }), opts(30));
  assert.equal(speeds.walk, 0);
  assert.equal(speeds.swim, 0);
  assert.ok(speeds.details.some(d => d.mode === "walk" && d.speed === 0 && d.source === "Grappled"));
  assert.ok(speeds.details.some(d => d.mode === "swim" && d.speed === 0 && d.source === "Grappled"));
});

test("Restrained sets every speed to 0", () => {
  const speeds = characterSpeeds(makeChar({ conditions: ["Restrained"] }), opts(30));
  assert.equal(speeds.walk, 0);
  assert.equal(speeds.swim, 0);
  assert.ok(speeds.details.some(d => d.mode === "walk" && d.source === "Restrained"));
});

test("Exhaustion 5 sets every speed to 0 and names its level", () => {
  const speeds = characterSpeeds(makeChar({ conditions: ["Exhaustion 5"] }), opts(30));
  assert.equal(speeds.walk, 0);
  assert.equal(speeds.swim, 0);
  assert.ok(speeds.details.some(d => d.mode === "swim" && d.speed === 0 && d.source === "Exhaustion 5"));
});

test("Exhaustion 6 changes nothing more than Exhaustion 5", () => {
  const five = characterSpeeds(makeChar({ conditions: ["Exhaustion 5"] }), opts(30));
  const six = characterSpeeds(makeChar({ conditions: ["Exhaustion 6"] }), opts(30));
  assert.equal(six.walk, five.walk);
  assert.equal(six.swim, five.swim);
  assert.equal(six.walk, 0);
  assert.ok(six.details.some(d => d.mode === "walk" && d.source === "Exhaustion 6"));
});

test("Exhaustion 2 and 3 halve walk and swim to 15 and name the level", () => {
  const two = characterSpeeds(makeChar({ conditions: ["Exhaustion 2"] }), opts(30));
  assert.equal(two.walk, 15);
  assert.equal(two.swim, 15);
  assert.ok(two.details.some(d => d.mode === "walk" && d.speed === 15 && d.source === "Exhaustion 2"));
  assert.ok(two.details.some(d => d.mode === "swim" && d.speed === 15 && d.source === "Exhaustion 2"));

  const three = characterSpeeds(makeChar({ conditions: ["Exhaustion 3"] }), opts(30));
  assert.equal(three.walk, 15);
  assert.equal(three.swim, 15);
  assert.ok(three.details.some(d => d.mode === "walk" && d.source === "Exhaustion 3"));
});

test("halving rounds down: walk 25 at Exhaustion 2 reads 12", () => {
  const speeds = characterSpeeds(makeChar({ conditions: ["Exhaustion 2"] }), opts(25));
  assert.equal(speeds.walk, 12);
});

test("Grappled with Exhaustion 2 reads 0 and names Grappled", () => {
  const speeds = characterSpeeds(makeChar({ conditions: ["Grappled", "Exhaustion 2"] }), opts(30));
  assert.equal(speeds.walk, 0);
  assert.equal(speeds.swim, 0);
  assert.ok(speeds.details.some(d => d.mode === "walk" && d.source === "Grappled"));
  assert.ok(!speeds.details.some(d => d.source === "Exhaustion 2"));
});

test("no condition leaves the speeds and their details unchanged", () => {
  const speeds = characterSpeeds(makeChar(), opts(30));
  assert.equal(speeds.walk, 30);
  assert.equal(speeds.swim, 30);
  assert.deepEqual(speeds.details.map(d => d.mode), ["walk", "swim"]);
});

test("a condition that does not move speed adds no detail", () => {
  const speeds = characterSpeeds(makeChar({ conditions: ["Poisoned"] }), opts(30));
  assert.equal(speeds.walk, 30);
  assert.equal(speeds.swim, 30);
  assert.deepEqual(speeds.details.map(d => d.mode), ["walk", "swim"]);
});

test("a restricted flying speed stays 0 with no effect detail", () => {
  const armor = {
    id: "item_test_plate", name: "Test Plate", source: "PHB", quantity: 1, weight: 20, cost: "50 gp",
    isEquipped: true, ac: 14, armorCategory: "heavy" as const,
  };
  const flyer = { name: "Test Flyer", speed: { walk: 30, fly: 30 }, traits: [] };
  const speeds = characterSpeeds(
    makeChar({ conditions: ["Exhaustion 2"], items: [armor] }),
    { race: flyer, activeBooks: ALL_BOOKS, items: [armor] },
  );
  assert.equal(speeds.fly, 0);
  assert.equal(speeds.flyRestricted, true);
  assert.ok(!speeds.details.some(d => d.mode === "fly" && d.source === "Exhaustion 2"));
});

test("the beast speed line shows 0 ft under Grappled and 20 ft at Exhaustion 2, naming the cause", () => {
  assert.equal(beastSpeedLine({ walk: 40 }, ["Grappled"]), "Walk 0ft (Grappled)");
  assert.equal(beastSpeedLine({ walk: 40 }, ["Exhaustion 2"]), "Walk 20ft (Exhaustion 2)");
});

test("the beast speed line lists swim and fly only when the beast has them", () => {
  assert.equal(beastSpeedLine({ walk: 40 }, []), "Walk 40ft");
  assert.equal(beastSpeedLine({ walk: 30, swim: 30, fly: 60 }, []), "Walk 30ft, Swim 30ft, Fly 60ft");
  assert.equal(beastSpeedLine({ walk: 30, swim: 30 }, ["Restrained"]), "Walk 0ft (Restrained), Swim 0ft (Restrained)");
});

test("Exhaustion 4 halves walk and swim like Exhaustion 2 does, 30 to 15", () => {
  const four = characterSpeeds(makeChar({ conditions: ["Exhaustion 4"] }), opts(30));
  assert.equal(four.walk, 15);
  assert.equal(four.swim, 15);
  assert.ok(four.details.some(d => d.mode === "swim" && d.speed === 15 && d.source === "Exhaustion 4"));
});

// A made-up climber with an unrestricted flying speed, passed to the speed reader as the race.
const climbFlyer = { name: "Test Climb Flyer", speed: { walk: 30, climb: 30, fly: 40 }, traits: [] };
const climbFlyOpts = { race: climbFlyer, activeBooks: ALL_BOOKS };

test("Grappled zeroes a climb speed and an unrestricted fly speed, each detail naming Grappled", () => {
  const speeds = characterSpeeds(makeChar({ conditions: ["Grappled"] }), climbFlyOpts);
  assert.equal(speeds.climb, 0);
  assert.equal(speeds.fly, 0);
  assert.ok(speeds.details.some(d => d.mode === "climb" && d.speed === 0 && d.source === "Grappled"));
  assert.ok(speeds.details.some(d => d.mode === "fly" && d.speed === 0 && d.source === "Grappled"));
});

test("Exhaustion 2 halves a climb speed and an unrestricted fly speed, 30 to 15 and 40 to 20", () => {
  const speeds = characterSpeeds(makeChar({ conditions: ["Exhaustion 2"] }), climbFlyOpts);
  assert.equal(speeds.climb, 15);
  assert.equal(speeds.fly, 20);
  assert.ok(speeds.details.some(d => d.mode === "climb" && d.speed === 15 && d.source === "Exhaustion 2"));
  assert.ok(speeds.details.some(d => d.mode === "fly" && d.speed === 20 && d.source === "Exhaustion 2"));
});

test("shownSpeedModes lists a swim speed at 0 under Grappled, since the Character has one", () => {
  const speeds = characterSpeeds(makeChar({ conditions: ["Grappled"] }), opts(30));
  assert.equal(speeds.swim, 0);
  assert.deepEqual(shownSpeedModes(speeds), ["swim"]);
});

test("shownSpeedModes lists nothing for a Character with no swim, climb or fly speed, with or without a condition", () => {
  const walker = { name: "Test Walker", speed: { walk: 30 }, traits: [] };
  const plain = characterSpeeds(makeChar(), { race: walker, activeBooks: ALL_BOOKS });
  assert.deepEqual(shownSpeedModes(plain), []);
  const grappled = characterSpeeds(makeChar({ conditions: ["Grappled"] }), { race: walker, activeBooks: ALL_BOOKS });
  assert.deepEqual(shownSpeedModes(grappled), []);
});

test("shownSpeedModes keeps a restricted fly speed at 0, as the sheet shows it", () => {
  const armor = {
    id: "item_test_plate", name: "Test Plate", source: "PHB", quantity: 1, weight: 20, cost: "50 gp",
    isEquipped: true, ac: 14, armorCategory: "heavy" as const,
  };
  const flyer = { name: "Test Flyer", speed: { walk: 30, fly: 30 }, traits: [] };
  const speeds = characterSpeeds(makeChar({ items: [armor] }), { race: flyer, activeBooks: ALL_BOOKS, items: [armor] });
  assert.equal(speeds.flyRestricted, true);
  assert.deepEqual(shownSpeedModes(speeds), ["fly"]);
});
