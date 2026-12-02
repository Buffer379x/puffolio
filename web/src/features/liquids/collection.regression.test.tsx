import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { beforeAll, afterEach, it, expect, vi } from 'vitest';
import { AppContext } from '../../app/state';
import type { Field, Liquid } from '../../app/types';
import { ToastProvider } from '../../ui/overlays';
import { LiquidsPage } from './LiquidsPage';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});
const liquid = (id: string, name: string, patch: Partial<Liquid> = {}): Liquid => ({
  id,
  name,
  favorite: false,
  version: 1,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  values: {},
  ...patch,
});
const status: Field = {
  id: 'status',
  label: 'Status',
  type: 'select',
  position: 0,
  version: 1,
  required: false,
  archived: false,
  visibility: { form: true, detail: true, list: true, grid: true },
  config: { filterable: true, options: [{ id: 'a', label: 'Vorrat' }] },
};
function mount(
  query: string,
  {
    visitor = false,
    items = [liquid('one', 'Eins'), liquid('two', 'Zwei')],
    extra = {} as Record<string, Liquid>,
    view = 'grid' as 'grid' | 'list',
  } = {},
) {
  const calls: { url: string; method: string; body?: unknown }[] = [];
  const navigate = vi.fn();
  const saved = vi.fn(async () => {});
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const method = init.method || 'GET';
    calls.push({ url, method, body: init.body ? JSON.parse(String(init.body)) : undefined });
    const id = url.match(/^\/api\/v1\/liquids\/([^/?]+)$/)?.[1];
    if (id && method === 'GET' && extra[id]) return new Response(JSON.stringify(extra[id]));
    if (url.includes('/liquids?'))
      return new Response(JSON.stringify({ items, total: items.length, page: 1, pageSize: 24 }));
    return new Response(JSON.stringify({ items: [] }));
  });
  render(
    <AppContext.Provider
      value={
        {
          me: { user: { role: visitor ? 'visitor' : 'admin' } },
          fields: [status],
          preferences: {
            view,
            images: false,
            listFields: ['status'],
            gridFields: ['status'],
            roles: {},
            shelfLifeMonths: 0,
          },
          savePreferences: saved,
          navigate,
        } as any
      }
    >
      <ToastProvider>
        <LiquidsPage query={query} />
      </ToastProvider>
    </AppContext.Provider>,
  );
  return { calls, navigate, saved };
}

it('opens the editor for ?new=1 and drops the parameter with a replace when it closes', async () => {
  const { navigate } = mount('?view=list&new=1');
  const editor = await screen.findByRole('dialog', { name: 'Liquid hinzufügen' });
  fireEvent(editor, new Event('cancel', { cancelable: true }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith('/liquids?view=list', { replace: true }));
});
it('ignores ?new=1 for visitors', async () => {
  mount('?new=1', { visitor: true });
  await screen.findByRole('button', { name: 'Eins' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
it('opens ?liquid= from the page and from the server, and closes with a replace', async () => {
  const { navigate, calls } = mount('?view=list&liquid=two');
  const detail = await screen.findByRole('dialog', { name: 'Zwei' });
  fireEvent(detail, new Event('cancel', { cancelable: true }));
  expect(navigate).toHaveBeenCalledWith('/liquids?view=list', { replace: true });
  expect(calls.some((c) => c.url === '/api/v1/liquids/two')).toBe(false);
  cleanup();
  mount('?search=x&liquid=far', { extra: { far: liquid('far', 'Weit weg') } });
  expect(await screen.findByRole('dialog', { name: 'Weit weg' })).toBeInTheDocument();
});
it('opens a liquid by pushing ?liquid= onto the current address', async () => {
  const { navigate } = mount('?view=list&sort=name');
  fireEvent.click(await screen.findByRole('button', { name: 'Zwei' }));
  expect(navigate).toHaveBeenCalledWith('/liquids?view=list&sort=name&liquid=two');
});
it('moves the selection to the trash and restores it with Ctrl Z', async () => {
  const { calls } = mount('?view=list');
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Eins auswählen' }));
  fireEvent.click(
    within(screen.getByRole('region', { name: 'Auswahl' })).getByRole('button', {
      name: 'In Papierkorb',
    }),
  );
  const confirm = screen.getByRole('dialog', { name: '1 Liquid in den Papierkorb?' });
  fireEvent.click(within(confirm).getByRole('button', { name: 'In Papierkorb' }));
  expect(await screen.findByText('„Eins“ im Papierkorb')).toBeInTheDocument();
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ ids: ['one'], action: 'trash' });
  fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
  await waitFor(() =>
    expect(calls.filter((c) => c.method === 'POST').at(-1)?.body).toEqual({
      ids: ['one'],
      action: 'restore',
    }),
  );
});
it('moves one liquid to the trash from its menu, with its version', async () => {
  const { calls } = mount('?view=grid');
  fireEvent.click(await screen.findByRole('button', { name: 'Aktionen für Zwei' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'In Papierkorb' }));
  expect(await screen.findByText('„Zwei“ im Papierkorb')).toBeInTheDocument();
  expect(calls.find((c) => c.method === 'DELETE')).toMatchObject({
    url: '/api/v1/liquids/two',
    body: { version: 1 },
  });
});
it('shows visitors no selection, no saved views and no editing', async () => {
  mount('?view=list', { visitor: true });
  await screen.findByRole('button', { name: 'Eins' });
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  expect(screen.queryByRole('navigation', { name: 'Gespeicherte Ansichten' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Aktionen für/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Favorit (entfernen|markieren)/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /hinzufügen/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Anzeige' }));
  expect(screen.getByRole('menuitemcheckbox', { name: 'Bilder zeigen' })).toBeInTheDocument();
  expect(screen.queryByRole('menuitemcheckbox', { name: 'Mehrere auswählen' })).not.toBeInTheDocument();
});
it('removes one facet chip and keeps the own conditions as they are', async () => {
  const own = { fieldId: 'favorite', operator: 'eq', value: true };
  const filters = { op: 'and', conditions: [own, { fieldId: 'status', operator: 'any', value: ['a'] }] };
  const { navigate } = mount('?view=list&filters=' + encodeURIComponent(JSON.stringify(filters)));
  await screen.findByRole('button', { name: 'Eins' });
  expect(screen.getByRole('button', { name: 'Filter, 2 aktiv' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Filter entfernen: Status: Vorrat' }));
  const url = new URL(navigate.mock.calls.at(-1)![0], 'http://x');
  expect(JSON.parse(url.searchParams.get('filters')!)).toEqual({ op: 'and', conditions: [own] });
});
it('opens the saved display, the grid by default, and saves a new choice', async () => {
  const { navigate, saved } = mount('');
  await screen.findByRole('button', { name: 'Eins' });
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Kacheln' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Liste' }));
  expect(saved).toHaveBeenCalledWith({ view: 'list' });
  expect(new URL(navigate.mock.calls.at(-1)![0], 'http://x').searchParams.get('view')).toBe('list');
});
it('opens the list when that was the saved choice', async () => {
  mount('', { view: 'list' });
  expect(await screen.findByRole('table')).toBeInTheDocument();
});
