import type { Filter, SavedView } from '../../app/types';
/**
 * The whole collection state lives in the URL, in the format of 0.4.1, so bookmarks and
 * links from the overview keep opening the same view. `liquid` (an open detail) and `new`
 * (the editor for a new liquid) ride along and are not part of the view.
 */
export interface ViewState {
  view: 'grid' | 'list';
  search: string;
  favorite: boolean;
  sort: string;
  direction: string;
  page: number;
  pageSize: number;
  filters?: Filter;
}
export function readView(query: string): ViewState {
  const p = new URLSearchParams(query);
  let filters: Filter | undefined;
  try {
    filters = JSON.parse(p.get('filters') || 'null') || undefined;
  } catch {
    /* Invalid external URL is not sent as a query. */
  }
  return {
    view: p.get('view') === 'list' ? 'list' : 'grid',
    search: p.get('search') || '',
    favorite: p.get('favorite') === 'true',
    sort: p.get('sort') || 'createdAt',
    direction: p.get('direction') === 'asc' ? 'asc' : 'desc',
    page: Math.max(1, Math.min(1000000, Number(p.get('page')) || 1)),
    pageSize: [24, 48, 96].includes(Number(p.get('pageSize'))) ? Number(p.get('pageSize')) : 24,
    filters,
  };
}
export function writeView(s: ViewState): string {
  const p = new URLSearchParams({
    view: s.view,
    search: s.search,
    favorite: String(s.favorite),
    sort: s.sort,
    direction: s.direction,
    page: String(s.page),
    pageSize: String(s.pageSize),
  });
  if (s.filters) p.set('filters', JSON.stringify(s.filters));
  return '?' + p.toString();
}

/** A query without the given parameters, "" when nothing is left. */
export function withoutParams(query: string, keys: string[]): string {
  const p = new URLSearchParams(query);
  for (const k of keys) p.delete(k);
  const s = p.toString();
  return s ? '?' + s : '';
}

/** The parameters of a query that are not part of the view (detail, new liquid). */
export function extraParams(query: string): [string, string][] {
  const p = new URLSearchParams(query);
  return (['liquid', 'new'] as const).flatMap((k) => (p.has(k) ? [[k, p.get(k)!]] : [])) as [
    string,
    string,
  ][];
}

/** The part of the view a saved view stores. */
export const viewOf = (v: ViewState | SavedView) => ({
  search: v.search || '',
  favorite: !!v.favorite,
  filters: v.filters,
  sort: v.sort || 'createdAt',
  direction: v.direction === 'asc' ? 'asc' : 'desc',
});
/** JSON with sorted keys: the server stores a filter in its own key order. */
const stable = (v: unknown): string =>
  Array.isArray(v)
    ? '[' + v.map(stable).join(',') + ']'
    : v && typeof v === 'object'
      ? '{' +
        Object.keys(v)
          .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
          .sort()
          .map((k) => JSON.stringify(k) + ':' + stable((v as Record<string, unknown>)[k]))
          .join(',') +
        '}'
      : JSON.stringify(v ?? null);
/** A saved view is the current one when search, favourites, filters and sorting match. */
export const sameView = (a: ViewState | SavedView, b: ViewState | SavedView) =>
  stable(viewOf(a)) === stable(viewOf(b));

const VIEW_KEY = 'puffolio-collection-view';
/**
 * The display this browser chose last. Without a choice the collection opens as the list.
 * The server preference of 0.4.1 is still written, but it defaulted to the grid and cannot
 * tell a choice from that default.
 */
export function storedView(): 'grid' | 'list' {
  try {
    return localStorage.getItem(VIEW_KEY) === 'grid' ? 'grid' : 'list';
  } catch {
    return 'list';
  }
}
export function storeView(view: 'grid' | 'list') {
  try {
    localStorage.setItem(VIEW_KEY, view);
  } catch {
    /* Private mode: the choice lasts for this page view. */
  }
}

const DENSITY_KEY = 'puffolio-collection-density';
/** Compact table rows: a display convenience of this browser (the API has no such setting). */
export function storedCompact(): boolean {
  try {
    return localStorage.getItem(DENSITY_KEY) === 'compact';
  } catch {
    return false;
  }
}
export function storeCompact(compact: boolean) {
  try {
    localStorage.setItem(DENSITY_KEY, compact ? 'compact' : 'comfortable');
  } catch {
    /* Private mode: the choice lasts for this page view. */
  }
}
