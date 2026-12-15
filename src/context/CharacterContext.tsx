import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { DEFAULT_ACTIVE_BOOK_CODES, SRD_SOURCE } from "../constants/books";
import {
  DEFAULT_SETTINGS,
  loadAll,
  readImportBackup,
  restoreImportBackup,
  saveCharacters,
  saveFolders,
  saveImportBackup,
  updateSettings,
} from "../services/storage";
import { runImport, type RunImportResult } from "../services/characterImport";
import type { Character, CreationProgress, Folder } from "../types/character";
import { applyCharacterUpdate } from "./characterUpdates";
import type { DiceAnimation } from "../rules/diceAnimation";
import type { ImportMode } from "../rules/characterExport";
import { migrateCharacter } from "../rules/migrateCharacter";
import { upgradeLoadedCharacter } from "../rules/loadedCharacterUpgrade";
import {
  collapseFolderIn,
  folderMoveProblem,
  folderParentId,
  isSiblingNameTaken,
  moveCharactersOutOf,
  moveFolderIn,
  newFolderRecord,
  planFolderDelete,
  renameFolderIn,
} from "../rules/folderTree";
import { reconcileForActiveBooks } from "../rules/characterReconciler";
import { checkActiveBooksIntegrity } from "../rules/builderTransitions";
import { currentCompendium, integrate as integrateCompendium, revertToSrd as revertCompendiumToSrd } from "../services/compendium";
import {
  clearCompendiumData,
  loadCompendiumData,
  REQUIRED_CATALOG_FORMAT,
} from "../services/compendiumStorage";
import { runE2eSeedHook } from "../services/e2eSeedHook";
import { shouldShowCatalogUpdateNotice } from "../services/catalogUpdateNotice";
import { runSavedIntegration } from "../services/scraper/runner";
import { downloadBeasts as downloadBeastsService } from "../services/scraper/beastDownload";
import { BrowserToolsClient } from "../services/scraper/browserClient";
import { unsetAbilityScores } from "../constants/rules";

interface CharacterContextValue {
  characters: Character[];
  folders: Folder[];
  activeBooks: string[];
  hasCompletedFirstRun: boolean;
  isFirstRun: boolean;
  isLoading: boolean;
  initError: string | null;
  retryInitialization: () => Promise<void>;
  currentCharacter: Character | null;
  selectCharacter: (id: string | null) => void;
  completeFirstRun: (books?: string[]) => Promise<void>;
  createCharacter: (initialData: {
    name: string;
    gender?: string;
    alignment?: string;
    faction?: { name: string; rank: string; renown: string; notes: string };
    folderId?: string | null;
    /** Set on creation to open the character as a draft in the Creation Flow instead of the sheet. */
    creationProgress?: CreationProgress;
  }) => Promise<Character>;
  updateCharacter: {
    (id: string, updater: (c: Character) => Character): Promise<void>;
    /** @deprecated Use an updater when reading existing state. */
    (id: string, updates: Partial<Character>): Promise<void>;
  };
  deleteCharacter: (id: string) => Promise<void>;
  createFolder: (name: string, parentId?: string | null) => Promise<Folder>;
  renameFolder: (id: string, name: string) => Promise<void>;
  setFolderCollapsed: (id: string, collapsed: boolean) => Promise<void>;
  moveFolder: (id: string, parentId: string | null) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
  moveCharacterToFolder: (charId: string, folderId: string | null) => Promise<void>;
  setActiveBooks: (books: string[]) => Promise<void>;
  fullHealOnLevelUp: boolean;
  setFullHealOnLevelUp: (on: boolean) => Promise<void>;
  /** The saved dice animation; undefined when never chosen, so the system reduced-motion preference decides. */
  diceAnimation: DiceAnimation | undefined;
  setDiceAnimation: (mode: DiceAnimation) => Promise<void>;
  /** Skip Beasts: the next sync leaves the bestiary out. Read when a sync starts; changes no saved catalog. */
  skipBeasts: boolean;
  setSkipBeasts: (on: boolean) => Promise<void>;
  /** Adds the beasts to the saved Integrated Catalog and turns Skip Beasts off. Throws, and changes nothing, on failure. */
  downloadBeasts: (onProgress?: (category: string, step: number, total: number) => void) => Promise<void>;
  setFirstRunCompleted: (books: string[]) => Promise<void>;
  getCharacter: (id: string) => Character | undefined;

