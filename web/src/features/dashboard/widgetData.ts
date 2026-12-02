/*
 * Pure rules of the overview: widget catalogue, figure bands, links into the collection and
 * the parts of a donut. Kept apart from the components so the dataviz rules are testable.
 */
import type { Field, Filter, Segment, Widget, WidgetType } from '../../app/types';
import { paletteColor } from '../../components/PalettePicker';
import { countConditions } from '../liquids/filters';

export const MAX_WIDGETS = 30;

export const WIDGET_TITLES: Record<WidgetType, string> = {
  count: 'Anzahl Liquids',
  favorites: 'Favoriten',
  average: 'Durchschnittsbewertung',
  expired: 'Abgelaufen',
  expiring: 'Läuft bald ab',
  sum: 'Summe',
  recent: 'Zuletzt hinzugefügt',
  low: 'Unter Grenzwert',
  tags: 'Tag-Verteilung',
  donut: 'Kreisdiagramm',
  ratings: 'Bewertungsverteilung',
  shelfStatus: 'Haltbarkeit im Überblick',
  timeline: 'Pro Monat',
  top: 'Bestbewertet',
  dates: 'Datumsliste',
};

/** Key figures: outside the customise mode, neighbours form one band. */
export const STAT_TYPES: WidgetType[] = ['count', 'favorites', 'average', 'expired', 'sum'];
export const isStat = (type: WidgetType) => STAT_TYPES.includes(type);

export const TYPE_GROUPS: [string, WidgetType[]][] = [
  ['Kennzahlen', ['count', 'favorites', 'average', 'expired', 'sum']],
  ['Listen', ['recent', 'expiring', 'dates', 'top', 'low']],
  ['Diagramme', ['tags', 'donut', 'ratings', 'timeline', 'shelfStatus']],
];

/** Field types a widget can refer to; types without an entry need no field. */
export const FIELD_TYPES: Partial<Record<WidgetType, string[]>> = {
  sum: ['number'],
  average: ['rating'],
  low: ['number'],
  tags: ['tags'],
  dates: ['date'],
  donut: ['tags', 'select', 'text', 'rating', 'boolean'],
  ratings: ['rating'],
  timeline: ['date'],
  top: ['rating', 'number'],
};

/** Widgets with an entry count ("Einträge", 1 to 10). */
export const LIMITED_TYPES: WidgetType[] = ['recent', 'low', 'tags', 'dates', 'expiring', 'donut', 'top'];

export const SIZE_OPTIONS: { value: Widget['size']; label: string }[] = [
  { value: 'small', label: 'Schmal' },
  { value: 'medium', label: 'Mittel' },
  { value: 'wide', label: 'Breit' },
];

export const titleOf = (w: Widget) => (w.title || '').trim() || WIDGET_TITLES[w.type];

/** Outside the customise mode, consecutive key figures form one band of at most six. */
export function bands(list: Widget[], editing: boolean) {
  const out: { band: boolean; items: { w: Widget; i: number }[] }[] = [];
  list.forEach((w, i) => {
    const stat = !editing && isStat(w.type);
    const last = out.at(-1);
    if (stat && last?.band && last.items.length < 6) last.items.push({ w, i });
    else out.push({ band: stat, items: [{ w, i }] });
  });
  return out;
}

export function move<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, item);
  return next;
}

/* ---------------- Links into the collection (existing URL formats) ---------------- */

/** A widget's own filter, or nothing when it has no condition. */
export const ownFilter = (filter?: Filter) => (filter && countConditions(filter) ? filter : undefined);

/** Narrows a filter by one more condition without changing what the filter already means. */
export function withCondition(filter: Filter | undefined, condition: Filter): Filter {
  if (!filter) return { op: 'and', conditions: [condition] };
  if (filter.op === 'and' && (filter.conditions?.length ?? 0) < 20)
    return { ...filter, conditions: [...(filter.conditions ?? []), condition] };
  return { op: 'and', conditions: [filter, condition] };
}

