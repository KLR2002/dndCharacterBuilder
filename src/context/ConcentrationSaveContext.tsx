import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { ConcentrationSaveModal, type ConcentrationSaveRequest } from "../components/ConcentrationSaveModal";
import { evaluateCharacter } from "../rules/characterEvaluation";
import { concentrationLabel, type ConcentrationRecord } from "../rules/concentration";
import { concentrationSaveMode, concentrationSaveRequest, resolveConcentrationSave, rollConcentrationSave } from "../rules/concentrationSave";
import type { D20Mode } from "../rules/dice";
import { hitPointPatch, type HitPointAction, type HitPointTarget } from "../rules/hitPointPool";
import { currentCompendium } from "../services/compendium";
import type { Character } from "../types/character";
import { useCharacters } from "./CharacterContext";
import { useRollLog } from "./RollLogContext";

interface PendingSave {
  characterId: string;
  characterName: string;
  held: ConcentrationRecord;
  dc: number;
  bonus: number;
  conditions: string[];
}

interface ConcentrationSaveContextValue {
  /**
   * Applies one HP action and asks for a Concentration Save when the hit calls for one. Every HP control
   * applies damage through here, so the prompt and the 0 HP rule come from one place. Returns true when
   * the hit asked for a save (the prompt is then showing).
   */
  applyHitPoints: (character: Character, action: HitPointAction, maxHp: number, target?: HitPointTarget) => boolean;
}

const ConcentrationSaveContext = createContext<ConcentrationSaveContextValue | null>(null);

/**
 * Hosts the Concentration Save prompt above the app and runs the HP actions that can ask for one. The
 * prompt is a Modal over whatever is open, so it is mounted only while a save is asked for.
 */
export function ConcentrationSaveProvider({ children }: { children: React.ReactNode }) {
  const { updateCharacter, activeBooks } = useCharacters();
  const { rollAndPublish, dismissResult } = useRollLog();
  const [pending, setPending] = useState<PendingSave | null>(null);

  const applyHitPoints = useCallback<ConcentrationSaveContextValue["applyHitPoints"]>(
    (character, action, maxHp, target) => {
      const patch = hitPointPatch(character, action, maxHp, target);
      if (Object.keys(patch).length === 0) return false;
      void updateCharacter(character.id, patch);

      const request = concentrationSaveRequest(character, action, patch);
      if (!request || !character.concentration) return false;
      const evaluated = evaluateCharacter(character, { compendium: currentCompendium(), activeBooks });
      setPending({
        characterId: character.id,
        characterName: character.name,
        held: character.concentration,
        dc: request.dc,
        bonus: evaluated.saves.con.bonus,
        conditions: character.conditions ?? [],
      });
      return true;
    },
    [activeBooks, updateCharacter]
  );

  // A plain press of Roll (no mode) rolls with the Condition Mode and names its causes; the sheet's mode has none.
  const roll = (mode?: D20Mode) => {
    if (!pending) return;
    // The prompt closes before the Roll, so the dice card is not covered by a modal.
    setPending(null);
    const { characterId, characterName, held, dc, bonus, conditions } = pending;
    const choice = concentrationSaveMode(conditions, mode);
    const made = rollConcentrationSave(
      {
        constitutionBonus: bonus,
        mode: choice.mode,
        causes: choice.causes,
        dc,
        held,
        characterName,
        onKeep: (patch) => {
          void updateCharacter(characterId, patch);
          dismissResult();
        },
      },
      rollAndPublish,
    );
    const outcome = resolveConcentrationSave(made, dc);
    if (Object.keys(outcome.patch).length > 0) void updateCharacter(characterId, outcome.patch);
  };

  const close = () => setPending(null);

  const request: ConcentrationSaveRequest | null = pending
    ? { label: concentrationLabel(pending.held), dc: pending.dc, mode: concentrationSaveMode(pending.conditions).mode }
    : null;

  const value = useMemo(() => ({ applyHitPoints }), [applyHitPoints]);

  return (
    <ConcentrationSaveContext.Provider value={value}>
      {children}
      {/* Mounted only while a save is asked for: on the web a modal mounted over an open one stacks above it. */}
      {request ? <ConcentrationSaveModal request={request} onRoll={roll} onClose={close} /> : null}
    </ConcentrationSaveContext.Provider>
  );
}

export function useConcentrationSave(): ConcentrationSaveContextValue {
  const ctx = useContext(ConcentrationSaveContext);
  if (!ctx) throw new Error("useConcentrationSave outside ConcentrationSaveProvider");
  return ctx;
}
