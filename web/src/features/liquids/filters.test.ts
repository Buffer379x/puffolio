import { describe, expect, it } from 'vitest';
import type { Field, Tag } from '../../app/types';
import {
  countConditions,
  facetCount,
  facetFields,
  joinFacets,
  splitFacets,
  quickTags,
  withQuickTags,
  withoutQuickTags,
  withoutUnknownTags,
} from './filters';
const other = { fieldId: 'rating', operator: 'gte', value: 4 };
describe('Tag-Schnellfilter', () => {
  it('fügt sich als Bedingung neben vorhandene Filter ein und lässt sich wieder entfernen', () => {
    const on = withQuickTags(other, 'tags', ['a', 'b']);
    expect(on).toEqual({
      op: 'and',
      conditions: [other, { fieldId: 'tags', operator: 'any', value: ['a', 'b'] }],
    });
    expect(quickTags(on, 'tags')).toEqual(['a', 'b']);
    expect(countConditions(withoutQuickTags(on, 'tags'))).toBe(1);
    expect(withQuickTags(on, 'tags', [])).toEqual({ op: 'and', conditions: [other] });
    expect(withQuickTags(undefined, 'tags', [])).toBeUndefined();
  });
  it('lässt ODER-Gruppen unverändert und verknüpft sie mit UND', () => {
    const group = { op: 'or' as const, conditions: [other, other] };
    expect(withoutQuickTags(group, 'tags')).toBe(group);
    expect(withQuickTags(group, 'tags', ['a'])).toEqual({
      op: 'and',
      conditions: [group, { fieldId: 'tags', operator: 'any', value: ['a'] }],
    });
  });
  it.each([true, { op: 'and', conditions: {} }, { op: 'and', conditions: [null] }, [other]])(
    'erweitert einen ungültigen Link-Filter %j nicht stillschweigend',
    (broken) => {
      const filter = broken as never;
      expect(quickTags(filter, 'tags')).toEqual([]);
      expect(withoutQuickTags(filter, 'tags')).toBe(broken);
      expect(withQuickTags(filter, 'tags', ['a'])).toBe(broken);
      expect(countConditions(filter)).toBe(1);
    },
  );
});
describe('Gelöschte Tags im Link-Filter', () => {
  const fields = [
    { id: 'tags', type: 'tags', archived: false },
    { id: 'old', type: 'tags', archived: true },
    { id: 'status', type: 'select', archived: false },
  ] as Field[];
  const tags = [{ id: 'a', fieldId: 'tags' }] as Tag[];
  const clean = (filter: never) => withoutUnknownTags(filter, tags, fields);
  const on = (value: string[], operator = 'any', fieldId = 'tags') => ({
    fieldId,
    operator,
    value,
  });
  it.each(['any', 'all', 'none'])('nimmt die gelöschte ID aus „%s“', (operator) => {
    expect(clean(on(['a', 'gone'], operator) as never)).toEqual(on(['a'], operator));
  });
  it('entfernt eine leere Bedingung und eine leere Gruppe', () => {
    expect(clean(on(['gone']) as never)).toBeUndefined();
    expect(clean({ op: 'and', conditions: [on(['gone'])] } as never)).toBeUndefined();
    expect(clean({ op: 'and', conditions: [other, on(['gone'])] } as never)).toEqual({
      op: 'and',
      conditions: [other],
    });
    expect(
      clean({ op: 'and', conditions: [{ op: 'or', conditions: [on(['gone']), other] }] } as never),
    ).toEqual({ op: 'and', conditions: [{ op: 'or', conditions: [other] }] });
  });
  it.each([
    ['bekannte Tags', on(['a'])],
    ['ein Tag aus einem anderen Feld als Auswahloption', on(['gone'], 'any', 'status')],
    ['ein archiviertes Tagfeld, dessen Tags nicht geladen sind', on(['gone'], 'any', 'old')],
    ['eine Bedingung ohne IDs', { fieldId: 'tags', operator: 'notEmpty' }],
    ['ein ungültiger Wert', { fieldId: 'tags', operator: 'any', value: 'gone' }],
    ['ein unbekanntes Feld', on(['gone'], 'any', 'unknown')],
    ['eine ungültige Filterstruktur', [other]],
    ['eine Gruppe ohne gelöschte Tags', { op: 'and', conditions: [on(['a']), other] }],
  ])('lässt %s unverändert', (_, filter) => {
    expect(clean(filter as never)).toBe(filter);
  });
  it('lässt keinen Filter ohne Filter', () => {
    expect(clean(undefined as never)).toBeUndefined();
  });
  it('behandelt einen Tag aus einem anderen Feld als unbekannt', () => {
    const two = [{ id: 'tags', type: 'tags', archived: false }, { id: 'more', type: 'tags', archived: false }] as Field[];
    expect(withoutUnknownTags(on(['a'], 'any', 'more') as never, tags, two)).toBeUndefined();
  });
});
describe('Facetten des Filterbereichs', () => {
  const f = (id: string, type: Field['type'], config: Field['config'] = {}) =>
    ({ id, type, archived: false, label: id, config: { filterable: true, ...config } }) as Field;
  const fields = [
    f('tags', 'tags'),
    f('status', 'select'),
    f('note', 'rating', { stars: 5 }),
    f('nikotin', 'number', { scale: 1, unit: 'mg/ml' }),
    f('kauf', 'date'),
  ];
  const ff = facetFields(fields);
  it('bietet nur filterbare Felder an, Tags immer über das erste Tagfeld', () => {
    const off = facetFields(fields.map((x) => ({ ...x, config: { ...x.config, filterable: false } })));
    expect(off.tags?.id).toBe('tags');
    expect(off.selects).toEqual([]);
    expect(off.ratings).toEqual([]);
    expect(off.numbers).toEqual([]);
    expect(ff.selects.map((x) => x.id)).toEqual(['status']);
  });
  it('liest Facetten aus dem Filter und lässt den Rest als eigene Bedingungen', () => {
    const own = { fieldId: 'kauf', operator: 'before', value: '2026-01-01' };
    const filter = {
      op: 'and' as const,
      conditions: [
        own,
        { fieldId: 'status', operator: 'any', value: ['a', 'b'] },
        { fieldId: 'note', operator: 'gte', value: 4 },
        { fieldId: 'nikotin', operator: 'between', value: '1.0', value2: '6.0' },
        { fieldId: 'tags', operator: 'any', value: ['t'] },
      ],
    };
    const { facets, custom } = splitFacets(filter, ff);
    expect(facets).toEqual({
      tags: ['t'],
      options: { status: ['a', 'b'] },
      ratings: { note: 4 },
      ranges: { nikotin: { min: '1.0', max: '6.0' } },
    });
    expect(custom).toEqual({ op: 'and', conditions: [own] });
    expect(facetCount(facets)).toBe(5);
    expect(splitFacets(joinFacets(custom, facets, ff), ff)).toEqual({ facets, custom });
  });
  it('lässt einen Filter ohne Facetten unverändert, auch ODER-Gruppen', () => {
    const group = {
      op: 'and' as const,
      conditions: [
        { op: 'or' as const, conditions: [{ fieldId: 'nikotin', operator: 'gte', value: '2.0' }] },
        { fieldId: 'favorite', operator: 'eq', value: true },
      ],
    };
    const { facets, custom } = splitFacets(group, ff);
    expect(custom).toBe(group);
    expect(joinFacets(custom, facets, ff)).toBe(group);
  });
  it('fasst Mindest- und Höchstwert zu einem Bereich zusammen', () => {
    const { facets, custom } = splitFacets(
      {
        op: 'and',
        conditions: [
          { fieldId: 'nikotin', operator: 'gte', value: '3.0' },
          { fieldId: 'nikotin', operator: 'lte', value: '12.0' },
        ],
      },
      ff,
    );
    expect(custom).toBeUndefined();
    expect(joinFacets(undefined, facets, ff)).toEqual({
      op: 'and',
      conditions: [{ fieldId: 'nikotin', operator: 'between', value: '3.0', value2: '12.0' }],
    });
    expect(joinFacets(undefined, { ...facets, ranges: { nikotin: { max: '6.0' } } }, ff)).toEqual({
      op: 'and',
      conditions: [{ fieldId: 'nikotin', operator: 'lte', value: '6.0' }],
    });
  });
  it('nimmt eine einzelne Facette an der Wurzel und gibt ohne Facetten nichts zurück', () => {
    const { facets, custom } = splitFacets({ fieldId: 'note', operator: 'gte', value: 3 }, ff);
    expect(custom).toBeUndefined();
    expect(facets.ratings).toEqual({ note: 3 });
    expect(joinFacets(undefined, { ...facets, ratings: { note: 0 } }, ff)).toBeUndefined();
  });
  it('lässt Bewertungen außerhalb der Sterne und Gleich-Bedingungen als eigene Bedingungen', () => {
    const odd = { fieldId: 'note', operator: 'gte', value: 9 };
    const eq = { fieldId: 'status', operator: 'eq', value: 'a' };
    expect(splitFacets({ op: 'and', conditions: [odd, eq] }, ff).custom).toEqual({
      op: 'and',
      conditions: [odd, eq],
    });
  });
  it.each([true, { op: 'and', conditions: {} }, [other]])(
    'reicht einen ungültigen Link-Filter %j unverändert durch',
    (broken) => {
      const filter = broken as never;
      expect(splitFacets(filter, ff).custom).toBe(broken);
      expect(joinFacets(filter, { tags: ['x'], options: {}, ratings: {}, ranges: {} }, ff)).toBe(broken);
    },
  );
});
