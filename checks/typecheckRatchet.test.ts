import test from "node:test";
import assert from "node:assert/strict";
import { compareToBaseline, normalizeMessage, parseTscOutput, toBaseline } from "../scripts/typecheck-ratchet.mjs";

// The type-check ratchet (scripts/typecheck-ratchet.mjs) runs tsc on tsconfig.checks.json and compares the
// errors with checks/fixtures/typecheckBaseline.json. These tests pin the comparison on invented errors.
// Line numbers are not part of an error's identity, so an edit above an old error keeps it baselined.

const SAMPLE_OUTPUT = [
  "checks/invented.test.ts(3,7): error TS2322: Type 'string' is not assignable to type 'number'.",
  "checks/invented.test.ts(9,1): error TS18048: 'widget' is possibly 'undefined'.",
  "checks/invented.test.ts(20,1): error TS18048: 'widget' is possibly 'undefined'.",
  "checks/other.test.ts(4,12): error TS2345: Argument of type 'Gadget' is not assignable to parameter of type 'Gizmo'.",
  "  Property 'gizmoId' is missing in type 'Gadget'.",
  "",
].join("\n");

test("parses file, line, code and message, keeping indented detail lines", () => {
  const entries = parseTscOutput(SAMPLE_OUTPUT);
  assert.equal(entries.length, 4);
  assert.deepEqual(
    { file: entries[0].file, line: entries[0].line, code: entries[0].code, message: entries[0].message },
    {
      file: "checks/invented.test.ts",
      line: 3,
      code: "TS2322",
      message: "Type 'string' is not assignable to type 'number'.",
    },
  );
  assert.match(entries[3].detail, /gizmoId/);
});

test("errors recorded in the baseline pass even when their line numbers moved", () => {
  const baseline = toBaseline(parseTscOutput(SAMPLE_OUTPUT));
  const moved = SAMPLE_OUTPUT.replace("checks/invented.test.ts(9,1)", "checks/invented.test.ts(41,1)");
  const result = compareToBaseline(parseTscOutput(moved), baseline);
  assert.deepEqual(result.newErrors, []);
  assert.equal(result.resolved, 0);
});

test("an error that is not in the baseline is reported with its file and line", () => {
  const baseline = toBaseline(parseTscOutput(SAMPLE_OUTPUT));
  const withNew = `${SAMPLE_OUTPUT}checks/fresh.test.ts(12,5): error TS2741: Property 'name' is missing.\n`;
  const result = compareToBaseline(parseTscOutput(withNew), baseline);
  assert.equal(result.newErrors.length, 1);
  assert.equal(result.newErrors[0].file, "checks/fresh.test.ts");
  assert.equal(result.newErrors[0].line, 12);
  assert.equal(result.newErrors[0].code, "TS2741");
});

test("an extra occurrence of a baselined message counts as new", () => {
  const baseline = toBaseline(parseTscOutput(SAMPLE_OUTPUT));
  const extra = `${SAMPLE_OUTPUT}checks/invented.test.ts(77,1): error TS18048: 'widget' is possibly 'undefined'.\n`;
  const result = compareToBaseline(parseTscOutput(extra), baseline);
  assert.equal(result.newErrors.length, 1);
  assert.equal(result.newErrors[0].line, 77);
});

test("fixed errors are counted as resolved and never fail the check", () => {
  const baseline = toBaseline(parseTscOutput(SAMPLE_OUTPUT));
  const fewer = SAMPLE_OUTPUT.replace(/checks\/invented\.test\.ts\(20,1\).*\n/, "");
  const result = compareToBaseline(parseTscOutput(fewer), baseline);
  assert.deepEqual(result.newErrors, []);
  assert.equal(result.resolved, 1);
});

test("a baseline is written in a stable order, one entry per file, code and message", () => {
  const baseline = toBaseline(parseTscOutput(SAMPLE_OUTPUT));
  assert.equal(baseline.errors.length, 3);
  assert.deepEqual(
    baseline.errors.map((e) => e.file),
    ["checks/invented.test.ts", "checks/invented.test.ts", "checks/other.test.ts"],
  );
  const widget = baseline.errors.find((e) => e.message.includes("widget"));
  assert.ok(widget);
  assert.equal(widget.count, 2);
  assert.equal(Object.hasOwn(widget, "line"), false);
});

