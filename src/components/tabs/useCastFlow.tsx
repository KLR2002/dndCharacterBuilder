import React, { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useCharacters } from "../../context/CharacterContext";
import { useRollLog } from "../../context/RollLogContext";
import type { D20Mode } from "../../rules/dice";
import type { CastSlot } from "../../rules/spellCast";
import {
  castRowAlternatives,
  castRowCharacter,
  castRowLine,
  castRowReplaceQuestion,
  castRowRolls,
  type CastableSpell,
} from "../../rules/spellPage";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { CastSheet } from "../spells/CastSheet";

/** Two direct casts closer together than this are one double tap. */
const DOUBLE_TAP_MS = 300;

/** A cast the player has asked for: the spell, the cost it spends (null for a free cast) and the held d20 mode. */
interface CastRequest {
  row: CastableSpell;
  option: CastSlot | null;
  mode: D20Mode | undefined;
  showSave: boolean;
  /** The alternative Rolls the player chose on the cast sheet; the spell's first when unset. */
  alternative?: number;
}

export interface CastFlow {
  /** A tap casts; a held Cast passes the chosen d20 mode. One slot level to choose opens the cast sheet. */
  castRow: (row: CastableSpell, mode?: D20Mode) => void;
  /** The cast sheet and the replace-concentration dialog. Render them once in the tab. */
  dialogs: React.ReactNode;
}

/**
 * The one cast flow the Spells and Actions tabs share: the sheet, the replace-concentration question, the slot
 * spend, concentration and the cast's Rolls. Screens call `castRow` and render `dialogs`.
 */
export function useCastFlow(): CastFlow {
  const { currentCharacter, updateCharacter } = useCharacters();
  const { rollAndPublish } = useRollLog();
  const [castSheetRow, setCastSheetRow] = useState<CastableSpell | null>(null);
  const [pendingCast, setPendingCast] = useState<(CastRequest & { question: string }) | null>(null);
  // A second tap of a double tap arrives before the character it would spend from has re-rendered.
  const lastCastAt = useRef(-Infinity);

  const performCast = (cast: CastRequest) => {
    if (!currentCharacter) return;
    const next = castRowCharacter(currentCharacter, cast.option, cast.row);
    if (next !== currentCharacter) updateCharacter(currentCharacter.id, next);
    castRowRolls(
      cast.row,
      cast.option?.level ?? cast.row.castLevel,
      {
        characterName: currentCharacter.name,
        save: cast.showSave ? (cast.row.cast?.save ?? null) : null,
        mode: cast.mode,
        conditions: currentCharacter.conditions ?? [],
        alternative: cast.alternative,
      },
      rollAndPublish,
    );
  };

  const requestCast = (cast: CastRequest) => {
    if (!currentCharacter) return;
    const question = castRowReplaceQuestion(currentCharacter, cast.row);
    if (question !== null) {
      setPendingCast({ ...cast, question });
      return;
    }
    performCast(cast);
  };

  const confirmReplaceConcentration = () => {
    if (pendingCast) performCast(pendingCast);
    setPendingCast(null);
  };

  const castRow = (row: CastableSpell, mode?: D20Mode) => {
    if (!currentCharacter || !row.cast || row.cast.state === "blocked") return;
    const slotChoice = row.cast.state === "spend" && row.cast.options.length > 1;
    if (slotChoice || castRowAlternatives(row, row.castLevel).length > 0) {
      setCastSheetRow(row);
      return;
    }
    const now = Date.now();
    if (now - lastCastAt.current < DOUBLE_TAP_MS) return;
    lastCastAt.current = now;
    requestCast({ row, option: row.cast.state === "spend" ? row.cast.options[0] : null, mode, showSave: true });
  };

  const castFromSheet = (option: CastSlot | null, mode?: D20Mode, alternative?: number) => {
    if (!castSheetRow) return;
    requestCast({ row: castSheetRow, option, mode, showSave: false, alternative });
    setCastSheetRow(null);
  };

  const dialogs = (
    <>
      {castSheetRow?.cast && castSheetRow.cast.state !== "blocked" && (
        <CastSheet
          key={`${castSheetRow.name}__${castSheetRow.source}__${castSheetRow.ownerKey}`}
          spellName={castSheetRow.name}
          options={castSheetRow.cast.state === "spend" ? castSheetRow.cast.options : []}
          castLevel={castSheetRow.castLevel}
          alternativesAt={(level) => castRowAlternatives(castSheetRow, level)}
          save={castSheetRow.cast.save}
          rollsFor={(level) => castRowLine(castSheetRow, level)}
          holdable={castSheetRow.castAttack}
          onCast={castFromSheet}
          onClose={() => setCastSheetRow(null)}
        />
      )}

      <Modal
        visible={pendingCast !== null}
        onClose={() => setPendingCast(null)}
        title={pendingCast?.question ?? ""}
        footer={
          <View style={styles.modalFooter}>
            <Button title="Cancel" variant="secondary" size="lg" onPress={() => setPendingCast(null)} />
            <Button title="Cast" variant="primary" size="lg" onPress={confirmReplaceConcentration} />
          </View>
        }
      />
    </>
  );

  return { castRow, dialogs };
}

const styles = StyleSheet.create({
  modalFooter: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 8,
    width: "100%",
  },
});
