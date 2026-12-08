export interface RaceLoreSection {
  title: string;
  content: string;
}

export interface RaceLoreSource {
  description: string | null | undefined;
  traits: { name: string; description: string }[];
}

/**
 * The lore sections of a race. The description is the primary text: each line-start "### " heading begins a
 * section, and text before the first heading is an Overview. A trait is appended only when no section has its name.
 */
export function raceLoreSections(race: RaceLoreSource): RaceLoreSection[] {
  const sections: RaceLoreSection[] = [];
  let title: string | null = null;
  let body: string[] = [];

  const flush = () => {
    const content = body.join("\n").trim();
    if (!content) return;
    sections.push({ title: title ?? "Overview", content });
  };

  for (const line of (race.description ?? "").split("\n")) {
    const heading = line.match(/^### (.+)$/)?.[1].trim();
    if (heading) {
      flush();
      title = heading;
      body = [];
    } else {
      body.push(line);
    }
  }
  flush();

  for (const trait of race.traits) {
    const name = trait.name.trim();
    const content = trait.description.trim();
    if (!name || !content) continue;
    if (sections.some((s) => s.title === name)) continue;
    sections.push({ title: name, content });
  }

  return sections;
}

export type LoreIconName =
  | "hourglass-outline"
  | "body-outline"
  | "compass-outline"
  | "chatbubble-ellipses-outline"
  | "information-circle-outline";

/** The Ionicons name for a lore section's icon, chosen from its title. */
export function loreIconName(title: string): LoreIconName {
  const lower = title.toLowerCase();
  if (/\bage\b/.test(lower)) return "hourglass-outline";
  if (lower.includes("size")) return "body-outline";
  if (lower.includes("align")) return "compass-outline";
  if (lower.includes("lang")) return "chatbubble-ellipses-outline";
  return "information-circle-outline";
}
