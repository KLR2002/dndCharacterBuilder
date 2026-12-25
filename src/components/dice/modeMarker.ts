import type { D20Mode } from "../../rules/dice.ts";

/** The arrow a d20 roll shows for its Condition Mode, on a roll badge or a roll button. None for a plain roll. */
export function modeMarker(mode: D20Mode): "arrow-up" | "arrow-down" | undefined {
  if (mode === "advantage") return "arrow-up";
  if (mode === "disadvantage") return "arrow-down";
  return undefined;
}