// tsc prints the members of a union in an order that depends on internal type ids, so the same error can
// come out with its union members in a different order from one run to the next. Messages are normalized
// (union runs of quoted literals or identifiers sorted) before they are compared or recorded.

const UNION_OUTPUT = (members: string) =>
  `checks/invented.test.ts(5,9): error TS2322: Type '"Alpha"' is not assignable to type '${members}'.\n`;

test("two messages that differ only in union member order compare equal", () => {
  const recorded = toBaseline(parseTscOutput(UNION_OUTPUT('"beta" | "alpha" | "gamma"')));
  const reordered = parseTscOutput(UNION_OUTPUT('"gamma" | "beta" | "alpha"'));
  const result = compareToBaseline(reordered, recorded);
  assert.deepEqual(result.newErrors, []);
  assert.equal(result.resolved, 0);
});

test("a baseline read from file is normalized on load, so an unsorted recorded union still matches", () => {
  const unsorted = {
    version: 1,
    note: "",
    errors: [
      {
        file: "checks/invented.test.ts",
        code: "TS2322",
        message: "Type '\"Alpha\"' is not assignable to type '\"beta\" | \"alpha\" | \"gamma\"'.",
        count: 1,
      },
    ],
  };
  const result = compareToBaseline(parseTscOutput(UNION_OUTPUT('"alpha" | "beta" | "gamma"')), unsorted);
  assert.deepEqual(result.newErrors, []);
});

test("messages whose union has a different set of members do not compare equal", () => {
  const recorded = toBaseline(parseTscOutput(UNION_OUTPUT('"beta" | "alpha"')));
  const result = compareToBaseline(parseTscOutput(UNION_OUTPUT('"beta" | "alpha" | "gamma"')), recorded);
  assert.equal(result.newErrors.length, 1);
  assert.equal(result.newErrors[0].line, 5);
  assert.equal(result.resolved, 1);
});

// tsc shortens a long object type in a message to "{ id: string; ...; ... 69 more ...; notes: string; }", where the
// number counts the members it left out. Adding one field to the type changes that number, not the error, so the
// count is normalized to a placeholder before messages are compared or recorded.

const MORE_OUTPUT = (count: number, trailing = "notes: string") =>
  `checks/invented.test.ts(5,9): error TS2345: Argument of type '{ id: string; ...; ... ${count} more ...; ${trailing}; }' is not assignable to parameter of type 'Widget'.\n`;

test("two messages that differ only in the '... N more ...' count compare equal", () => {
  const recorded = toBaseline(parseTscOutput(MORE_OUTPUT(69)));
  const grown = parseTscOutput(MORE_OUTPUT(70));
  const result = compareToBaseline(grown, recorded);
  assert.deepEqual(result.newErrors, []);
  assert.equal(result.resolved, 0);
});

test("a message with different text around the '... N more ...' placeholder is still a new error", () => {
  const recorded = toBaseline(parseTscOutput(MORE_OUTPUT(69)));
  const changed = parseTscOutput(MORE_OUTPUT(70, "labels: string"));
  const result = compareToBaseline(changed, recorded);
  assert.equal(result.newErrors.length, 1);
  assert.equal(result.newErrors[0].line, 5);
  assert.equal(result.resolved, 1);
});

test("two missing-property messages that differ only in the 'and N more.' count compare equal", () => {
  const missing = (count: number) =>
    `checks/invented.test.ts(8,3): error TS2740: Type '{ name: string; }' is missing the following properties from type 'Gizmo': size, weight, colour, and ${count} more.\n`;
  const result = compareToBaseline(parseTscOutput(missing(9)), toBaseline(parseTscOutput(missing(8))));
  assert.deepEqual(result.newErrors, []);
  assert.equal(result.resolved, 0);
});

test("the normalizer leaves a message without unions unchanged", () => {
  const plain = "Type 'string' is not assignable to type 'number'.";
  assert.equal(normalizeMessage(plain), plain);
});

test("the normalizer leaves unions whose members are not literals or identifiers unchanged", () => {
  const objectUnion = "Type '{ id: number; } | Gadget<Shape>' is not assignable to type 'Widget.Part | Gizmo'.";
  assert.equal(normalizeMessage(objectUnion), objectUnion);
});
