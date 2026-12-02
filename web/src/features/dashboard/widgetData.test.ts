import { describe, expect, it } from 'vitest';
import type { Field, Segment, Widget } from '../../app/types';
import {
  NONE_COLOR,
  REST_COLOR,
  bands,
  collectionUrl,
  donutParts,
  justBelow,
  listLink,
  move,
  relativeDays,
  withCondition,
} from './widgetData';

const field = (type: string, extra: Partial<Field['config']> = {}): Field => ({
  id: 'f',
  label: 'Status',
  type: type as Field['type'],
  position: 0,
  version: 1,
  required: false,
  archived: false,
  visibility: { form: true, detail: true, list: true, grid: true },
  config: extra,
});
const seg = (id: string, count: number, extra: Partial<Segment> = {}): Segment => ({
  id,
  label: extra.label ?? id,
  count,
  ...extra,
});
const options = 'abcdefgh'.split('').map((id) => ({ id, label: id.toUpperCase() }));

describe('donut parts', () => {
  it('colours an option by its position in the field, never by its rank', () => {
    const select = field('select', { options });
    const before = donutParts([seg('c', 5), seg('a', 3), seg('b', 1)], select);
    const after = donutParts([seg('b', 9), seg('c', 2), seg('a', 1)], select);
    const colour = (parts: typeof before, key: string) => parts.find((p) => p.key === key)!.color;
    for (const key of ['a', 'b', 'c']) expect(colour(after, key)).toBe(colour(before, key));
    expect(colour(before, 'a')).toBe('var(--series-1)');
    expect(colour(before, 'c')).toBe('var(--series-3)');
    // The legend follows the field's order, not the counts.
    expect(after.map((p) => p.key)).toEqual(['a', 'b', 'c']);
  });

  it('folds everything from the sixth part into a neutral "Weitere"', () => {
    const select = field('select', { options });
    const parts = donutParts(
      [seg('a', 9), seg('b', 8), seg('c', 7), seg('d', 6), seg('e', 5), seg('f', 4), seg('g', 3), seg('other', 2)],
      select,
    );
    expect(parts).toHaveLength(6);
    expect(parts.at(-1)).toMatchObject({ key: 'other', label: 'Weitere', value: 4 + 3 + 2, color: REST_COLOR });
    expect(parts.at(-1)!.condition).toBeUndefined();
    expect(new Set(parts.map((p) => p.color)).size).toBe(6);
  });

  it('keeps six parts when there are exactly six', () => {
    const parts = donutParts('abcdef'.split('').map((id, i) => seg(id, 10 - i)), field('select', { options }));
    expect(parts.map((p) => p.key)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(parts.some((p) => p.key === 'other')).toBe(false);
  });

  it('gives options beyond the series a free colour, without repeating one', () => {
    const parts = donutParts([seg('h', 5), seg('g', 4), seg('a', 1)], field('select', { options }));
    expect(parts.map((p) => p.color)).toEqual(['var(--series-1)', 'var(--series-2)', 'var(--series-3)']);
  });

  it('uses the palette colour of a tag and links each part to the filtered collection', () => {
    const parts = donutParts(
      [seg('t1', 3, { label: 'Frucht', paletteId: 'orange' }), seg('none', 2)],
      field('tags'),
    );
    expect(parts[0].color).toContain('color-mix');
    expect(parts[0].condition).toEqual({ fieldId: 'f', operator: 'any', value: ['t1'] });
    expect(parts[1]).toMatchObject({ label: 'Ohne Angabe', color: NONE_COLOR, condition: { fieldId: 'f', operator: 'empty' } });
  });

  it('orders Ja before Nein and star values by value', () => {
    expect(donutParts([seg('0', 5, { label: 'Nein' }), seg('1', 1, { label: 'Ja' })], field('boolean')).map((p) => p.label)).toEqual(['Ja', 'Nein']);
    const stars = donutParts([seg('5', 4), seg('2', 9)], field('rating'));
    expect(stars.map((p) => [p.key, p.color])).toEqual([
      ['2', 'var(--series-2)'],
      ['5', 'var(--series-5)'],
    ]);
    expect(stars[0].condition).toEqual({ fieldId: 'f', operator: 'eq', value: 2 });
  });

  it('leaves free text unlinked, since its parts ignore case', () => {
    expect(donutParts([seg('nordwind', 2, { label: 'Nordwind' })], field('text'))[0].condition).toBeUndefined();
  });
});

describe('links into the collection', () => {
  it('uses the collection URL format', () => {
    expect(collectionUrl({})).toBe('/liquids');
    expect(collectionUrl({ favorite: true })).toBe('/liquids?favorite=true');
    const url = new URL('http://x' + collectionUrl({ filters: { op: 'and', conditions: [] }, sort: 'shelf', direction: 'asc' }));
    expect(url.searchParams.get('sort')).toBe('shelf');
    expect(url.searchParams.get('direction')).toBe('asc');
    expect(JSON.parse(url.searchParams.get('filters')!)).toEqual({ op: 'and', conditions: [] });
  });

  it('adds a condition to an AND filter and wraps an OR filter', () => {
    const c = { fieldId: 't', operator: 'any', value: ['x'] };
    expect(withCondition(undefined, c)).toEqual({ op: 'and', conditions: [c] });
    const and = { op: 'and' as const, conditions: [{ fieldId: 'a', operator: 'notEmpty' }] };
    expect(withCondition(and, c).conditions).toHaveLength(2);
    const or = { op: 'or' as const, conditions: [{ fieldId: 'a', operator: 'notEmpty' }] };
    expect(withCondition(or, c)).toEqual({ op: 'and', conditions: [or, c] });
  });

  it('turns "below" into "at most" one step under the threshold', () => {
    expect(justBelow('3.0', 1)).toBe('2.9');
    expect(justBelow('3', 0)).toBe('2');
    expect(justBelow('0.0', 1)).toBe('-0.1');
    expect(justBelow('10', 2)).toBe('9.99');
  });

  it('opens "Alle" with the widget filter and order', () => {
    const w = (p: Partial<Widget>): Widget => ({ id: 'w', type: 'recent', title: '', size: 'wide', ...p });
    expect(listLink(w({}))).toBe('/liquids?sort=createdAt&direction=desc');
    expect(listLink(w({ type: 'expiring' }))).toBe('/liquids?sort=shelf&direction=asc');
    const low = new URL('http://x' + listLink(w({ type: 'low', threshold: '5.0' }), field('number', { scale: 1 })));
    expect(JSON.parse(low.searchParams.get('filters')!).conditions[0]).toEqual({ fieldId: 'f', operator: 'lte', value: '4.9' });
    expect(low.searchParams.get('sort')).toBe('field:f');
    expect(listLink(w({ type: 'tags' }))).toBeUndefined();
  });
});

it('groups consecutive key figures into bands of six, never while customising', () => {
  const ws = ['count', 'favorites', 'recent', 'sum', 'average', 'expired', 'count', 'count', 'count', 'favorites'].map(
    (type, i) => ({ id: String(i), type, title: '', size: 'small' }) as Widget,
  );
  expect(bands(ws, false).map((b) => [b.band, b.items.length])).toEqual([
    [true, 2],
    [false, 1],
    [true, 6],
    [true, 1],
  ]);
  expect(bands(ws, true).every((b) => !b.band && b.items.length === 1)).toBe(true);
});

it('moves an item within the list', () => {
  expect(move(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
  expect(move(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
});

it('names dates relative to today', () => {
  const today = new Date(2026, 11, 2);
  expect(relativeDays('2026-12-02', today)).toBe('heute');
  expect(relativeDays('2026-11-02', today)).toBe('vor 30 Tagen');
  expect(relativeDays('2025-12-02', today)).toBe('letztes Jahr');
});