export function collectionUrl(p: {
  filters?: Filter;
  favorite?: boolean;
  sort?: string;
  direction?: 'asc' | 'desc';
}) {
  const q = new URLSearchParams();
  if (p.favorite) q.set('favorite', 'true');
  if (p.sort) {
    q.set('sort', p.sort);
    q.set('direction', p.direction ?? 'desc');
  }
  if (p.filters) q.set('filters', JSON.stringify(p.filters));
  const s = q.toString();
  return '/liquids' + (s ? '?' + s : '');
}

const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shiftDay = (days: number, from = new Date()) => {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  d.setDate(d.getDate() + days);
  return isoDay(d);
};

/**
 * The largest value below `threshold` at the field's scale: numbers are fixed-point, so
 * "less than 3,0" is exactly "at most 2,9". The filter grammar only knows "Höchstens".
 */
export function justBelow(threshold: string, scale = 0): string | undefined {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(threshold.trim());
  if (!m) return undefined;
  const units = BigInt(m[2] + (m[3] ?? '').padEnd(scale, '0').slice(0, scale)) * (m[1] ? -1n : 1n) - 1n;
  const negative = units < 0n;
  const digits = (negative ? -units : units).toString().padStart(scale + 1, '0');
  const int = digits.slice(0, digits.length - scale);
  const frac = scale ? '.' + digits.slice(digits.length - scale) : '';
  return (negative ? '-' : '') + int + frac;
}

/** "Alle" in a list widget: the collection with the same filter, in the widget's order. */
export function listLink(w: Widget, field?: Field): string | undefined {
  const filters = ownFilter(w.filters);
  switch (w.type) {
    case 'recent':
      return collectionUrl({ filters, sort: 'createdAt', direction: 'desc' });
    case 'expiring':
      return collectionUrl({ filters, sort: 'shelf', direction: 'asc' });
    case 'top':
      return field && collectionUrl({ filters, sort: 'field:' + field.id, direction: 'desc' });
    case 'dates': {
      if (!field) return undefined;
      const window: Filter =
        w.window === 'past'
          ? { fieldId: field.id, operator: 'before', value: shiftDay(1) }
          : w.window === 'upcoming'
            ? { fieldId: field.id, operator: 'after', value: shiftDay(-1) }
            : { fieldId: field.id, operator: 'between', value: w.from, value2: w.to };
      return collectionUrl({
        filters: withCondition(filters, window),
        sort: 'field:' + field.id,
        direction: w.window === 'past' ? 'desc' : 'asc',
      });
    }
    case 'low': {
      if (!field || !w.threshold) return undefined;
      const limit = w.inclusive ? w.threshold : justBelow(w.threshold, field.config.scale ?? 0);
      return collectionUrl({
        filters: limit ? withCondition(filters, { fieldId: field.id, operator: 'lte', value: limit }) : filters,
        sort: 'field:' + field.id,
        direction: 'asc',
      });
    }
    default:
      return undefined;
  }
}

export const tagCondition = (fieldId: string | undefined, tagId: string): Filter => ({
  fieldId,
  operator: 'any',
  value: [tagId],
});

/* ---------------- Donut parts ---------------- */

export interface Part {
  key: string;
  label: string;
  value: number;
  color: string;
  /** The collection narrowed to this part, when the filter grammar can say it. */
  condition?: Filter;
}

/** Tag and option colours are pastels; like tag bars they are deepened on light surfaces. */
export const tagTone = (paletteId: string) =>
  `color-mix(in oklab, ${paletteColor(paletteId)} var(--tag-bar), var(--text))`;
export const REST_COLOR = 'var(--text-muted)';
export const NONE_COLOR = 'var(--text-disabled)';
const SERIES = 6;

/**
 * The parts of a donut. Colours follow the entity, never its rank: a tag or option keeps its
 * palette colour, otherwise the option's position, the star value or Ja/Nein picks the series
 * colour, so a part keeps its colour when the counts change. A donut shows at most six parts:
 * with more, everything from the sixth on folds into "Weitere" in a neutral colour.
 * Liquids without a value come last as "Ohne Angabe".
 */
