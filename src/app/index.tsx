import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { type ReactNode, useMemo, useRef, useState } from "react";
import {
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CatalogUpdateModal } from "../components/CatalogUpdateModal";
import { FirstRunModal } from "../components/FirstRunModal";
import { STEP_TITLES } from "../components/creationFlow/stepTitles";
import { DragPreview } from "../components/home/DragPreview";
import { DraggableEntry } from "../components/home/DraggableEntry";
import { FolderActionsMenu, type FolderActionEntry } from "../components/home/FolderActionsMenu";
import { FolderNameDialog } from "../components/home/FolderNameDialog";
import { FolderSection } from "../components/home/FolderSection";
import { UncategorizedDropZone } from "../components/home/UncategorizedDropZone";
import { UNCATEGORIZED_DROP_ID } from "../components/home/dropTarget";
import { AUTOSCROLL_TICK_MS } from "../components/home/dragMotion";
import { type DragItem, useItemDrag } from "../components/home/useItemDrag";
import { childFolders, dropAllowed, effectiveFolderId, folderCharacterCount, folderIndentLevel, folderParentId, type MoveItem, visibleFolders } from "../rules/folderTree";
import { MoveDialog, type MoveSubject } from "../components/home/MoveDialog";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { SearchBar } from "../components/ui/SearchBar";
import { useCharacters } from "../context/CharacterContext";
import { useAppTheme } from "../context/ThemeContext";
import { useResponsiveLayout } from "../hooks/useResponsiveLayout";
import { useSerifFont } from "../hooks/useSerifFont";
import { currentCreationStep, isCreationFinished } from "../rules/creationFlow";
import { evaluateCharacter } from "../rules/characterEvaluation";
import { classLevelsLabel } from "../rules/leveling";
import { currentCompendium } from "../services/compendium";
import { Character, Folder } from "../types/character";

/** The gap between the Home grid's cards and rows; the card basis accounts for it. */
const GRID_GAP = 12;

