import type { Field, Filter, Tag } from '../../app/types';
import { isFilterStructure } from './FilterBuilder';
/**
 * The tag chips on the Liquids page are shorthand for one "any of" condition in
 * the same filter tree the API and the filter dialog already use, so they
 * combine with everything else and survive reloads and saved views.
 *
 * A filter from a hand-edited link may be malformed. It passes through untouched,
 * stays visible as invalid, and is never quietly widened into showing more.
 */
const isQuick = (c: Filter, fieldId: string) =>
  !c.op && c.fieldId === fieldId && c.operator === 'any' && Array.isArray(c.value);
const parts = (filter?: Filter): Filter[] =>
  !filter ? [] : filter.op === 'and' ? filter.conditions || [] : [filter];
export function quickTags(filter: Filter | undefined, fieldId: string | undefined): string[] {
  if (!fieldId || !isFilterStructure(filter)) return [];
  const found = parts(filter).find((c) => isQuick(c, fieldId));
  return (found?.value as string[] | undefined) || [];
}
export function withoutQuickTags(filter: Filter | undefined, fieldId: string | undefined) {
  if (!fieldId || !isFilterStructure(filter)) return filter;
  const all = parts(filter);
  const rest = all.filter((c) => !isQuick(c, fieldId));
  if (rest.length === all.length) return filter;
  return rest.length ? { op: 'and' as const, conditions: rest } : undefined;
}
export function withQuickTags(
  filter: Filter | undefined,
  fieldId: string | undefined,
  ids: string[],
): Filter | undefined {
  if (filter !== undefined && !isFilterStructure(filter)) return filter;
  const rest = parts(withoutQuickTags(filter, fieldId));
  if (!ids.length || !fieldId) return rest.length ? withoutQuickTags(filter, fieldId) : undefined;
  return { op: 'and', conditions: [...rest, { fieldId, operator: 'any', value: ids }] };
}
export function countConditions(filter?: Filter): number {
  if (!filter) return 0;
  if (!isFilterStructure(filter)) return 1;
  return filter.op ? (filter.conditions || []).reduce((sum, c) => sum + countConditions(c), 0) : 1;
}
/**
 * A link may still name a tag deleted since. Its condition would show nothing, with no chip to
 * remove on the quick tag field, so the id goes. Only tag fields whose tags are loaded count; a
 * malformed filter stays untouched as above. The same object comes back if nothing changed.
 */
export function withoutUnknownTags(
  filter: Filter | undefined,
  tags: Tag[],
  fields: Field[],
): Filter | undefined {
  if (!isFilterStructure(filter)) return filter;
  const known = new Set(fields.filter((f) => f.type === 'tags' && !f.archived).map((f) => f.id));
  const clean = (node: Filter): Filter | undefined => {
    if (node.op) {
      const conditions = node.conditions || [];
      const kept = conditions.map(clean);
      if (kept.every((c, i) => c === conditions[i])) return node;
      const rest = kept.filter((c) => c !== undefined);
      return rest.length ? { ...node, conditions: rest } : undefined;
    }
    if (
      !known.has(node.fieldId as string) ||
      !['any', 'all', 'none'].includes(node.operator as string) ||
      !Array.isArray(node.value)
    )
      return node;
    const ids = node.value as string[];
    const value = ids.filter((id) => tags.some((t) => t.id === id && t.fieldId === node.fieldId));
    if (value.length === ids.length) return node;
    return value.length ? { ...node, value } : undefined;
  };
  return clean(filter);
}

/*
 * Facets: the filter drawer's simple choices. Each one is a plain condition joined with AND
 * to the rest, in the same filter JSON as before, so links, saved views and the API stay as
 * they are. A condition that matches no facet stays an own condition ("Eigene Bedingungen").
 */

/** Fields the drawer offers as facets. Only filterable fields, as in the condition builder. */
export interface FacetFields {
  /** The quick tag field: the first tag field. */
  tags?: Field;
  /** Choice fields: one check box per option, "any of". */
  selects: Field[];
  /** Rating fields: "at least n stars". */
  ratings: Field[];
  /** Number fields: a range "from … to". */
  numbers: Field[];
}
export interface Facets {
  tags: string[];
  options: Record<string, string[]>;
  ratings: Record<string, number>;
  /** Canonical number strings, as the API stores them. */
  ranges: Record<string, { min?: string; max?: string }>;
}
export const noFacets = (): Facets => ({ tags: [], options: {}, ratings: {}, ranges: {} });

