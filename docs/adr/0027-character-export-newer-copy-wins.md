# 0027 Character Export: the Newer Copy Wins, Device Clocks Are Trusted, Add Never Deletes

## Context
A player moves characters between their own devices (phone, tablet, web build) with one JSON file, without accounts or a server. The file holds every Character and Folder. Importing it has two modes, Replace and Add. In Add, the same Character or Folder can exist on both sides with different edits, so the import needs one rule for which copy wins. The devices share no clock, so the rule has to rely on each device's own `updatedAt` stamps.

## Decision
- The file is plain JSON: a format number, the export date, every Character and every Folder. It holds no settings, active books, catalog or portraits, and every `avatarUri` is written as null.
- Replace makes the device hold exactly the file's Characters and Folders, every folder expanded. It carries deletions. A Character the device already holds keeps its own `avatarUri`, as Add does; a Character new from the file gets none.
- Add never deletes. For an id on both sides the copy with the later `updatedAt` wins; an equal or older copy in the file counts as unchanged. A Folder has no `updatedAt` on older saves, so it is read as its `createdAt`.
- The winning copy keeps this device's local fields: a Folder keeps its `collapsed`, a Character keeps its `avatarUri`.
- Folder gets `updatedAt`, set by a rename, a move and the moves a parent's deletion makes. Collapsing does not set it.
- Folders also merge by name when the id is new: same name (ignoring case) under the same parent joins the existing folder, so Add never creates a "Name (2)". If a winning rename leaves two siblings with one name, the earlier `createdAt` survives, the device's own on a tie.
- Device clocks are trusted as they are. A wrong clock can make the wrong copy win; Undo import, which restores the backup taken before the import, is the recovery.

## Considered Options
Asking per character which copy to keep was rejected: the player chose to import a whole file, and a per-character choice would make the dialog a second app. Vector clocks or a server-issued version would remove the clock trust but need a server or accounts, which are out of scope. Letting Add delete what the file lacks would destroy characters made on the device since the export, so Add stays additive and Replace is the only deleting mode. Taking the file's `collapsed` was rejected because collapsing is how one device shows its own Home, not a change to the character data.