  // Compendium Integration
  isIntegrated: boolean;
  /** Bumped whenever the Compendium changes; screens that read the Compendium depend on it to re-render. */
  catalogRevision: number;
  /** The Compendium holds an Integrated Catalog with no beasts. Recomputed with catalogRevision. */
  lacksBeasts: boolean;
  integratedAt: string | null;
  /** The loaded Integrated Catalog is below the format the application requires. Always false for the SRD Baseline. */
  catalogStale: boolean;
  catalogUpdateNoticeDue: boolean;
  dismissCatalogUpdateNotice: () => Promise<void>;
  triggerIntegration: (onProgress?: (category: string, step: number, total: number) => void) => Promise<void>;
  revertToSrd: () => Promise<void>;

  /** Imports a Character Export file. A refused file changes nothing; otherwise the library is replaced or added to. */
  importCharacters: (text: string, mode: ImportMode) => Promise<RunImportResult>;
  /** Restores the library saved before the last import. Returns false when there is no backup to restore. */
  undoImport: () => Promise<boolean>;
  /** When the backup taken before the last import was saved, or null when there is none. */
  importBackupDate: number | null;
}

const CharacterContext = createContext<CharacterContextValue | null>(null);

// Persist only committed state, never inside a replayable React updater. Each
// mutation promise resolves/rejects with its batch's actual queued storage write.
function usePersistedCollection<T>(save: (items: T[]) => Promise<void>) {
  const [snapshot, setSnapshot] = useState<{ items: T[]; operations: symbol[] }>({ items: [], operations: [] });
  const pending = useRef(new Map<symbol, { resolve: () => void; reject: (error: unknown) => void; failure?: { error: unknown } }>());
  useEffect(() => {
    // Only IDs carried by this render's state can be acknowledged by its save.
    const included = new Set(snapshot.operations);
    const waiting = snapshot.operations.flatMap(id => {
      const waiter = pending.current.get(id);
      pending.current.delete(id); // Claim once, including when effects replay.
      return waiter ? [waiter] : [];
    });
    if (!waiting.length) return;
    const prune = () => setSnapshot(previous => ({
      ...previous,
      operations: previous.operations.filter(id => !included.has(id)),
    }));
    // An updater that threw changed nothing: its own promise rejects, and it does not force a save.
    const refused = waiting.filter(waiter => waiter.failure);
    const accepted = waiting.filter(waiter => !waiter.failure);
    if (!accepted.length) {
      prune();
      refused.forEach(waiter => waiter.reject(waiter.failure!.error));
      return;
    }
    refused.forEach(waiter => waiter.reject(waiter.failure!.error));
    save(snapshot.items).then(
      () => { prune(); accepted.forEach(waiter => waiter.resolve()); },
      error => { prune(); accepted.forEach(waiter => waiter.reject(error)); },
    );
  }, [snapshot, save]);
  const setItems = useCallback((items: T[]) => {
    setSnapshot(previous => ({ ...previous, items }));
  }, []);
  // The updater runs against the latest queued items (React applies queued updates in order), so a
  // throw here is a refusal of this one change: it rejects that promise and leaves the items alone.
  const change = (updater: (previous: T[]) => T[]): Promise<void> => new Promise((resolve, reject) => {
    const id = Symbol();
    const waiter: { resolve: () => void; reject: (error: unknown) => void; failure?: { error: unknown } } = { resolve, reject };
    pending.current.set(id, waiter);
    setSnapshot(previous => {
      try {
        return { items: updater(previous.items), operations: [...previous.operations, id] };
      } catch (error) {
        waiter.failure = { error };
        return { items: previous.items, operations: [...previous.operations, id] };
      }
    });
  });
  return [snapshot.items, setItems, change] as const;
}