export function facetFields(fields: Field[]): FacetFields {
  const active = fields.filter((f) => !f.archived);
  const filterable = active.filter((f) => f.config.filterable);
  return {
    tags: active.find((f) => f.type === 'tags'),
    selects: filterable.filter((f) => f.type === 'select'),
    ratings: filterable.filter((f) => f.type === 'rating'),
    numbers: filterable.filter((f) => f.type === 'number'),
  };
}

const isNumberString = (v: unknown): v is string =>
  typeof v === 'string' && /^-?\d+(?:\.\d+)?$/.test(v);

/** Takes the facet conditions out of a filter; the rest stays as it was. */
export function splitFacets(
  filter: Filter | undefined,
  ff: FacetFields,
): { facets: Facets; custom: Filter | undefined } {
  const facets = noFacets();
  if (!filter || !isFilterStructure(filter)) return { facets, custom: filter };
  const all = parts(filter);
  const rest: Filter[] = [];
  for (const c of all) {
    if (c.op) {
      rest.push(c);
      continue;
    }
    const id = c.fieldId || '';
    if (ff.tags && id === ff.tags.id && isQuick(c, id) && !facets.tags.length) {
      facets.tags = c.value as string[];
      continue;
    }
    if (
      ff.selects.some((f) => f.id === id) &&
      c.operator === 'any' &&
      Array.isArray(c.value) &&
      c.value.length &&
      !facets.options[id]
    ) {
      facets.options[id] = c.value as string[];
      continue;
    }
    const rating = ff.ratings.find((f) => f.id === id);
    if (
      rating &&
      c.operator === 'gte' &&
      Number.isInteger(c.value) &&
      (c.value as number) >= 1 &&
      (c.value as number) <= (rating.config.stars || 5) &&
      !facets.ratings[id]
    ) {
      facets.ratings[id] = c.value as number;
      continue;
    }
    if (ff.numbers.some((f) => f.id === id)) {
      const range = facets.ranges[id] || {};
      if (c.operator === 'between' && isNumberString(c.value) && isNumberString(c.value2)) {
        if (range.min === undefined && range.max === undefined) {
          facets.ranges[id] = { min: c.value, max: c.value2 };
          continue;
        }
      } else if (c.operator === 'gte' && isNumberString(c.value) && range.min === undefined) {
        facets.ranges[id] = { ...range, min: c.value };
        continue;
      } else if (c.operator === 'lte' && isNumberString(c.value) && range.max === undefined) {
        facets.ranges[id] = { ...range, max: c.value };
        continue;
      }
    }
    rest.push(c);
  }
  if (rest.length === all.length) return { facets, custom: filter };
  return { facets, custom: rest.length ? { op: 'and', conditions: rest } : undefined };
}

/** The facet conditions in a fixed order: choices, ratings, ranges, quick tags last. */
function facetConditions(facets: Facets, ff: FacetFields): Filter[] {
  const out: Filter[] = [];
  for (const f of ff.selects)
    if (facets.options[f.id]?.length)
      out.push({ fieldId: f.id, operator: 'any', value: facets.options[f.id] });
  for (const f of ff.ratings)
    if (facets.ratings[f.id]) out.push({ fieldId: f.id, operator: 'gte', value: facets.ratings[f.id] });
  for (const f of ff.numbers) {
    const { min, max } = facets.ranges[f.id] || {};
    if (min !== undefined && max !== undefined)
      out.push({ fieldId: f.id, operator: 'between', value: min, value2: max });
    else if (min !== undefined) out.push({ fieldId: f.id, operator: 'gte', value: min });
    else if (max !== undefined) out.push({ fieldId: f.id, operator: 'lte', value: max });
  }
  if (ff.tags && facets.tags.length)
    out.push({ fieldId: ff.tags.id, operator: 'any', value: facets.tags });
  return out;
}

/** Joins own conditions and facets with AND. Without facets the own filter comes back as is. */
export function joinFacets(
  custom: Filter | undefined,
  facets: Facets,
  ff: FacetFields,
): Filter | undefined {
  if (custom !== undefined && !isFilterStructure(custom)) return custom;
  const extra = facetConditions(facets, ff);
  if (!extra.length) return custom && parts(custom).length ? custom : undefined;
  return { op: 'and', conditions: [...parts(custom), ...extra] };
}

export function facetCount(facets: Facets): number {
  return (
    facets.tags.length +
    Object.values(facets.options).reduce((n, ids) => n + ids.length, 0) +
    Object.values(facets.ratings).filter(Boolean).length +
    Object.values(facets.ranges).filter((r) => r.min !== undefined || r.max !== undefined).length
  );
}

/** Leaf conditions in a filter, against the API's limit of 20. */
export const MAX_CONDITIONS = 20;