export function donutParts(segments: Segment[], field?: Field): Part[] {
  const real = segments.filter((s) => s.id !== 'other' && s.id !== 'none' && s.count > 0);
  let rest = segments.find((s) => s.id === 'other')?.count ?? 0;
  const none = segments.find((s) => s.id === 'none')?.count ?? 0;
  let kept = real;
  if (real.length + (rest ? 1 : 0) > SERIES) {
    // The server sends the largest first; the smallest fold.
    kept = real.slice(0, SERIES - 1);
    rest += real.slice(SERIES - 1).reduce((n, s) => n + s.count, 0);
  }
  const type = field?.type;
  const options = field?.config.options ?? [];
  const position = (s: Segment) => {
    const i =
      type === 'select'
        ? options.findIndex((o) => o.id === s.id)
        : type === 'rating'
          ? Number(s.id) - 1
          : type === 'boolean'
            ? s.id === '1'
              ? 0
              : 1
            : -1;
    return i >= 0 ? i : Number.MAX_SAFE_INTEGER;
  };
  // Fixed order of the entity; free text and tags alphabetically.
  const ordered = [...kept].sort(
    (a, b) => position(a) - position(b) || a.label.localeCompare(b.label, 'de'),
  );
  const taken = new Set<number>();
  for (const s of ordered) if (!s.paletteId && position(s) < SERIES) taken.add(position(s));
  const free = () => {
    for (let i = 0; i < SERIES; i++)
      if (!taken.has(i)) {
        taken.add(i);
        return i;
      }
    return SERIES - 1;
  };
  const condition = (s: Segment): Filter | undefined => {
    if (!field) return undefined;
    if (type === 'tags') return tagCondition(field.id, s.id);
    if (type === 'select') return { fieldId: field.id, operator: 'eq', value: s.id };
    if (type === 'rating') return { fieldId: field.id, operator: 'eq', value: Number(s.id) };
    if (type === 'boolean') return { fieldId: field.id, operator: 'eq', value: s.id === '1' };
    // Free text groups ignore case; an exact filter would miss some of the part.
    return undefined;
  };
  const parts: Part[] = ordered.map((s) => ({
    key: s.id,
    label: s.label,
    value: s.count,
    color: s.paletteId
      ? tagTone(s.paletteId)
      : `var(--series-${(position(s) < SERIES ? position(s) : free()) + 1})`,
    condition: condition(s),
  }));
  if (rest) parts.push({ key: 'other', label: 'Weitere', value: rest, color: REST_COLOR });
  if (none)
    parts.push({
      key: 'none',
      label: 'Ohne Angabe',
      value: none,
      color: NONE_COLOR,
      condition: field ? { fieldId: field.id, operator: 'empty' } : undefined,
    });
  return parts;
}

/* ---------------- Dates and numbers ---------------- */

const localDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

/** "vor 30 Tagen", "heute", "in 2 Monaten": relative to today, for lists. */
export function relativeDays(iso: string, today = new Date()) {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((localDate(iso).getTime() - start.getTime()) / 86400000);
  const rtf = new Intl.RelativeTimeFormat('de-DE', { numeric: 'auto' });
  const abs = Math.abs(days);
  if (abs < 31) return rtf.format(days, 'day');
  if (abs < 365) return rtf.format(Math.round(days / 30.4), 'month');
  return rtf.format(Math.round(days / 365.25), 'year');
}

/** "Jan", "Feb" … from a "YYYY-MM" key; January also names its year. */
export function monthLabel(key: string, withYear = false) {
  const d = localDate(key + '-01');
  const month = new Intl.DateTimeFormat('de-DE', { month: 'short' }).format(d).replace('.', '');
  return withYear ? `${month} ${String(d.getFullYear()).slice(2)}` : month;
}

export const formatFixed = (n: number, digits = 1) =>
  new Intl.NumberFormat('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
