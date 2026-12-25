# 5e 2014 Character Builder

A digital character sheet and progression builder strictly adhering to the 2014 Fifth Edition Dungeons & Dragons ruleset.

## Language

**Character**:
The persistent state and sheet of an adventurer, including ability scores, classes, background, inventory, and spellcasting progression.
_Avoid_: Avatar, hero record, player profile

**Alignment**:
A character's moral and ethical outlook: one of the nine combinations of lawful, neutral or chaotic with good, neutral or evil (the centre one is True Neutral), or none. A character with no alignment simply has none chosen.
_Avoid_: Unaligned

**Ability Scores**:
The six core physical and mental attributes (Strength, Dexterity, Constitution, Intelligence, Wisdom, Charisma) calculated as base scores plus racial traits and Ability Score Improvements (ASI). A base score nothing has set (a new character, an empty Standard Array or Rolled Abilities slot, a reset) is 8.
_Avoid_: Stats, attributes, raw scores

**Effective Ability Scores**:
The final ability scores after combining base scores, the ancestry's *Fixed Increases* and *Increase Choice* picks (or its *Flexible Increases*), class level ASIs, and feat bonuses.
_Avoid_: Total stats, final scores

**Fixed Increase**:
An ability score increase a race or subrace gives to a named score (a Tiefling's Intelligence +1). A subrace's increases add to its race's, unless the subrace **replaces** them, in which case only the subrace's apply.
_Avoid_: Fixed racial bonus, static ASI

**Increase Choice**:
An ability score increase a race, subrace or feat lets the player place: an amount, how many scores get it, and the scores it may go to (a Half-Elf's +1 to two scores other than Charisma, Resilient's +1 to any one score). It is stated by the Catalog, never known from the race's or feat's name. Under Origin Customization a racial one may go to any score, and like every racial increase it never lands on a score another racial increase already raises.
_Avoid_: Choice racial bonus, chosen ASI, floating increase

**Flexible Increases**:
The +2 and +1, or three +1s, a player places on different scores when the ancestry gives neither a Fixed Increase nor an Increase Choice (the Mordenkainen's races).
_Avoid_: MPMM bonus, free ASI

**Spellcasting Profile**:
A class-specific profile tracking spell save DC, spell attack bonus, spellcasting ability modifier, and prepared spell limits for a single casting class within a character's progression.
_Avoid_: Spell manager, spell slot pool

**Pact Magic**:
Warlock-specific spell slots that reset on a Short or Long Rest, tracked independently from standard multiclass spell slots.
_Avoid_: Warlock slots, short slots

**Multiclassing**:
Gaining levels in multiple classes subject to ability score prerequisites and the 2014 multiclass spell slot progression rules.
_Avoid_: Cross-classing, hybrid class

**Rule Choice**:
A selection the player makes from a fixed set of options granted by a single rule, where exactly one option takes effect. It originates from ancestry, class, or subclass, and its id is its persisted identity, so ids never change once shipped. The options of a non-SRD Rule Choice come from the Integrated Catalog and are never bundled with the application; without that catalog the choice is not offered, and a character's saved picks are kept. Distinct from a *Proficiency Choice*, which grants proficiency rather than a feature, and from a *Replacement*, which substitutes one fixed feature for another with no player choice.
_Avoid_: variant, option, mode, toggle

**Ancestral Variant**:
An Ancestry that **replaces** a named feature of its base ancestry rather than adding to it. A Variant Half-Elf has no Skill Versatility of its own; it takes exactly one feature from its descent's offered set, which may include Skill Versatility.
_Avoid_: subrace, upgrade, alternate ancestry

**Origin Customization**:
The Tasha's Cauldron of Everything rule that lets a player replace what a race's Ability Score Increase, Languages and proficiencies give with choices of their own. It is available whenever TCE is an active book and a race is held; only the ability part needs the race or subrace to have an ability score increase, and the language and proficiency parts are offered to any race. It applies only to the ancestry: a background, class, subclass or feat grant is never swapped. The rule's tables come from the Integrated Catalog, so without it, or while TCE is inactive, no Origin Swap is offered and saved ones are kept but not applied. Distinct from *Custom Lineage*, which replaces the whole race, and from the custom background.
_Avoid_: Custom origin, race tweak, racial override

**Origin Swap**:
One replacement made under Origin Customization: an ability score increase moved to another score, a language replaced by another language, or a skill, tool, weapon or armor proficiency replaced by one the rule's Proficiency Swaps table allows. Every swap starts as the race's own value, so nothing is changed until the player changes it, and the options for customizing are hidden until the player opens them. No two racial increases (fixed, chosen or swapped) land on the same score, and a swapped increase may not take a score above 20.
_Avoid_: Override, respec, racial swap

**Size Choice**:
The size a character takes when its race lists more than one (such as Small or Medium). It defaults to the first size the race lists and is released when the race stops offering it.
_Avoid_: Size override, size toggle

**Season**:
The Eladrin's chosen season (Autumn, Winter, Spring, Summer), which determines the additional effect its Fey Step gains at 3rd level. Changeable by the player whenever a Long Rest is taken.
_Avoid_: alignment, element, stance

**Revelation**:
The Celestial Revelation an Aasimar selects at 3rd level (Necrotic Shroud, Radiant Consumption, or Radiant Soul), determining the effect of its transformation. Distinct from *Celestial Legacy*, the earlier Aasimar feature that grants spells instead.
_Avoid_: transformation, aura, boon

**Rest**:
A period of downtime—either Short Rest (1 hour, recovers Pact slots, short-reset counters, and spent hit dice healing) or Long Rest (8 hours, full HP recovery, resets standard spell slots and all resource counters, decrements exhaustion, recovers up to half total hit dice).
_Avoid_: Sleep, camp, recovery phase

**Origin Feat**:
A feat granted at 1st level by a character's race (Variant Human, Custom Lineage) or background (e.g., *Giant Foundling*, *Rune Carver*, *Astral Drifter*), tracked independently from class-level Ability Score Improvements.
_Avoid_: Bonus feat, starting feat, level 1 perk

**Innate Magic**:
Spells or cantrips granted directly by a character's race, lineage or feat (e.g., High Elf cantrip, Drow magic, Gith psionics, Tiefling legacy, Magic Initiate, Strixhaven Initiate, Fey Touched) rather than by a class. They are read from the Catalog, are gated by total character level rather than class levels, use the source's own spellcasting ability (fixed, chosen by the player, or the one the feat's ability increase raised), and reset on a Long Rest. Each source is shown on its own, and none counts against a class's spells known or prepared.
_Avoid_: Racial casting, bonus cantrip, innate slots

**Feat Prerequisite**:
A requirement (minimum ability score, armor or weapon proficiency, spellcasting capability, character level, or race) that must be satisfied before taking a feat.
_Avoid_: Feat lock, qualification, feat gate

**Feat Slot**:
A place where a character takes one feat: a class level's Ability Score Improvement taken as a feat, or an *Origin Feat* granted by the race or background. Every Feat Slot offers feats the same way and asks the same of a pick: the feat's *Feat Prerequisite*, its *Increase Choice* if it has one, and the Rule Choices it opens.
_Avoid_: Feat choice, feat pick slot

**Class Spell List**:
The canonical collection of spells a class can learn or prepare from its spellcasting feature in the sourcebook where the class or spell was defined.
_Avoid_: Spell pool, class spell table, spell catalog

**Alternative Spell List**:
Optional additions to a class's spell list introduced by an expansion book (such as TCoE "Additional Class Spells"), granting classes access to spells beyond their base rules list when that expansion book is active.
_Avoid_: Extra spells, variant spellbook, expanded spell list (which refers specifically to subclass patron/domain spells)

**Supplement Spell**:
A spell introduced in an expansion sourcebook (e.g., XGE, TCE, FTD, SCC, EGW) that is available to casting classes whenever its originating sourcebook is active.
_Avoid_: DLC spell, bonus spell, non-core spell

**Wild Shape**:
A Druid class feature (gained at 2nd level) allowing the character to magically assume the shape of a beast they have seen before for up to half their druid level in hours, expending a use from a pool that recovers on a Short or Long Rest.
_Avoid_: Shapeshift, polymorph, animal form, morph

**Active Wild Shape**:
The beast or elemental form a Druid is currently in. It has its own armor class and its own hit points (the Wild Shape hit points), separate from the character's normal hit points. Temporary hit points travel with the form: assuming a shape moves the character's temporary hit points onto it, temporary hit points granted while in the form go to the form, and the Revert button moves them back. When the Wild Shape hit points reach 0 the form ends, its temporary hit points having absorbed damage first, and any excess damage carries over to the character's normal hit points; healing never carries over. A form that ends at 0 Wild Shape hit points, whether by damage or by setting its hit points to 0, takes its temporary hit points with it. A form ends the same way as by the Revert button when its beast is no longer in the active catalog (after a revert to the SRD Baseline, or a sync under *Skip Beasts*); a book turned off in Active Books does not end it.
_Avoid_: Beast form, current shape, transformation

**Circle Forms**:
The Circle of the Moon subclass feature that replaces the standard Wild Shape CR limit with higher combat ratings (CR 1 at 2nd level, CR equal to Druid level divided by 3 at 6th level and higher), while continuing to adhere to standard swimming and flying speed level restrictions.
_Avoid_: Combat wild shape, moon forms, enhanced shape

**Beast Statblock**:
The complete game statistics (size, AC, hit points, speeds, ability scores, traits, and actions) of a beast creature available for Wild Shape reference and active transformation tracking.
_Avoid_: Monster sheet, creature profile, beast card

The SRD Baseline carries the SRD's beasts and elementals, so a Druid can browse and adopt forms without an Integrated Catalog. Which Beast Statblocks exist follows Sourcebook Gating; Wild Shape adds only its own limits (challenge rating, swimming and flying levels, elementals for Moon Druids). An Integrated Catalog synced under *Skip Beasts* holds none of its own.

**Skip Beasts**:
A setting that makes the next sync of the Integrated Catalog leave out its Beast Statblocks; it changes no catalog already saved. While an Integrated Catalog holds no beasts, Wild Shape offers the SRD Baseline's beasts, and the player can download the catalog's beasts on their own, which changes nothing else in the catalog (not its Catalog Format or its last synced date) and turns the setting off. The SRD Baseline never offers that download.
_Avoid_: Fast sync, lite sync, no-bestiary mode

**Elemental Wild Shape**:
The 10th-level Circle of the Moon feature allowing the expenditure of two Wild Shape uses simultaneously to assume the form of an Air, Earth, Fire, or Water Elemental.
_Avoid_: Elemental form, circle elementals

**Always-Prepared Spells**:
Spells granted automatically by a character's subclass (e.g. Cleric Domain Spells, Druid Circle Spells, Paladin Oath Spells, Artificer Specialist Spells), or by a feat or race through a plain prepared grant (e.g. Adept feats), one that names no ability of its own and gives no uses, that are permanently prepared and do not count against the character's prepared spell limit. A subclass's count as spells of that class; a feat's or race's are shown in the list of every spellcasting class the character has, use that class's ability, and are never stored in the class's known or prepared spells.
_Avoid_: Auto spells, free prepared spells, bonus domain slots

**Expanded Spell List**:
Spells added by a subclass (such as an Otherworldly Patron), a background (such as a Strixhaven college or a Ravnica guild), or a feat or race (such as a Mark) to the pool of spells a character can choose from when learning spells, without automatically being prepared or counting as free spells known. A background's, feat's or race's list is added to every spellcasting class the character has, once the character has Spellcasting or Pact Magic.
_Avoid_: Patron spells, extra spells, bonus known spells

**Subclass Spells Known**:
Spells granted directly into a character's known spells by a subclass (such as Ranger Conclaves, Clockwork Soul, Aberrant Mind, or Divine Soul) that do not count against the character's standard class spells known limit.
_Avoid_: Bonus spells known, free learned spells

**Subclass Spell Replacement**:
The class feature rule (e.g., TCoE Clockwork Magic or Psionic Spells) allowing a character upon gaining a class level to swap one subclass-granted spell for an eligible spell of the same level from specific schools on the Sorcerer, Warlock, or Wizard spell lists.
_Avoid_: Spell reroll, school swap, spell retrain

**Expertise**:
A feature (such as Rogue 1st/6th level, Bard 3rd/10th level, Ranger Deft Explorer, or the Skill Expert feat) that doubles the character's proficiency bonus (2 × PB) on ability checks using a chosen proficient skill or tool. A skill grant whose feature doubles the bonus for the skills it grants (Blessings of Knowledge, Survivalist, Royal Envoy) carries an *expertise* mark in the Catalog: the skills it gives have Expertise, with no separate pick.
_Avoid_: Double proficiency, mastery, skill mastery, spec

**Proficiency Grant**:
What a single rule (ancestry, background, class, subclass feature, or feat) gives a character in proficiencies: skills, tools, languages, weapons, armor, or saving throws. It is either fixed or a *Proficiency Choice* in which the player picks from a stated pool. It is part of the Catalog's data for that rule, not something the app encodes.
_Avoid_: Bonus proficiency (that is a feature name), training

**Proficiency Choice**:
A Proficiency Grant that lets the player pick from a pool of entries in one category. The pick is stored against the grant's *Grant Id*, and is released with a notice when the rule that grants it stops applying (including an optional feature turned off). Distinct from a *Rule Choice*, which grants a feature rather than proficiency.
_Avoid_: Proficiency option, proficiency selection

**Grant Id**:
The stable key of a Proficiency Grant, derived from what the grant is (its category, kind and the names it grants or picks from), never from its position in the feature. A grant keeps the position-based ids it had before as aliases, so a saved pick still resolves after a re-scrape. A choice's id leaves out its pool and count.
_Avoid_: Index key

**Proficiency Sheet**:
The single complete answer to "what is this character proficient in", gathering every Proficiency Grant together with any *Added Proficiency*. It is derived, never stored: a rule-granted entry exists only while the ancestry, background, class level, subclass or feat that grants it applies, and cannot be removed by hand. Expertise and the character card read from it.
_Avoid_: Proficiency ledger, proficiency list

**Added Proficiency**:
A tool or language the player adds to a character by hand, for example one learned during downtime. It sits beside rule-granted proficiencies, is marked as added, and can be removed.
_Avoid_: Custom proficiency, manual grant

**Initiative Bonus**:
A number a single rule (a class or subclass feature, a feat, or an ancestry trait) adds to the character's initiative: an ability modifier, the proficiency bonus, or a flat value. An ability-modifier bonus never counts below 0, and each rule adds its bonus once. Advantage on initiative is not an Initiative Bonus.
_Avoid_: Initiative modifier, initiative boost, alertness bonus

**Scaling Combat Die**:
A class-specific die (such as Bardic Inspiration, Rogue Sneak Attack, or Monk Martial Arts) whose die face or dice pool size scales automatically at specific class level milestones.
_Avoid_: Growth die, level die, damage counter

**Categorical Weapon Proficiencies**:
Broad weapon proficiency groups ("Simple weapons", "Martial weapons") that supersede and deduplicate individual weapon proficiencies belonging to that category (e.g., Elf Longsword, Dwarf Battleaxe) on character sheets.
_Avoid_: Weapon bundles, mass proficiencies, weapon sets

**Monk Weapon**:
Shortswords and any simple melee weapons that do not have the two-handed or heavy property, allowing a Monk to use Dexterity for attack and damage rolls and substitute their scaling Martial Arts die if it is higher than the weapon's base damage die. A weapon chosen through a Monk subclass's weapon choice (such as Way of the Kensei) is also a Monk Weapon, whichever subclass grants the choice.
_Avoid_: Martial arts weapon, ki weapon

**Ki Spellcasting Profile**:
A class spellcasting profile for Monk traditions (Way of the Four Elements, Way of Shadow, Way of the Sun Soul) that cast spells using Ki points and Wisdom save DCs rather than traditional spell slots.
_Avoid_: Ki slots, discipline manager

**Movement Modes**:
The distinct rates of movement available to a character (walking, swimming, climbing, flying), each evaluated with its own rules, relative scaling, and armor restrictions.
_Avoid_: Alternate speeds, speed types, movement channels

**Ancestral Legacy**:
The rule governing when a character adopts a Lineage (Dhampir, Hexblood, Reborn), retaining the climbing, flying, or swimming speeds and skill proficiencies of their previous race while replacing other ancestral traits.
_Avoid_: Lineage inheritance, race carryover, hybrid perks

**Primal Knowledge**:
The TCoE Barbarian optional feature granting an additional skill proficiency from the Barbarian skill list at 3rd level and 10th level.
_Avoid_: Extra barbarian skills, barbarian bonus proficiencies

**Totem Milestone**:
The single animal spirit choice (Bear, Eagle, Wolf, Elk, Tiger) made at 3rd (Totem Spirit), 6th (Aspect of the Beast), and 14th (Totemic Attunement) level by a Path of the Totem Warrior Barbarian.
_Avoid_: Animal perk, totem toggle, spirit badge

**Fighting Style**:
A martial specialization chosen by Fighter (1st & 10th level), Paladin (2nd level), or Ranger (2nd level), or via the Fighting Initiate feat, granting a distinct passive combat modifier or tactical reaction.
_Avoid_: Martial stance, combat perk, weapon discipline

**Superiority Die**:
A combat die expended to fuel maneuvers, recovering on a Short or Long Rest. The Battle Master's dice (d8, scaling to d10 and d12) are one pool. Each die granted by Superior Technique or Martial Adept is a d6 in a separate pool that does not scale with the Battle Master.
_Avoid_: Maneuver die, tactic counter, stamina die

**Maneuver**:
A tactical combat technique chosen by a Battle Master Fighter (or granted by Superior Technique or Martial Adept) modifying weapon attacks, reactions, or bonus actions.
_Avoid_: Combat skill, martial ability, trick

**Eldritch Invocation**:
A modular magical gift bestowed by an Otherworldly Patron starting at 2nd level Warlock (or via the Eldritch Adept feat), subject to level, pact boon, and spell prerequisites.
_Avoid_: Warlock talent, pact trait, eldritch perk

**Artificer Infusion**:
A magical augmentation formula known by an Artificer, used to infuse mundane objects or replicate magic items at the end of a Long Rest.
_Avoid_: Artificer craft, gadget, enchantment

**Active Infusion**:
A specific mundane item or replicated magic item currently infused by an Artificer, counting toward their simultaneous active infusion limit.
_Avoid_: Bound item, charged gadget

**Replicate Magic Item**:
An Artificer infusion that allows reproducing a specific magic item chosen from level-gated replicable item tables or common magic items.
_Avoid_: Item cloner, magic replicator

**Mystic Arcanum**:
A Warlock class feature unlocked at 11th (6th level), 13th (7th level), 15th (8th level), and 17th (9th level) level. Each Arcanum grants one spell of that tier cast once per Long Rest without expending a spell slot, tracked independently from Pact Magic slots.
_Avoid_: Warlock high slot, 6th-level pact slot, daily arcanum

**Pact of the Tome**:
A Warlock Pact Boon feature chosen at 3rd level granting a grimoire (Book of Shadows) with three cantrips chosen from any class spell list that count as Warlock spells using Charisma.
_Avoid_: Spell tome, grimoire boon, cantrip book

**Book of Ancient Secrets**:
An Eldritch Invocation requiring Pact of the Tome that grants ritual casting of Warlock spells, two 1st-level starting rituals from any class, and the ability to scribe new ritual spells into a dedicated Ritual Book.
_Avoid_: Ritual invocation, ritual master, secret book

**Ritual Book**:
A persistent ledger of transcribed rituals maintained by a character (such as a Tome Warlock with Book of Ancient Secrets), allowing ritual casting of inscribed spells up to half the character's rounded-up class level, independent of spells known limits.
_Avoid_: Spellbook, ritual pouch, extra known spells

**Resource Book Categories**:
The organizational grouping of official 2014 sourcebooks in Settings into Core Rules, Rule Supplements, Campaign Settings, Adventures, and Plane Shift / Extras, allowing players to bulk-toggle or fine-tune content accessibility across character creation.
_Avoid_: Source packs, book bundles, module filters

**Evaluated Character Engine**:
The unified domain module deriving all effective ability scores, combat statistics, class spell profiles, DCs, and resource counters in a single pass.
_Avoid_: Stat calculator, sheet loader, character transformer

**Character Reconciler**:
The idempotent domain module enforcing progression prerequisites, modular rule choice validity, and teardown invariants in a single pass.
_Avoid_: Choice cleaner, state sanitizer, pruning cascade

**Spellbook Ledger**:
The pure domain module governing spell slot expenditure, pact magic, sorcery points, ritual inscriptions, Mystic Arcanum, and the identity of known and prepared spells (learning, forgetting, preparing).
_Avoid_: Spell manager, casting controller, slot tracker

**Spell Owner**:
The class spellcasting feature, or granting feature such as Pact of the Tome or Path of the Giant, that a known or prepared spell belongs to. The same spell can be known or prepared separately per Spell Owner on a multiclass character.
_Avoid_: spell class, owner tag

**Spell Page**:
What the Spells tab shows for one Spell Owner, together with the character's spell resources and granted spells; one rules function answers it.
_Avoid_: spell tab state, spell view model

**Tactical Action Ledger**:
The evaluated collection of standard actions, class bonus actions, reactions, and attack riders available to a character in combat.
_Avoid_: Action list, combat menu, ability roster

**Magic Item Variant**:
A template in the compendium (such as *Weapon, +1*, *Armor, +1*, or *Weapon of Warning*) that modifies a base mundane item with magical properties, rarity, and numerical bonuses.
_Avoid_: Item clone, custom preset, enchant template

**Attunement**:
The magical bond between a character and up to three magic items, tracked via dedicated attunement slots, required to activate and benefit from an attuned item's magical properties.
_Avoid_: Equipment binding, soul link, item sync

**Item Category**:
The canonical classification of equipment in the compendium and inventory (*Weapon*, *Armor*, *Shield*, *Potion*, *Ring*, *Rod*, *Wand*, *Scroll*, *Wondrous Item*, *Adventuring Gear*, *Tool*).
_Avoid_: Gear type, item group, classification tag

**Weapon Enhancement Bonus**:
The flat numerical bonus (+1, +2, +3) added to weapon attack rolls and damage formulas by magic weapons.
_Avoid_: Weapon plus, enchant stat, attack booster

**Armor Enhancement Bonus**:
The flat numerical bonus (+1, +2, +3) added to Armor Class by magic armor or shields.
_Avoid_: AC plus, defense upgrade, armor bonus

**SRD Baseline**:
The minimal, unencumbered player compendium strictly derived from the 5.1 System Reference Document (OGL/CC-BY) bundled directly with the application.
_Avoid_: Default books, base sourcebook, vanilla data

**Integrated Catalog**:
The complete player compendium fetched from 5e.tools and persisted in client storage (IndexedDB). It carries a *Catalog Format*.
_Avoid_: Scraped dump, external database, download cache

**Catalog Format**:
The number an Integrated Catalog is saved with. The application bumps the required number when scraped data changes in a way a cached catalog cannot satisfy. A catalog saved below it, or with no number, is *stale*: it still loads, its affected choices are hidden, saved picks are kept, and Settings asks for a re-sync. After an update that raises the required number, the player is told once that the app was updated and a re-sync is advisable. The SRD Baseline is never stale.
_Avoid_: Version, schema version, cache key

**Sourcebook Gating**:
The UI restriction that hides all sourcebook selection and filtering controls until the Integrated Catalog has been successfully populated.
_Avoid_: Book lock, catalog curtain, toggle hiding

**Compendium**:
The synchronous, read-only view over the active player catalog (the SRD Baseline or the Integrated Catalog). Listings are scoped to the active sourcebooks, and each one answers whether a source is admitted (`admits`); lookups by name are not scoped, so a character's existing choices always resolve.
_Avoid_: data service, catalog store, content provider

**Book Admission**:
The one rule for whether a record's source is admitted: a record with no source, an `SRD` record, and a record whose book is in the active list (codes compare without case) are admitted. With no book list every book is admitted; an empty list admits no book. Rules ask the Compendium's listings rather than comparing book codes.
_Avoid_: source gate, book whitelist

**Dataset Swapping**:
The runtime cutover to the Integrated Catalog once integration is active. Listings and lookups read the Integrated Catalog, with its SRD-sourced records dropped so no entity appears twice. The SRD Baseline stays loaded as the fallback for a collection the catalog lacks, for a held class the catalog lacks, and as the reference for which races offer a plain form.
_Avoid_: Source merging, database overriding, data overwrite

## Building and rolling

**Creation Flow**:
The ordered sequence of Creation Steps a new Character is built through: Class (with its starting level), Subclass, Race, Subrace, Background, Abilities, Class Choices, ASI/Feats, Spells, Equipment, Details, Review. A step the character does not qualify for is skipped. Creation builds a single class; Multiclassing enters only through the Level-Up Flow.
_Avoid_: Builder panels, wizard, setup screens

**Creation Step**:
One stage of the Creation Flow. A finished step can be revisited; a later step stays locked until the current one is valid. Changing an earlier step releases the later picks it invalidates and marks their steps as needing attention.
_Avoid_: Section, panel, tab

**Level-Up Flow**:
The guided sequence that adds one level to a Character, presenting only the choices that level brings.
_Avoid_: Level-up panel, progression editor

**Edit Build**:
Reopening a finished Character's Creation Flow at one of its steps to change a pick.
_Avoid_: Builder tab, rebuild

**Rolled Abilities**:
The ability-score method that rolls 4d6 and drops the lowest die, six times, and lets the player place the six results on the Ability Scores. Rerolls are unlimited.
_Avoid_: Random stats, dice method

**Roll**:
The outcome of rolling a dice pool with a flat modifier: each die's face and a total. A Roll may keep the higher (advantage) or the lower (disadvantage) of several d20 results. A result that is not kept stays visible, shown greyed out.
_Avoid_: Dice event, throw result

**Roll Expression**:
The text a player types into the dice tray to describe one or more Rolls: dice (3d6, d20, any number of sides), whole numbers, + and -, and the functions a(...) and d(...), which keep the highest or the lowest of several d20s and take nothing else. A comma outside parentheses separates independent Rolls, each with its own total (d20,d20 is two Rolls); a count before a function repeats the whole Roll that way (2a(d20,d20) is a(d20,d20),a(d20,d20); d4+2a(d20,d20) is d4+a(d20,d20),d4+a(d20,d20)). An expression never starts with a sign and holds at least one die.
_Avoid_: Console input, formula, dice notation

**Dice Animation**:
How a Roll plays on screen, a setting with three values. *Off*: no animation. *Tumble*: each die turns in place and stops on the face the generator drew. *Throw*: the dice are thrown across the whole screen and the face that lands on top is the result. Only the six standard dice (d4, d6, d8, d10, d12, d20) and the d100 (a tens die and a units die) are drawn as solids; any other die is shown as a number only.
_Avoid_: 3D dice, real throw, dice physics

**Roll Log**:
The list of Rolls made since the app was opened. It is not saved with the Character.
_Avoid_: Roll history, dice journal

**Cast**:
Using one spell from the sheet: it spends what the spell costs (a spell slot at the spell's level or higher, a pact slot, a Mystic Arcanum, or a use of Innate Magic; a cantrip costs nothing) and makes the spell's Rolls. Casting with a higher slot than the spell's level is upcasting.
_Avoid_: Use spell, fire, trigger

**Concentration**:
The one ongoing effect a Character is concentrating on, shown among its conditions: a spell it Cast, or an effect the player names by hand with no spell. A new one replaces the old, and it ends by hand, on a failed Concentration Save, at 0 hit points, when the Character becomes incapacitated, or on a Long Rest.
_Avoid_: Concentrating condition, sustained spell

**Concentration Save**:
The Constitution saving throw a Character with Concentration makes after taking 2 or more damage at once, against DC 10 or half the damage, whichever is higher.
_Avoid_: Concentration check, con check

**Condition Mode**:
The advantage or disadvantage a Character's active conditions give one kind of Roll (attacks, ability checks including skills and initiative, or one ability's saves). Advantage and disadvantage from different conditions cancel to a plain Roll. The player can override it for a single Roll.
_Avoid_: Auto-advantage, condition modifier

**Exhaustion Level**:
How exhausted a Character is, from 1 to 6. Each level adds its own effect to those of every lower level: disadvantage on ability checks (1), speed halved (2), disadvantage on attacks and saves (3), hit point maximum halved (4), speed 0 (5), death (6). A Long Rest lowers it by 1.
_Avoid_: Exhaustion stack, fatigue

**Automatic Failure**:
A saving throw a condition makes fail without a Roll: Strength and Dexterity saves while the Character is Paralyzed, Petrified, Stunned or Unconscious.
_Avoid_: Auto-fail roll, forced failure

**Incapacitated**:
The condition, and every condition that includes it (Paralyzed, Petrified, Stunned, Unconscious), under which a Character takes no actions or reactions: it can't Cast, and its Concentration ends.
_Avoid_: Disabled, helpless

## Organizing characters

**Folder**:
A named group on Home that holds Characters and other Folders. A Folder sits in at most one parent Folder; none sits inside itself or its own Subfolders, and no two Folders with the same parent share a name, ignoring case. Deleting a Folder moves everything it holds up into its parent; nothing inside is deleted.
_Avoid_: Group, category, campaign, directory

**Subfolder**:
A Folder whose parent is another Folder. It is a relationship, not a different kind of Folder; nesting has no depth limit.
_Avoid_: Child folder, nested group

**Uncategorized**:
The top level of Home, outside every Folder. A Character or Folder there has no parent.
_Avoid_: Root, no folder, unsorted

## Moving characters between devices

**Character Export**:
The JSON file of all a player's Characters and Folders, made for moving them between the player's own devices. It carries no settings, active books, catalog or portraits.
_Avoid_: dump, sync

**Replace**:
The import mode that leaves the device holding exactly the Characters and Folders in the file. What the device held and the file does not is removed; its Settings, active books and catalog are kept.
_Avoid_: Overwrite, restore

**Add**:
The import mode that brings the file's Characters and Folders in beside the device's own. A Character or Folder held on both sides takes the copy with the later `updatedAt`; nothing on the device is deleted.
_Avoid_: Merge, append

**Import Backup**:
The copy of the Characters and Folders kept from just before the latest import, restored by Undo import. One exists at a time: the next import replaces it. Undo import discards the changes made since the import.
