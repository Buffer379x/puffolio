import { expect, it } from 'vitest';
import { readSection, SECTION_GROUPS, SECTIONS } from './sections';
import { draftMonths } from './ShelfSettings';
import { trashAge } from './TrashSettings';
import { reorder } from '../fields/FieldsSettings';

it('keeps the section ids of 0.4.1 and adds the split ones', () => {
  expect(SECTIONS.map((s) => s.id)).toEqual([
    'fields',
    'tags',
    'shelf',
    'roles',
    'profile',
    'export',
    'trash',
    'backup',
    'system',
  ]);
  expect(SECTION_GROUPS.map((g) => g.group)).toEqual(['Sammlung', 'Konto', 'Daten']);
});
it('reads ?section= and sends the 0.4.1 data bookmark to export and import', () => {
  expect(readSection('?section=fields').section?.label).toBe('Felder');
  expect(readSection('?section=trash').section?.label).toBe('Papierkorb');
  const data = readSection('?section=data');
  expect(data.section?.id).toBe('export');
  expect(data.canonical).toBe('/settings?section=export');
  expect(readSection('?section=export').canonical).toBeUndefined();
});
it('tells no section from an unknown one', () => {
  expect(readSection('')).toEqual({ unknown: false });
  expect(readSection('?section=gibtsnicht')).toMatchObject({ unknown: true, section: undefined });
  expect(readSection('?section=toString').unknown).toBe(true);
});
it('takes whole months from 0 to 1200 only', () => {
  expect(draftMonths('5', 'years')).toBe(60);
  expect(draftMonths(' 18 ', 'months')).toBe(18);
  expect(draftMonths('0', 'years')).toBe(0);
  expect(draftMonths('100', 'years')).toBe(1200);
  expect(draftMonths('101', 'years')).toBeUndefined();
  expect(draftMonths('1,5', 'years')).toBeUndefined();
  expect(draftMonths('', 'months')).toBeUndefined();
  expect(draftMonths('-1', 'months')).toBeUndefined();
});
it('says how long a trashed liquid has been there and how long it stays', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  expect(trashAge('2026-12-02T08:00:00Z', now)).toEqual({ ago: 'heute', left: 'noch 30 Tage' });
  expect(trashAge('2026-12-01T08:00:00Z', now)).toEqual({ ago: 'gestern', left: 'noch 29 Tage' });
  expect(trashAge('2026-11-03T11:00:00Z', now)).toEqual({ ago: 'vor 29 Tagen', left: 'noch 1 Tag' });
  expect(trashAge('2026-11-01T11:00:00Z', now).left).toBe('wird heute endgültig gelöscht');
});
it('drops a dragged field before or after the row under the pointer', () => {
  const ids = ['a', 'b', 'c', 'd'];
  expect(reorder(ids, 'c', 'a', false)).toEqual(['c', 'a', 'b', 'd']);
  expect(reorder(ids, 'a', 'c', true)).toEqual(['b', 'c', 'a', 'd']);
  expect(reorder(ids, 'b', 'b', true)).toEqual(ids);
  expect(reorder(ids, 'd', 'a', true)).toEqual(['a', 'd', 'b', 'c']);
});
