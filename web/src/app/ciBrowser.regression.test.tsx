import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AppContext } from './state';
import { AppShell } from './AppShell';
import { ToolsPage } from '../features/tools/ToolsPage';
import { FieldInput } from '../components/FieldInput';
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const shell = (role: 'admin' | 'visitor', phone: boolean) => {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: phone ? q.includes('max-width') && !q.includes('min-width') : false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal('fetch', async () => new Response('{"items":[],"total":0,"page":1,"pageSize":6}'));
  render(
    <AppContext.Provider
      value={
        {
          me: { user: { displayName: 'Test', role } },
          fields: [],
          preferences: { theme: 'system', gridFields: [] },
          savePreferences: async () => {},
          navigate: () => {},
          logout: async () => true,
        } as any
      }
    >
      <AppShell path="/liquids">
        <p>Collection</p>
      </AppShell>
    </AppContext.Provider>,
  );
};
it('starts the visitor navigation with the collection and leaves out settings', () => {
  shell('visitor', true);
  const [side] = screen.getAllByRole('navigation', { name: 'Hauptnavigation' });
  const links = Array.from(side.querySelectorAll('a.side-link')).map((a) => a.textContent);
  expect(links).toEqual(['Sammlung', 'Übersicht', 'Nikotinrechner']);
  expect(screen.getAllByRole('link', { name: 'Sammlung' })[0]).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('button', { name: 'Anmelden' })).toBeVisible();
});
it('gives the admin settings, the account menu and Ctrl K search', async () => {
  shell('admin', false);
  const [side] = screen.getAllByRole('navigation', { name: 'Hauptnavigation' });
  expect(Array.from(side.querySelectorAll('a.side-link')).map((a) => a.textContent)).toEqual([
    'Übersicht',
    'Sammlung',
    'Nikotinrechner',
    'Einstellungen',
  ]);
  expect(screen.getByRole('button', { name: 'Konto: Test' })).toBeVisible();
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const dialog = await screen.findByRole('dialog', { name: 'Suchen', hidden: true });
  expect(dialog.querySelector('input[role="combobox"]')).toHaveAccessibleName(
    'Liquid, Hersteller oder Seite suchen',
  );
});
it('tools card exposes an exact calculator link name', () => {
  render(
    <AppContext.Provider value={{ navigate: () => {} } as any}>
      <ToolsPage />
    </AppContext.Provider>,
  );
  expect(screen.getByRole('link', { name: 'Nikotinrechner' })).toBeVisible();
});
it('required backfill has an exact accessible combobox name', () => {
  render(
    <FieldInput
      field={{
        id: 'flag',
        label: 'Auffüllwert',
        type: 'boolean',
        required: true,
        version: 1,
        position: 0,
        archived: false,
        visibility: { form: true, list: true, grid: true, detail: true },
        config: {},
      }}
      value={false}
      onChange={() => {}}
    />,
  );
  expect(screen.getByRole('combobox', { name: 'Auffüllwert' })).toBeVisible();
});