export function CharacterProvider({ children }: { children: React.ReactNode }) {
  const [characters, setCharacters, changeCharacters] = usePersistedCollection<Character>(saveCharacters);
  const [folders, setFolders, changeFolders] = usePersistedCollection<Folder>(saveFolders);
  const ready = useRef(false);
  const initialization = useRef<Promise<void> | null>(null);
  const requireReady = () => {
    if (!ready.current) throw new Error("Load characters successfully before editing. Retry initialization or restore your backup.");
  };
  const [activeBooks, setActiveBooksState] = useState<string[]>(DEFAULT_ACTIVE_BOOK_CODES);
  const [fullHealOnLevelUp, setFullHealOnLevelUpState] = useState<boolean>(DEFAULT_SETTINGS.fullHealOnLevelUp);
  // Undefined until the user chooses a mode: then the saved value decides, not the system preference.
  const [diceAnimation, setDiceAnimationState] = useState<DiceAnimation | undefined>(undefined);
  const [skipBeasts, setSkipBeastsState] = useState<boolean>(false);
  const [hasCompletedFirstRun, setHasCompletedFirstRun] = useState<boolean>(true); // default true to avoid flash
  const [isIntegrated, setIsIntegrated] = useState<boolean>(false);
  const [catalogRevision, setCatalogRevision] = useState<number>(0);
  const [integratedAt, setIntegratedAt] = useState<string | null>(null);
  const [catalogStale, setCatalogStale] = useState<boolean>(false);
  const [catalogFormatInformed, setCatalogFormatInformed] = useState<number | undefined>(undefined);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [importBackupDate, setImportBackupDate] = useState<number | null>(null);

  // Retry failed initialization only; share pending attempts and never reload edits.
  // Validate the entire load before scheduling any loaded state changes.
  const loadNow = useCallback((): Promise<void> => {
    if (ready.current) return Promise.resolve();
    if (initialization.current) return initialization.current;
    setIsLoading(true);
    setInitError(null);
    initialization.current = (async () => {
      try {
        await runE2eSeedHook();
        const result = await loadAll();
        if (!result.ok) throw new Error(result.error);
        const { characters: loadedChars, folders: loadedFolds, settings: loadedSettings } = result.data;
        let compData = null;
        try {
          compData = await loadCompendiumData();
        } catch (storageErr) {
          console.warn("Compendium storage load failed, defaulting to SRD baseline:", storageErr);
        }
        if (compData && compData.hasIntegratedCatalog) {
          integrateCompendium(compData);
          setIsIntegrated(true);
          setIntegratedAt(compData.integratedAt || null);
        } else {
          revertCompendiumToSrd();
          setIsIntegrated(false);
          setIntegratedAt(null);
        }
        setCatalogRevision(revision => revision + 1);
        setCatalogStale(currentCompendium().stale);
        const importBackup = await readImportBackup().catch((backupErr) => {
          console.warn("Import backup could not be read:", backupErr);
          return null;
        });
        const loadedActiveBooks = loadedSettings.activeResourceBooks || DEFAULT_ACTIVE_BOOK_CODES;
        const migratedCharacters = loadedChars.map((c) => upgradeLoadedCharacter(c, currentCompendium(), loadedActiveBooks));
        setActiveBooksState(loadedActiveBooks);
        setImportBackupDate(importBackup?.importedAt ?? null);
        setFullHealOnLevelUpState(loadedSettings.fullHealOnLevelUp);
        setDiceAnimationState(loadedSettings.diceAnimation);
        setSkipBeastsState(loadedSettings.skipBeasts === true);
        setHasCompletedFirstRun(Boolean(loadedSettings.hasCompletedFirstRun));
        setCatalogFormatInformed(loadedSettings.catalogFormatInformed);
        setCharacters(migratedCharacters);
        setFolders(loadedFolds);
        ready.current = true;
      } catch (err) {
        console.error("Initialization error:", err);
        setInitError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsLoading(false);
      }
    })().finally(() => { initialization.current = null; });
    return initialization.current;
  }, [setCharacters, setFolders]);

  useEffect(() => {
    async function init() { await loadNow(); }
    void init();
  }, [loadNow]);

  const retryInitialization = loadNow;

  const createCharacter = async (initialData: {
    name: string;
    gender?: string;
    alignment?: string;
    faction?: { name: string; rank: string; renown: string; notes: string };
    folderId?: string | null;
    creationProgress?: CreationProgress;
  }): Promise<Character> => {
    // A load still in flight settles first; a failed load leaves ready false, so requireReady throws as before.
    if (initialization.current) await initialization.current;
    requireReady();
    const newChar: Character = migrateCharacter({
      id: `char_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: initialData.name.trim(),
      folderId: initialData.folderId || null,
      gender: initialData.gender || "",
      alignment: initialData.alignment || "",
      faction: initialData.faction || { name: "", rank: "", renown: "", notes: "" },
      avatarUri: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),

      // Builder defaults
      abilityMethod: "pointBuy",
      baseAbilityScores: unsetAbilityScores(),
      customLineage: false,
      lineageReplacement: null,
      race: null,
      racialAbilityBonuses: {},
      background: null,
      startingOption: "equipment",
      classes: [],
      chosenSkills: [],
      chosenExpertise: [],
      asiSelections: [],

      // Stats defaults
      currentHp: 10,
      maxHpOverride: null,
      tempHp: 0,
      conditions: [],
      usedHitDice: {},
      deathSaves: { successes: 0, failures: 0 },

      // Spells defaults
      knownSpells: [],
      preparedSpells: [],
      usedSpellSlots: {},
      usedPactSlots: 0,
      sorceryPointsUsed: 0,
      chosenMetamagic: [],

      // Inventory defaults
      items: [],
      pouch: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
      useWeightLimit: false,

      // Feature resources
      resourceCounters: {},

      // Journal defaults
      description: "",
      backstory: "",
      personalityTraits: "",
      ideals: "",
      bonds: "",
      flaws: "",
      notes: "",
      ...(initialData.creationProgress ? { creationProgress: initialData.creationProgress } : {}),
    }, undefined, [], activeBooks);

    await changeCharacters(previous => [...previous, newChar]);
    return newChar;
  };

  const updateCharacter = async (id: string, updates: Partial<Character> | ((c: Character) => Character)) => {
    requireReady();
    const updatedAt = Date.now();
    const updater = typeof updates === "function" ? updates : (c: Character) => ({ ...c, ...updates });
    await changeCharacters(previous => applyCharacterUpdate(previous, id, c => ({ ...updater(c), updatedAt })));
  };

  const deleteCharacter = async (id: string) => {
    requireReady();
    await changeCharacters(previous => previous.filter(c => c.id !== id));
  };

  const createFolder = async (name: string, parentId: string | null = null): Promise<Folder> => {
    requireReady();
    const trimmed = name.trim();
    const now = Date.now();
    const newFolder = newFolderRecord(`folder_${now}_${Math.random().toString(36).slice(2, 7)}`, trimmed, parentId, now);
    await changeFolders(previous => {
      if (!trimmed) throw new Error("Folder name is required.");
      if (parentId !== null && !previous.some(f => f.id === parentId)) throw new Error("Folder not found.");
      if (isSiblingNameTaken(previous, parentId, trimmed)) throw new Error("A folder with this name is already here.");
      return [...previous, newFolder];
    });
    return newFolder;
  };

  const renameFolder = async (id: string, name: string): Promise<void> => {
    requireReady();
    const trimmed = name.trim();
    await changeFolders(previous => {
      if (!trimmed) throw new Error("Folder name is required.");
      const folder = previous.find(f => f.id === id);
      if (!folder) throw new Error("Folder not found.");
      const parentId = folderParentId(previous, id);
      if (isSiblingNameTaken(previous, parentId, trimmed, id)) throw new Error("A folder with this name is already here.");
      return renameFolderIn(previous, id, trimmed, Date.now());
    });
  };

  const setFolderCollapsed = async (id: string, collapsed: boolean): Promise<void> => {
    requireReady();
    await changeFolders(previous => {
      if (!previous.some(f => f.id === id)) throw new Error("Folder not found.");
      return collapseFolderIn(previous, id, collapsed);
    });
  };

  const moveFolder = async (id: string, parentId: string | null): Promise<void> => {
    requireReady();
    await changeFolders(previous => {
      const problem = folderMoveProblem(previous, id, parentId);
      if (problem === "clash") throw new Error("A folder with this name is already here.");
      if (problem !== null) throw new Error("Folder can't go there.");
      return moveFolderIn(previous, id, parentId, Date.now());
    });
  };

  // Folders and characters are saved separately. The folder change goes first and its updater runs against
  // the latest folders, reporting the parent the contents move to; the character change follows once that
  // save has landed. A failed folder save therefore leaves every character where it was.
  const deleteFolder = async (id: string) => {
    requireReady();
    const now = Date.now();
    const removed: { parentId: string | null }[] = [];
    await changeFolders(previous => {
      const plan = planFolderDelete(previous, id, now);
      if (!plan) return previous;
      removed.push({ parentId: plan.parentId });
      return plan.folders;
    });
    const [target] = removed;
    if (!target) return;
    await changeCharacters(previous => moveCharactersOutOf(previous, id, target.parentId, now));
  };

  const moveCharacterToFolder = async (charId: string, folderId: string | null) => {
    await updateCharacter(charId, c => ({ ...c, folderId }));
  };

  const setActiveBooks = async (books: string[]) => {
    setActiveBooksState(books);
    await updateSettings({ activeResourceBooks: books });
    const activeSet = new Set(books.map((b) => b.toUpperCase()));
    await changeCharacters((previous) =>
      previous.map((c) => {
        const warnings = checkActiveBooksIntegrity(c, books, currentCompendium());
        const existing = (c.needsReview || []).filter((w) => {
          const match = w.match(/from disabled sourcebook "([^"]+)"/);
          if (match && match[1]) {
            return !activeSet.has(match[1].toUpperCase());
          }
          return true;
        });
        const combined = new Set([...existing, ...warnings]);
        const nextReview = combined.size > 0 ? Array.from(combined) : undefined;
        const currentReview = c.needsReview;
        if (
          (!currentReview && !nextReview) ||
          (currentReview &&
            nextReview &&
            currentReview.length === nextReview.length &&
            currentReview.every((v, i) => v === nextReview[i]))
        ) {
          return c;
        }
        return { ...c, needsReview: nextReview };
      })
    );
  };

  const setFullHealOnLevelUp = async (on: boolean) => {
    setFullHealOnLevelUpState(on);
    await updateSettings({ fullHealOnLevelUp: on });
  };

  const setDiceAnimation = async (mode: DiceAnimation) => {
    setDiceAnimationState(mode);
    await updateSettings({ diceAnimation: mode });
  };

  const setSkipBeasts = async (on: boolean) => {
    setSkipBeastsState(on);
    await updateSettings({ skipBeasts: on });
  };

  const downloadBeasts = async (
    onProgress?: (category: string, step: number, total: number) => void
  ) => {
    try {
      await downloadBeastsService(new BrowserToolsClient(), onProgress);
      setSkipBeastsState(false);
    } finally {
      // A failure after the catalog was saved still leaves new beasts in the Compendium.
      setCatalogRevision(revision => revision + 1);
    }
  };

  const setFirstRunCompleted = async (books: string[]) => {
    setHasCompletedFirstRun(true);
    setActiveBooksState(books);
    await updateSettings({ hasCompletedFirstRun: true, activeResourceBooks: books });
  };

  const completeFirstRun = async (books?: string[]) => {
    await setFirstRunCompleted(books || activeBooks);
  };

  const dismissCatalogUpdateNotice = async () => {
    setCatalogFormatInformed(REQUIRED_CATALOG_FORMAT);
    await updateSettings({ catalogFormatInformed: REQUIRED_CATALOG_FORMAT });
  };

  const triggerIntegration = async (
    onProgress?: (category: string, step: number, total: number) => void
  ) => {
    const compendium = await runSavedIntegration(onProgress);
    integrateCompendium(compendium);
    setIsIntegrated(true);
    setIntegratedAt(compendium.integratedAt || new Date().toISOString());
    setCatalogRevision(revision => revision + 1);
    setCatalogStale(currentCompendium().stale);
    await setActiveBooks(DEFAULT_ACTIVE_BOOK_CODES);
  };

  const revertToSrd = async () => {
    await clearCompendiumData();
    revertCompendiumToSrd();
    setIsIntegrated(false);
    setIntegratedAt(null);
    setCatalogRevision(revision => revision + 1);
    setCatalogStale(false);
    await setActiveBooks([SRD_SOURCE]);
  };

  // The plan reads the characters and folders as last rendered. An edit still queued when the import starts
  // is not in that read, so the import's save would overwrite it.
  const importCharacters = async (text: string, mode: ImportMode): Promise<RunImportResult> => {
    if (initialization.current) await initialization.current;
    requireReady();
    const now = Date.now();
    const result = await runImport({
      text,
      mode,
      current: { characters, folders },
      activeBooks,
      compendium: currentCompendium(),
      now,
      deps: { saveBackup: saveImportBackup },
    });
    if (!result.ok) return result;
    setImportBackupDate(now);
    await changeFolders(() => result.folders);
    await changeCharacters(() => result.characters);
    return result;
  };

  const undoImport = async (): Promise<boolean> => {
    if (initialization.current) await initialization.current;
    requireReady();
    const backup = await readImportBackup();
    if (!backup) {
      setImportBackupDate(null);
      return false;
    }
    const restoredCharacters = backup.characters.map((c) => upgradeLoadedCharacter(c, currentCompendium(), activeBooks));
    if (!(await restoreImportBackup())) {
      setImportBackupDate(null);
      return false;
    }
    await changeFolders(() => backup.folders);
    await changeCharacters(() => restoredCharacters);
    setImportBackupDate(null);
    return true;
  };

  const getCharacter = (id: string) => {
    return characters.find((c) => c.id === id);
  };

  const selectCharacter = (id: string | null) => {
    setSelectedCharacterId(id);
  };

  // Test-only marker for the layout scenarios: on a web build flagged for E2E, expose `window.__appReady` once
  // the saved settings, characters and folders are in state, so a scenario can wait for them after a reload.
  useEffect(() => {
    if (Platform.OS !== "web" || process.env.EXPO_PUBLIC_E2E !== "1" || isLoading) return;
    const scope = window as unknown as { __appReady?: boolean };
    scope.__appReady = true;
    return () => {
      delete scope.__appReady;
    };
  }, [isLoading]);

  // The open character is reconciled against the active books when it is opened, when the books change,
  // when the catalog is swapped, and once loading finishes (it may be selected before its record loads).
  // Unopened characters are reconciled when they are opened. The committed characters are read through a
  // ref, so the check runs at those moments only. The save goes through updateCharacter, and only when
  // reconciling changed the character.
  const committed = useRef({ characters, updateCharacter });
  useEffect(() => {
    committed.current = { characters, updateCharacter };
  });
  useEffect(() => {
    if (isLoading || selectedCharacterId === null) return;
    const { characters: loaded, updateCharacter: update } = committed.current;
    const character = loaded.find((c) => c.id === selectedCharacterId);
    if (!character) return;
    const compendium = currentCompendium();
    if (reconcileForActiveBooks(character, compendium, activeBooks) === character) return;
    update(selectedCharacterId, (c) => reconcileForActiveBooks(c, compendium, activeBooks)).catch((error) =>
      console.error("Could not save the character reconciled to the active books:", error)
    );
  }, [selectedCharacterId, activeBooks, integratedAt, isLoading]);

  const currentCharacter = characters.find((c) => c.id === selectedCharacterId) || null;
  const lacksBeasts = currentCompendium().lacksBeasts;

  return (
    <CharacterContext.Provider
      value={{
        characters,
        folders,
        activeBooks,
        hasCompletedFirstRun,
        isFirstRun: !hasCompletedFirstRun,
        isLoading,
        initError,
        retryInitialization,
        currentCharacter,
        selectCharacter,
        completeFirstRun,
        createCharacter,
        updateCharacter,
        deleteCharacter,
        createFolder,
        renameFolder,
        setFolderCollapsed,
        moveFolder,
        deleteFolder,
        moveCharacterToFolder,
        setActiveBooks,
        fullHealOnLevelUp,
        setFullHealOnLevelUp,
        diceAnimation,
        setDiceAnimation,
        skipBeasts,
        setSkipBeasts,
        downloadBeasts,
        setFirstRunCompleted,
        getCharacter,
        isIntegrated,
        catalogRevision,
        lacksBeasts,
        integratedAt,
        catalogStale,
        catalogUpdateNoticeDue: shouldShowCatalogUpdateNotice({
          integrated: isIntegrated,
          stale: catalogStale,
          informedFormat: catalogFormatInformed,
          isFirstRun: !hasCompletedFirstRun,
        }),
        dismissCatalogUpdateNotice,
        triggerIntegration,
        revertToSrd,
        importCharacters,
        undoImport,
        importBackupDate,
      }}>
      {children}
    </CharacterContext.Provider>
  );
}

export function useCharacters(): CharacterContextValue {
  const ctx = useContext(CharacterContext);
  if (!ctx) {
    throw new Error("useCharacters must be used within a CharacterProvider");
  }
  return ctx;
}
