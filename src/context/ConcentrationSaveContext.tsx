import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { ConcentrationSaveModal, type ConcentrationSaveRequest } from "../components/ConcentrationSaveModal";
import { evaluateCharacter } from "../rules/characterEvaluation";
import { concentrationLabel, type ConcentrationRecord } from "../rules/concentration";
import {
  concentrationSaveRequest,
  keepConcentrationPatch,
  resolveConcentrationSave,
  rollConcentrationSave,
} from "../rules/concentrationSave";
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
  lostTotal: number | null;
}

interface ConcentrationSaveContextValue {
  /**
   * Applies one HP action and asks for a Concentration Save when the hit calls for one. Every HP control
   * applies damage through here, so the prompt and the 0 HP rule come from one place.
   */
  applyHitPoints: (character: Character, action: HitPointAction, maxHp: number, target?: HitPointTarget) => void;
}

const ConcentrationSaveContext = createContext<ConcentrationSaveContextValue | null>(null);

/**
 * Hosts the Concentration Save prompt above the app and runs the HP actions that can ask for one. The
 * prompt is a Modal over whatever is open (the HP box included), so the HP box stays open behind it.
 */
export function ConcentrationSaveProvider({ children }: { children: React.ReactNode }) {
  const { updateCharacter, activeBooks } = useCharacters();
  const { rollAndPublish } = useRollLog();
  const [pending, setPending] = useState<PendingSave | null>(null);

  const applyHitPoints = useCallback<ConcentrationSaveContextValue["applyHitPoints"]>(
    (character, action, maxHp, target) => {
      const patch = hitPointPatch(character, action, maxHp, target);
      if (Object.keys(patch).length === 0) return;
      void updateCharacter(character.id, patch);

      const request = concentrationSaveRequest(character, action, patch);
      if (!request || !character.concentration) return;
      const evaluated = evaluateCharacter(character, { compendium: currentCompendium(), activeBooks });
      setPending({
        characterId: character.id,
        characterName: character.name,
        held: character.concentration,
        dc: request.dc,
        bonus: evaluated.saves.con.bonus,
        lostTotal: null,
      });
    },
    [activeBooks, updateCharacter]
  );

  const roll = (mode: D20Mode) => {
    if (!pending) return;
    const made = rollConcentrationSave(pending.bonus, mode, rollAndPublish, pending.characterName);
    const outcome = resolveConcentrationSave(made, pending.dc);
    if (Object.keys(outcome.patch).length > 0) void updateCharacter(pending.characterId, outcome.patch);
    setPending(outcome.kept ? null : { ...pending, lostTotal: made.total });
  };

  const keep = () => {
    if (!pending) return;
    void updateCharacter(pending.characterId, keepConcentrationPatch(pending.held));
    setPending(null);
  };

  const close = () => setPending(null);

  const request: ConcentrationSaveRequest | null = pending
    ? { label: concentrationLabel(pending.held), dc: pending.dc, lostTotal: pending.lostTotal }
    : null;

  const value = useMemo(() => ({ applyHitPoints }), [applyHitPoints]);

  return (
    <ConcentrationSaveContext.Provider value={value}>
      {children}
      {/* Mounted only while a save is asked for: on the web a modal mounted over an open one stacks above it. */}
      {request ? <ConcentrationSaveModal request={request} onRoll={roll} onKeep={keep} onClose={close} /> : null}
    </ConcentrationSaveContext.Provider>
  );
}

export function useConcentrationSave(): ConcentrationSaveContextValue {
  const ctx = useContext(ConcentrationSaveContext);
  if (!ctx) throw new Error("useConcentrationSave outside ConcentrationSaveProvider");
  return ctx;
}