export default function HomeScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const { width, isTablet } = useResponsiveLayout();
  const serif = useSerifFont();
  // Home is a list on phones and a card grid at 768px and up.
  const grid = isTablet;
  const cols = width >= 1200 ? 3 : 2;
  // The grid's measured width, reported by the grid itself on layout.
  const [gridWidth, setGridWidth] = useState(0);
  // The card basis comes from the measured grid width and the gap, so cols cards plus (cols - 1) gaps
  // fill a row exactly and the grid's outer edges equal the search bar's at every width.
  const cardBasis = gridWidth > 0 ? (gridWidth - (cols - 1) * GRID_GAP) / cols : undefined;
  const {
    characters,
    folders,
    isFirstRun,
    completeFirstRun,
    catalogUpdateNoticeDue,
    dismissCatalogUpdateNotice,
    activeBooks,
    setActiveBooks,
    createFolder,
    renameFolder,
    moveFolder,
    setFolderCollapsed,
    deleteFolder,
deleteCharacter,
    createCharacter,
    moveCharacterToFolder,
  } = useCharacters();

  // The same allowed-moves rule the move dialog uses: a target the rule refuses never highlights or accepts a drop.
  const moveItemOf = (item: DragItem): MoveItem | null => {
    if (item.kind === "folder") return { kind: "folder", id: item.id };
    const char = characters.find(c => c.id === item.id);
    return char ? { kind: "character", folderId: effectiveFolderId(folders, char) } : null;
  };

  const [searchQuery, setSearchQuery] = useState("");
  const [folderNameDialog, setFolderNameDialog] = useState<{
    visible: boolean;
    title: string;
    confirmLabel: string;
    parentId: string | null;
    initialName: string;
    /** The folder being renamed, or null when the dialog creates one. */
    renameId: string | null;
  }>({ visible: false, title: "Create New Folder", confirmLabel: "Create Folder", parentId: null, initialName: "", renameId: null });
  const [folderMenu, setFolderMenu] = useState<{ visible: boolean; folder: Folder | null }>({
    visible: false,
    folder: null,
  });

  const [moveDialog, setMoveDialog] = useState<{ visible: boolean; subject: MoveSubject | null }>({
    visible: false,
    subject: null,
  });
  /** The item the name dialog moves into a folder it creates from the move dialog. */
  const [pendingMove, setPendingMove] = useState<MoveSubject | null>(null);

  const handleFirstRunComplete = (books?: string[]) => {
    if (books && books.length > 0) {
      setActiveBooks(books);
    }
    completeFirstRun();
  };

  const handleCatalogUpdateLater = () => {
    dismissCatalogUpdateNotice();
  };

  const handleCatalogUpdateOpenSettings = () => {
    dismissCatalogUpdateNotice();
    router.push("/options" as any);
  };

  // "New character" creates a draft on the Class step in the current folder and opens the Creation Flow.
  const handleNewCharacter = async () => {
    // A new draft is created in Uncategorized; the player moves it with the card's move-to-folder action.
    const created = await createCharacter({ name: "", creationProgress: { currentStep: "class" } });
    router.push(`/build/${created.id}` as any);
  };

  const openTopLevelFolderDialog = () => {
    setFolderNameDialog({ visible: true, title: "Create New Folder", confirmLabel: "Create Folder", parentId: null, initialName: "", renameId: null });
  };

  const openSubfolderDialog = (folder: Folder) => {
    setFolderMenu((menu) => ({ ...menu, visible: false }));
    setFolderNameDialog({ visible: true, title: "New subfolder", confirmLabel: "Create", parentId: folder.id, initialName: "", renameId: null });
  };

  const openRenameDialog = (folder: Folder) => {
    setFolderMenu((menu) => ({ ...menu, visible: false }));
    setFolderNameDialog({
      visible: true,
      title: "Rename folder",
      confirmLabel: "Rename",
      parentId: folderParentId(folders, folder.id),
      initialName: folder.name,
      renameId: folder.id,
    });
  };

  const openMoveFolderDialog = (folder: Folder) => {
    setFolderMenu((menu) => ({ ...menu, visible: false }));
    setMoveDialog({ visible: true, subject: { kind: "folder", folder } });
  };

  const handleMove = (parentId: string | null) => {
    const subject = moveDialog.subject;
    setMoveDialog({ visible: false, subject: null });
    if (!subject) return;
    if (subject.kind === "character") {
      void moveCharacterToFolder(subject.character.id, parentId);
      return;
    }
    moveFolder(subject.folder.id, parentId).catch(() => {});
  };

  const closeFolderNameDialog = () => {
    setFolderNameDialog((dialog) => ({ ...dialog, visible: false }));
    setPendingMove(null);
  };

  // The move dialog closes and the name dialog opens in one handler, so the two are never open together.
  const openNewFolderFromMove = () => {
    const subject = moveDialog.subject;
    setMoveDialog({ visible: false, subject: null });
    setPendingMove(subject);
    setFolderNameDialog({ visible: true, title: "New folder", confirmLabel: "Create", parentId: null, initialName: "", renameId: null });
  };

  const handleFolderNameConfirm = (name: string) => {
    const { parentId, renameId } = folderNameDialog;
    if (pendingMove && !renameId) {
      const item = pendingMove;
      // A name the provider refuses keeps the dialog open. A failed move leaves the new empty folder in place.
      createFolder(name, null).then(
        (created) => {
          const moved = item.kind === "character"
            ? moveCharacterToFolder(item.character.id, created.id)
            : moveFolder(item.folder.id, created.id);
          return moved.catch(() => {}).then(closeFolderNameDialog);
        },
        () => {},
      );
      return;
    }
    // A name the provider refuses keeps the dialog open.
    const saved = renameId ? renameFolder(renameId, name) : createFolder(name, parentId);
    saved.then(
      () => {
        closeFolderNameDialog();
        if (!renameId && parentId) void setFolderCollapsed(parentId, false).catch(() => {});
      },
      () => {},
    );
  };

  // A search forces its matching folders open; a header tap during it writes nothing to the saved state.
  const toggleFolderCollapse = (folder: Folder) => {
    if (searchQuery.trim() !== "") return;
    void setFolderCollapsed(folder.id, !folder.collapsed).catch(() => {});
  };

  const confirmDeleteCharacter = (char: Character) => {
    if (Platform.OS === "web") {
      if (window.confirm(`Are you sure you want to delete ${char.name}?`)) {
        deleteCharacter(char.id);
      }
    } else {
      Alert.alert(
        "Delete Character",
        `Are you sure you want to delete ${char.name}?`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: () => deleteCharacter(char.id),
          },
        ],
      );
    }
  };

  const confirmDeleteFolder = (folder: Folder) => {
    const parentId = folderParentId(folders, folder.id);
    const destination = folders.find((f) => f.id === parentId)?.name ?? "Uncategorized";
    const message = `Delete folder "${folder.name}"? Everything inside moves to ${destination}.`;
    if (Platform.OS === "web") {
      if (window.confirm(message)) {
        deleteFolder(folder.id);
      }
    } else {
      Alert.alert(
        "Delete Folder",
        message,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: () => deleteFolder(folder.id),
          },
        ],
      );
    }
  };

  // Filtered Characters
  const filteredCharacters = useMemo(() => {
    if (!searchQuery.trim()) return characters;
    const q = searchQuery.toLowerCase();
    return characters.filter((c) => {
      const matchName = c.name.toLowerCase().includes(q);
      const matchRace = (c.race?.name || "").toLowerCase().includes(q);
      const matchClass = (c.classes || []).some((cls) =>
        cls.className.toLowerCase().includes(q),
      );
      return matchName || matchRace || matchClass;
    });
  }, [characters, searchQuery]);

  const shownFolders = useMemo(
    () => visibleFolders(folders, filteredCharacters, searchQuery),
    [folders, filteredCharacters, searchQuery],
  );

  // The folders drawn collapsed: a header held over one of them expands it during a drag.
  const collapsedFolderIds = useMemo(
    () => new Set([...shownFolders].filter(([, shown]) => !shown.expanded).map(([id]) => id)),
    [shownFolders],
  );

  const listRef = useRef<ScrollView>(null);
  const listAreaRef = useRef<View>(null);

  const drag = useItemDrag({
    onDrop: (item, folderId) => {
      if (item.kind === "folder") {
        moveFolder(item.id, folderId).catch(() => {});
        return;
      }
      moveCharacterToFolder(item.id, folderId).catch(() => {});
    },
    isAllowed: (item, folderId) => {
      const move = moveItemOf(item);
      return move !== null && dropAllowed(folders, move, folderId);
    },
    collapsedFolderIds,
    onHoverExpand: (folderId) => {
      setFolderCollapsed(folderId, false).catch(() => {});
    },
    list: listRef,
    listArea: listAreaRef,
  });

  // Group characters by folder; drafts are listed with the uncategorized on phones and get their own
  // group in the wide grid.
  const { folderMap, uncategorized, uncatDrafts } = useMemo(() => {
    const map: Record<string, Character[]> = {};
    const uncat: Character[] = [];
    const drafts: Character[] = [];

    for (const f of folders) {
      map[f.id] = [];
    }

    for (const char of filteredCharacters) {
      const place = effectiveFolderId(folders, char);
      if (place) {
        map[place].push(char);
      } else if (!isCreationFinished(char)) {
        drafts.push(char);
      } else {
        uncat.push(char);
      }
    }

    return { folderMap: map, uncategorized: uncat, uncatDrafts: drafts };
  }, [folders, filteredCharacters]);

  // One home entry: a full-width row on phones, a card in the wide grid. It keeps the person icon, the
  // row buttons and the Lvl badge; drafts read "Draft · <step>" and carry no level or sub-line.
  const renderCharacterCard = (char: Character, card = false) => {
    const evaluated = evaluateCharacter(char, { compendium: currentCompendium(), activeBooks });
    const totalLevel = evaluated.totalLevel;
    const classLine = classLevelsLabel(char.classes) || "Class Unset";
    const raceName = char.race?.name || "Race Unset";
    // A draft opens into the Creation Flow on its step, never the sheet.
    const draft = !isCreationFinished(char);
    const draftStep = draft ? currentCreationStep(char, { activeBooks }) : null;
    const cardTitle = draft ? `Draft · ${draftStep ? STEP_TITLES[draftStep] : ""}` : char.name || "Unnamed";

    // The row's action buttons: siblings of the entry's main pressable region, never children of it —
    // on web a pressable with a button role renders a <button>, and a <button> may not contain another.
    const rowButtons = (
      <View style={styles.cardActionsRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Move ${cardTitle} to folder`}
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          onPress={() => setMoveDialog({ visible: true, subject: { kind: "character", character: char } })}
          style={styles.rowAction}>
          <Ionicons name="folder-outline" size={18} color={theme.textSecondary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Delete ${cardTitle}`}
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          onPress={() => confirmDeleteCharacter(char)}
          style={styles.rowAction}>
          <Ionicons name="trash-outline" size={18} color={theme.danger} />
        </Pressable>
      </View>
    );

    const avatar = (
      <View
        style={[
          styles.cardAvatarBox,
          {
            backgroundColor: theme.surfaceHighlight,
            borderColor: draft ? theme.border : theme.accentBorder,
          },
        ]}>
        {char.avatarUri ? (
          <Image source={{ uri: char.avatarUri }} style={styles.cardAvatarImage} resizeMode="cover" />
        ) : (
          <Ionicons name="person" size={24} color={draft ? theme.textMuted : theme.accentHover} />
        )}
      </View>
    );

    // The card is a View holding a pressable main region (icon, name, line) with the action buttons as its
    // sibling, so no button-role element contains another.
    const entryText = (
      <View style={{ flex: 1, minWidth: 0, marginTop: card ? 10 : 0 }}>
        <View style={styles.cardNameRow}>
          <Text
            style={[
              styles.charCardName,
              { color: draft ? theme.textSecondary : theme.text },
              !draft && { fontFamily: serif },
            ]}
            numberOfLines={1}>
            {cardTitle}
          </Text>
          {!draft && <Badge label={`Lvl ${totalLevel}`} variant="accent" size="sm" />}
        </View>

        {!draft && (
          <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
            {raceName} • {classLine}
          </Text>
        )}

        {!draft && char.alignment ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
            <Badge label={char.alignment} variant="secondary" size="sm" />
          </View>
        ) : null}
      </View>
    );

    const preview = (
      <View
        style={[
          styles.characterCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
          draft && styles.cardDraft,
        ]}>
        {avatar}
        {entryText}
      </View>
    );

    return (
      <View
        key={char.id}
        testID={`home-entry-${char.id}`}
        style={[
          styles.characterCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
          draft && styles.cardDraft,
          card && styles.characterCardGrid,
        ]}>
        <DraggableEntry item={{ kind: "character", id: char.id }} preview={preview} drag={drag}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cardTitle}
            onPress={() => {
              if (drag.swallowPress()) return;
              router.push((draft ? `/build/${char.id}` : `/character/${char.id}`) as any);
            }}
            style={[styles.entryMain, card && styles.entryMainCard]}>
            {card ? (
              <View style={styles.cardTopRow}>
                {avatar}
                <View style={{ flex: 1 }} />
              </View>
            ) : (
              avatar
            )}
            {entryText}
          </Pressable>
        </DraggableEntry>
        {card ? <View style={styles.cardActionsOverlay}>{rowButtons}</View> : rowButtons}
      </View>
    );
  };

  const gridCards = (chars: Character[]) => (
    <View testID="home-grid" style={styles.grid} onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}>
      {chars.map((char) => (
        // flexGrow 0: every card keeps its column's basis, so a lone last card does not grow to full width.
        <View key={char.id} style={{ flexBasis: cardBasis ?? (cols === 3 ? "31%" : "48%"), flexGrow: 0, maxWidth: "100%" }}>
          {renderCharacterCard(char, true)}
        </View>
      ))}
    </View>
  );

  const listRows = (chars: Character[]) => (
    <View style={{ gap: 8 }}>{chars.map((char) => renderCharacterCard(char, false))}</View>
  );

  const folderActionEntries = (folder: Folder): FolderActionEntry[] => [
    { key: "new-subfolder", label: "New subfolder", icon: "folder-outline", onPress: () => openSubfolderDialog(folder) },
    { key: "rename", label: "Rename", icon: "create-outline", onPress: () => openRenameDialog(folder) },
    { key: "move", label: "Move to…", icon: "folder-open-outline", onPress: () => openMoveFolderDialog(folder) },
    {
      key: "delete",
      label: "Delete",
      icon: "trash-outline",
      accessibilityLabel: `Delete folder ${folder.name}`,
      destructive: true,
      onPress: () => {
        setFolderMenu((menu) => ({ ...menu, visible: false }));
        confirmDeleteFolder(folder);
      },
    },
  ];

  // Folders hidden by a search are left out entirely; the rest show expanded while a search is active.
  const shownChildren = (parentId: string | null) =>
    childFolders(folders, parentId).filter((child) => shownFolders.has(child.id));

  // A folder and, inside it, its subfolders (indented on phones only: the wide grid measures one width
  // for every card, so a subfolder stays a full-width row) before its characters.
  const renderFolder = (folder: Folder, parent: Folder | null): ReactNode => {
    const shown = shownFolders.get(folder.id);
    if (!shown) return null;
    const level = folderIndentLevel(folders, folder.id);
    const indent = !grid && parent ? level - folderIndentLevel(folders, parent.id) : 0;
    return (
      <FolderSection
        key={folder.id}
        folder={folder}
        characters={folderMap[folder.id] || []}
        count={folderCharacterCount(folders, filteredCharacters, folder.id)}
        subfolders={shownChildren(folder.id).map((child) => renderFolder(child, folder))}
        indent={indent}
        collapsed={!shown.expanded}
        grid={grid}
        onToggle={() => {
          if (drag.swallowPress()) return;
          toggleFolderCollapse(folder);
        }}
        onActions={() => setFolderMenu({ visible: true, folder })}
        gridCards={gridCards}
        listRows={listRows}
        dropHighlighted={drag.hoveredTargetId === folder.id}
        registerHeader={drag.registerTarget}
        drag={drag}
      />
    );
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      {/* Header Bar */}
      <View style={[styles.headerBar, { borderBottomColor: theme.border }]}>
        <View style={styles.headerBarInner}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
            <View
              style={[
                styles.logoIconBox,
                {
                  backgroundColor: theme.accent,
                },
              ]}
            >
              <Image
                source={require("../../assets/images/dice-twenty-faces-twenty.png")}
                style={styles.logoIconImage}
                resizeMode="contain"
              />
            </View>
            <View style={{ flexShrink: 1 }}>
              <Text style={[styles.appTitle, { color: theme.text }]}>
                5e Character Builder
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                2014 Ruleset Compendium
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchableOpacity
              onPress={openTopLevelFolderDialog}
              style={[
                styles.headerActionBtn,
                {
                  backgroundColor: theme.surfaceHighlight,
                  borderColor: theme.border,
                },
              ]}
            >
              <Ionicons
                name="folder-open-outline"
                size={18}
                color={theme.text}
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push("/options" as any)}
              style={[
                styles.headerActionBtn,
                {
                  backgroundColor: theme.surfaceHighlight,
                  borderColor: theme.border,
                },
              ]}
            >
              <Ionicons name="settings-outline" size={18} color={theme.text} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleNewCharacter}
              style={[
                styles.headerActionBtn,
                { backgroundColor: theme.accent, borderColor: theme.accentHover },
              ]}
            >
              <Ionicons name="add" size={22} color={theme.accentText} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <View ref={listAreaRef} style={styles.listArea}>
        <ScrollView
          ref={listRef}
          contentContainerStyle={styles.scrollContent}
          scrollEnabled={drag.dragging === null}
          scrollEventThrottle={AUTOSCROLL_TICK_MS}
          onScroll={drag.onListScroll}
          onLayout={drag.onListLayout}
          onContentSizeChange={drag.onListContentSize}
        >
          {/* Search Bar */}
          {characters.length > 0 && (
            <View style={{ marginBottom: 14 }}>
              <SearchBar
                testID="home-search-bar"
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search by name, race, or class..."
              />
            </View>
          )}

          {/* Empty State */}
          {characters.length === 0 && (
            <View style={styles.emptyContainer}>
              <View
                style={[
                  styles.emptyIconCircle,
                  { borderColor: theme.border, backgroundColor: theme.surface },
                ]}
              >
                <Ionicons
                  name="person-add-outline"
                  size={48}
                  color={theme.accentHover}
                />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>
                No Characters Yet
              </Text>
              <Text
                style={[styles.emptySubtitle, { color: theme.textSecondary }]}
              >
                Begin your journey by creating your first hero!
              </Text>
              <Button
                title="Create New Character"
                icon="add"
                variant="primary"
                size="lg"
                onPress={handleNewCharacter}
                style={{ marginTop: 16 }}
              />
            </View>
          )}

          {/* Folders List */}
          {shownChildren(null).map((folder) => renderFolder(folder, null))}

          {/* Uncategorized Characters */}
          {(uncategorized.length > 0 || (!grid && uncatDrafts.length > 0)) && (
            <View style={styles.folderSection}>
              {folders.length > 0 && (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    marginBottom: 8,
                  }}
                >
                  <Ionicons
                    name="albums-outline"
                    size={16}
                    color={theme.textMuted}
                  />
                  <Text
                    style={[styles.sectionTitle, { color: theme.textSecondary }]}
                  >
                    UNCATEGORIZED ({uncategorized.length + (grid ? 0 : uncatDrafts.length)})
                  </Text>
                </View>
              )}

              {grid ? (
                gridCards(uncategorized)
              ) : (
                listRows([...uncategorized, ...uncatDrafts])
              )}
            </View>
          )}

          {/* Drafts get their own group in the wide grid */}
          {grid && uncatDrafts.length > 0 && (
            <View style={styles.folderSection}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  marginBottom: 8,
                }}
              >
                <Ionicons
                  name="document-outline"
                  size={16}
                  color={theme.textMuted}
                />
                <Text
                  style={[styles.sectionTitle, { color: theme.textSecondary }]}
                >
                  DRAFTS ({uncatDrafts.length})
                </Text>
              </View>
              {gridCards(uncatDrafts)}
            </View>
          )}
        </ScrollView>

        {drag.dragging !== null && (
          <UncategorizedDropZone
            highlighted={drag.hoveredTargetId === UNCATEGORIZED_DROP_ID}
            registerTarget={drag.registerTarget}
          />
        )}
      </View>

      <DragPreview drag={drag} />

      {/* First Run Resource Selection Wizard */}
      <FirstRunModal visible={isFirstRun} onComplete={handleFirstRunComplete} />

      <CatalogUpdateModal
        visible={catalogUpdateNoticeDue}
        onOpenSettings={handleCatalogUpdateOpenSettings}
        onLater={handleCatalogUpdateLater}
      />

      {folderMenu.visible && folderMenu.folder ? (
        <FolderActionsMenu
          folderName={folderMenu.folder.name}
          entries={folderActionEntries(folderMenu.folder)}
          onClose={() => setFolderMenu((menu) => ({ ...menu, visible: false }))}
        />
      ) : null}

      <FolderNameDialog
        visible={folderNameDialog.visible}
        title={folderNameDialog.title}
        confirmLabel={folderNameDialog.confirmLabel}
        initialName={folderNameDialog.initialName}
        parentId={folderNameDialog.parentId}
        excludeFolderId={folderNameDialog.renameId}
        folders={folders}
        onConfirm={handleFolderNameConfirm}
        onClose={closeFolderNameDialog}
      />

      {moveDialog.visible ? (
        <MoveDialog
          visible
          subject={moveDialog.subject}
          folders={folders}
          onClose={() => setMoveDialog({ visible: false, subject: null })}
          onMove={handleMove}
          onNewFolder={openNewFolderFromMove}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listArea: {
    flex: 1,
  },
  headerBar: {
    width: "100%",
    borderBottomWidth: 1,
  },
  headerBarInner: {
    width: "100%",
    maxWidth: 1200,
    alignSelf: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  logoIconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  logoIconImage: {
    width: 22,
    height: 22,
  },
  appTitle: {
    fontSize: 16,
    fontWeight: "bold",
  },
  headerActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    width: "100%",
    maxWidth: 1200,
    alignSelf: "center",
    padding: 16,
    paddingBottom: 40,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
    paddingHorizontal: 24,
  },
  emptyIconCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 320,
  },
  folderSection: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  characterCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 12,
    marginBottom: 8,
  },
  characterCardGrid: {
    flexDirection: "column",
    alignItems: "stretch",
    marginBottom: 0,
    height: "100%",
  },
  entryMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  entryMainCard: {
    flexDirection: "column",
    alignItems: "stretch",
    gap: 0,
  },
  cardActionsOverlay: {
    position: "absolute",
    top: 12,
    right: 12,
  },
  cardDraft: {
    borderStyle: "dashed",
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  cardNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  cardActionsRow: {
    flexDirection: "row",
    flexShrink: 0,
    marginLeft: "auto",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GRID_GAP,
  },
  rowAction: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  cardAvatarBox: {
    width: 48,
    height: 48,
    borderRadius: 8,
    borderWidth: 1.5,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  cardAvatarImage: {
    width: "100%",
    height: "100%",
  },
  charCardName: {
    fontSize: 16,
    fontWeight: "700",
  },

});
