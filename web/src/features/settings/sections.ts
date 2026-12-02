/** The settings sections, in three groups (DESIGN_SYSTEM.md, "Einstellungen"). */
export type SectionId =
  | 'fields'
  | 'tags'
  | 'shelf'
  | 'roles'
  | 'profile'
  | 'export'
  | 'trash'
  | 'backup'
  | 'system';

export interface Section {
  id: SectionId;
  label: string;
  icon: string;
  text: string;
}

export const SECTION_GROUPS: { group: string; items: Section[] }[] = [
  {
    group: 'Sammlung',
    items: [
      { id: 'fields', label: 'Felder', icon: 'fields', text: 'Welche Angaben ein Liquid hat und wo sie erscheinen.' },
      { id: 'tags', label: 'Tags', icon: 'tag', text: 'Geschmacksrichtungen und ihre Farben.' },
      { id: 'shelf', label: 'Haltbarkeit', icon: 'clock', text: 'Wie lange ein Liquid ab dem Kauf haltbar ist.' },
      { id: 'roles', label: 'Zuordnungen', icon: 'layers', text: 'Welche Felder Bild, Bewertung und Flaschenfarbe liefern.' },
    ],
  },
  {
    group: 'Konto',
    items: [{ id: 'profile', label: 'Profil und Passwort', icon: 'user', text: 'Anzeigename, Zeitzone und Anmeldung.' }],
  },
  {
    group: 'Daten',
    items: [
      { id: 'export', label: 'Export und Import', icon: 'download', text: 'Die Sammlung als ZIP sichern oder übernehmen.' },
      { id: 'trash', label: 'Papierkorb', icon: 'trash', text: 'Gelöschte Liquids, 30 Tage wiederherstellbar.' },
      { id: 'backup', label: 'Sicherung', icon: 'shield', text: 'Die ganze Instanz sichern und wiederherstellen.' },
      { id: 'system', label: 'System', icon: 'database', text: 'Version und Zustand des Servers.' },
    ],
  },
];

export const SECTIONS = SECTION_GROUPS.flatMap((g) => g.items);

/** Ids of 0.4.1 that now have another name; their bookmarks keep working. */
export const SECTION_ALIASES: Record<string, SectionId> = { data: 'export' };

export const sectionUrl = (id: SectionId) => '/settings?section=' + id;

/**
 * What `?section=` asks for: nothing (the index on a phone, the first section elsewhere),
 * a known section, or an unknown one. `canonical` is set when an old id should be replaced.
 */
export function readSection(query: string): {
  section?: Section;
  unknown: boolean;
  canonical?: string;
} {
  const raw = new URLSearchParams(query).get('section');
  if (!raw) return { unknown: false };
  const alias = Object.hasOwn(SECTION_ALIASES, raw) ? SECTION_ALIASES[raw] : undefined;
  const section = SECTIONS.find((s) => s.id === (alias ?? raw));
  return { section, unknown: !section, canonical: alias && sectionUrl(alias) };
}
