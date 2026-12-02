import { afterEach, it, expect } from 'vitest';
import {
  readView,
  sameView,
  storeView,
  storedView,
  withoutParams,
  writeView,
  extraParams,
} from './viewState';
afterEach(() => localStorage.clear());
it('changes only view while preserving page, search, favorite, sort and filters', () => {
  const query =
    '?page=2&pageSize=48&search=Zitrone&favorite=true&sort=name&direction=asc&filters=' +
    encodeURIComponent(
      JSON.stringify({ fieldId: 'date', operator: 'before', value: '2028-01-01' }),
    );
  const a = readView(query);
  const b = readView(writeView({ ...a, view: 'list' }));
  expect(b).toEqual({ ...a, view: 'list' });
});
it('reads a link of 0.4.1 as before', () => {
  expect(readView('?view=list&search=&favorite=false&sort=createdAt&direction=desc&page=1&pageSize=24')).toEqual({
    view: 'list',
    search: '',
    favorite: false,
    sort: 'createdAt',
    direction: 'desc',
    page: 1,
    pageSize: 24,
    filters: undefined,
  });
});
it('opens the list until this browser chose a display', () => {
  expect(storedView()).toBe('list');
  storeView('grid');
  expect(storedView()).toBe('grid');
  storeView('list');
  expect(storedView()).toBe('list');
});
it('takes the detail and the new liquid out of the address without touching the rest', () => {
  expect(withoutParams('?view=grid&liquid=a&search=x', ['liquid'])).toBe('?view=grid&search=x');
  expect(withoutParams('?new=1', ['new'])).toBe('');
  expect(extraParams('?liquid=a&view=grid&new=1')).toEqual([
    ['liquid', 'a'],
    ['new', '1'],
  ]);
});
it('finds the current saved view whatever key order the server stored', () => {
  const state = readView(
    '?search=&favorite=true&sort=name&direction=asc&filters=' +
      encodeURIComponent(JSON.stringify({ fieldId: 'f', operator: 'gte', value: 3 })),
  );
  const view = {
    id: 'v',
    name: 'Gut',
    version: 1,
    favorite: true,
    search: '',
    sort: 'name',
    direction: 'asc',
    filters: { value: 3, operator: 'gte', fieldId: 'f' },
  };
  expect(sameView(view, state)).toBe(true);
  expect(sameView({ ...view, direction: 'desc' }, state)).toBe(false);
});
