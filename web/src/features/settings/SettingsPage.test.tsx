import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { AppContext } from '../../app/state';
import type { Field } from '../../app/types';
import { ToastProvider } from '../../ui/overlays';
import { SettingsPage } from './SettingsPage';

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
});
const tagField: Field = {
  id: 'tags',
  label: 'Tags',
  type: 'tags',
  position: 0,
  version: 1,
  required: false,
  archived: false,
  visibility: { form: true, detail: true, list: true, grid: true },
  config: {},
};
const liquid = (id: string, name: string) => ({
  id,
  name,
  version: 3,
  favorite: false,
  values: {},
  createdAt: '2026-11-01',
  updatedAt: '2026-11-01',
  deletedAt: new Date().toISOString(),
});
type Call = { url: string; method: string; body?: any };
function mount(query: string, routes: Record<string, unknown> = {}) {
  const calls: Call[] = [];
  const navigate = vi.fn();
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const method = init.method || 'GET';
    calls.push({ url, method, body: init.body ? JSON.parse(String(init.body)) : undefined });
    const key = Object.keys(routes).find((k) => url.includes(k));
    return new Response(JSON.stringify(key ? routes[key] : { items: [], total: 0 }));
  });
  render(
    <AppContext.Provider
      value={
        {
          me: { user: { id: 'u', username: 'demo', displayName: 'Demo', role: 'admin', version: 1 } },
          fields: [tagField],
          schemaVersion: 1,
          preferences: { timezone: 'Europe/Berlin', roles: {}, gridFields: [], listFields: [], shelfLifeMonths: 0 },
          savePreferences: async () => {},
          refresh: async () => {},
          navigate,
        } as any
      }
    >
      <ToastProvider>
        <SettingsPage query={query} />
      </ToastProvider>
    </AppContext.Provider>,
  );
  return { calls, navigate };
}

it('replaces the 0.4.1 data bookmark with export and import', async () => {
  const { navigate } = mount('?section=data');
  expect(screen.getByRole('heading', { level: 2, name: 'Export und Import' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Export und Import' })).toHaveAttribute('aria-current', 'page');
  await waitFor(() => expect(navigate).toHaveBeenCalledWith('/settings?section=export', { replace: true }));
});
it('opens the fields without a section and counts the trash in the navigation', async () => {
  mount('', { 'trash=true': { items: [liquid('a', 'Eins'), liquid('b', 'Zwei')], total: 2 } });
  expect(screen.getByRole('heading', { level: 2, name: 'Felder' })).toBeVisible();
  const nav = screen.getByRole('navigation', { name: 'Einstellungen' });
  expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual([
    'Felder',
    'Tags',
    'Haltbarkeit',
    'Zuordnungen',
    'Profil und Passwort',
    'Export und Import',
    expect.stringMatching(/^Papierkorb/),
    'Sicherung',
    'System',
  ]);
  await waitFor(() => expect(within(nav).getByRole('link', { name: /Papierkorb/ })).toHaveTextContent('Papierkorb2 Liquids'));
});
it('names an unknown section and leads back', () => {
  const { navigate } = mount('?section=gibtsnicht');
  expect(screen.getByText('Diesen Bereich gibt es nicht')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Zu den Einstellungen' }));
  expect(navigate).toHaveBeenCalledWith('/settings');
});
it('restores with the version and deletes for good only after the named confirmation', async () => {
  const { calls } = mount('?section=trash', {
    'trash=true': { items: [liquid('a', 'Eins'), liquid('b', 'Zwei')], total: 2 },
  });
  const restore = await screen.findAllByRole('button', { name: 'Wiederherstellen' });
  fireEvent.click(restore[0]);
  await waitFor(() =>
    expect(calls).toContainEqual({ url: '/api/v1/liquids/a/restore', method: 'POST', body: { version: 3 } }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Zwei endgültig löschen' }));
  const confirm = screen.getByRole('dialog', { name: '„Zwei“ endgültig löschen?' });
  expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  fireEvent.click(within(confirm).getByRole('button', { name: 'Endgültig löschen' }));
  await waitFor(() =>
    expect(calls).toContainEqual({
      url: '/api/v1/liquids/b?permanent=true',
      method: 'DELETE',
      body: { version: 3, confirm: true },
    }),
  );
});
it('warns with the numbers before a used tag is deleted', async () => {
  const usage = { liquids: 3, trashed: 1, isDefault: false, widgets: 1, views: 0, orphaned: 0 };
  const { calls } = mount('?section=tags', {
    '/usage': usage,
    '/fields/tags/tags': { items: [{ id: 't', fieldId: 'tags', name: 'Minze', paletteId: 'mint', version: 2 }] },
  });
  // Active liquids only: three tagged, one of them in the trash.
  expect(await screen.findByRole('link', { name: 'Minze: 2 Liquids in der Sammlung zeigen' })).toHaveTextContent('2 Liquids');
  fireEvent.click(screen.getByRole('button', { name: 'Minze löschen' }));
  const warning = await screen.findByRole('dialog', { name: 'Tag „Minze“ löschen?' });
  expect(warning).toHaveTextContent('Dieser Tag ist 3 Liquids zugeordnet, davon 1 im Papierkorb.');
  expect(warning).toHaveTextContent('1 Widget der Übersicht filtert nach diesem Tag.');
  expect(within(warning).getByRole('button', { name: 'Vorher Sammlung exportieren' })).toBeVisible();
  fireEvent.click(within(warning).getByRole('button', { name: 'Tag löschen' }));
  await waitFor(() =>
    expect(calls).toContainEqual({
      url: '/api/v1/fields/tags/tags/t',
      method: 'DELETE',
      body: { version: 2, confirm: true },
    }),
  );
});
it('asks for the administrator password before the backup', async () => {
  const { calls } = mount('?section=backup');
  fireEvent.click(screen.getByRole('button', { name: 'Sicherung herunterladen' }));
  const dialog = screen.getByRole('dialog', { name: 'Sicherung herunterladen' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Herunterladen' }));
  expect(within(dialog).getByText('Passwort eingeben.')).toBeVisible();
  expect(calls.some((c) => c.url.endsWith('/admin/backups'))).toBe(false);
});
