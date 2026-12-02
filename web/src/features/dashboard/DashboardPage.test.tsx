import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { beforeAll, afterEach, it, expect, vi } from 'vitest';
import { AppContext } from '../../app/state';
import type { Field, Liquid, Widget } from '../../app/types';
import { DashboardPage } from './DashboardPage';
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

const field = (id: string, type: string, config: Field['config'] = {}): Field => ({
  id,
  label: id === 'tags' ? 'Tags' : id === 'status' ? 'Status' : id,
  type: type as Field['type'],
  position: 0,
  version: 1,
  required: false,
  archived: false,
  visibility: { form: true, detail: true, list: true, grid: true },
  config,
});
const widget = (id: string, type: Widget['type'], extra: Partial<Widget> = {}): Widget => ({
  id,
  type,
  title: id,
  size: 'medium',
  ...extra,
});

/** Mounts the overview against a fake API; `results` answer /dashboard/query per widget id. */
function setup({
  widgets = [],
  results = {},
  total = 3,
  role = 'admin',
  fields = [],
  navigate = vi.fn(),
  layoutDelay = 0,
}: {
  widgets?: Widget[];
  results?: Record<string, object>;
  total?: number;
  role?: string;
  fields?: Field[];
  navigate?: (url: string) => void;
  /** Lets the layout answer after the first query, the one for no widgets. */
  layoutDelay?: number;
}) {
  const puts: any[] = [];
  const queries: any[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    if (url.endsWith('/dashboard/query')) {
      queries.push(body.widgets);
      return new Response(
        JSON.stringify({
          items: body.widgets.map((w: Widget) =>
            w.id === 'overview-total' ? { id: w.id, count: total } : { id: w.id, count: 0, ...results[w.id] },
          ),
        }),
      );
    }
    if (url.endsWith('/dashboard') && init.method === 'PUT') {
      puts.push(body);
      return new Response(JSON.stringify({ ...body, version: body.version + 1 }));
    }
    if (url.endsWith('/dashboard')) {
      if (layoutDelay) await new Promise((r) => setTimeout(r, layoutDelay));
      return new Response(JSON.stringify({ version: 1, widgets }));
    }
    return new Response('{"items":[]}');
  });
  render(
    <AppContext.Provider
      value={
        {
          me: { user: { id: 'u', role } },
          fields,
          preferences: { roles: {}, shelfLifeMonths: 0, images: false },
          navigate,
        } as any
      }
    >
      <DashboardPage />
    </AppContext.Provider>,
  );
  return { puts, queries, navigate };
}
/** "Anpassen" is there at once, but enabled only once the saved layout has loaded. */
async function customize() {
  const button = await screen.findByRole('button', { name: 'Anpassen' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
}
const menu = (title: string, item: string) => {
  fireEvent.click(screen.getByRole('button', { name: `${title} anpassen` }));
  fireEvent.click(screen.getByRole('menuitem', { name: item }));
};

it('cancels a whole layout draft and saves duplicate widgets together with expected version', async () => {
  const { puts } = setup({});
  await customize();
  fireEvent.click(screen.getByRole('button', { name: 'Widget hinzufügen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
  expect(screen.getByText('1 von 30 Widgets')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
  const confirm = screen.getByRole('dialog', { name: 'Änderungen an der Übersicht verwerfen?' });
  fireEvent.click(within(confirm).getByRole('button', { name: 'Verwerfen' }));
  expect(puts).toHaveLength(0);
  await customize();
  for (let i = 0; i < 2; i++) {
    fireEvent.click(screen.getByRole('button', { name: 'Widget hinzufügen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
  }
  fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
  await screen.findByRole('button', { name: 'Anpassen' });
  expect(puts[0].version).toBe(1);
  expect(puts[0].widgets).toHaveLength(2);
  expect(puts[0].widgets[0].id).not.toBe(puts[0].widgets[1].id);
});

it('leaves an unchanged draft at once and keeps a changed one when the question is declined', async () => {
  setup({ widgets: [widget('A', 'count', { size: 'small' })] });
  await customize();
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Anpassen' }));
  menu('A', 'Entfernen');
  expect(screen.getByText('0 von 30 Widgets')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
  const confirm = screen.getByRole('dialog', { name: 'Änderungen an der Übersicht verwerfen?' });
  fireEvent.click(within(confirm).getByRole('button', { name: 'Abbrechen' }));
  expect(screen.getByText('0 von 30 Widgets')).toBeInTheDocument();
  // Unsaved changes also hold back navigation.
  expect(window.dispatchEvent(new Event('puffolio-before-navigate', { cancelable: true }))).toBe(false);
});

it('never shows a widget as empty while its first result is on the way', async () => {
  // Every text ever inserted, so a state that lasts one render is caught too.
  const seen: string[] = [];
  const mo = new MutationObserver((records) =>
    records.forEach((r) => r.addedNodes.forEach((n) => seen.push(n.textContent ?? ''))),
  );
  mo.observe(document.body, { childList: true, subtree: true });
  setup({ widgets: [widget('n', 'count', { size: 'small' })], results: { n: { count: 5 } }, layoutDelay: 20 });
  expect(await screen.findByText('in der Sammlung')).toBeVisible();
  mo.disconnect();
  expect(seen.filter((t) => t.includes('Keine Daten'))).toEqual([]);
});
it('orders with the menu, changes the width in the dialog and saves the whole layout', async () => {
  const { puts, queries } = setup({
    widgets: [widget('A', 'count', { size: 'small' }), widget('B', 'recent', { size: 'wide', limit: 5 })],
  });
  await customize();
  await waitFor(() => expect(queries.length).toBeGreaterThan(0));
  const asked = queries.length;
  menu('B', 'Nach vorne');
  await new Promise((r) => setTimeout(r, 0));
  // The order does not change what a widget shows, so the server is not asked again.
  expect(queries.length).toBe(asked);
  menu('A', 'Bearbeiten');
  const dialog = screen.getByRole('dialog', { name: 'Widget bearbeiten' });
  // One group named by the visible label "Breite", not a group inside a group of that name.
  const width = within(dialog).getByRole('group', { name: 'Breite' });
  expect(within(dialog).getAllByRole('group', { name: 'Breite' })).toHaveLength(1);
  expect(width).toHaveAttribute('aria-labelledby');
  fireEvent.click(within(width).getByRole('button', { name: 'Breit' }));
  fireEvent.change(within(dialog).getByLabelText(/^Titel/), { target: { value: 'Alle Liquids' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Übernehmen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
  await screen.findByRole('button', { name: 'Anpassen' });
  expect(puts[0].version).toBe(1);
  expect(puts[0].widgets.map((w: Widget) => w.id)).toEqual(['B', 'A']);
  expect(puts[0].widgets[1]).toMatchObject({ size: 'wide', title: 'Alle Liquids' });
});

it('takes the entry count as a typed number from 1 to 10 and refuses anything else', async () => {
  const { puts } = setup({});
  await customize();
  fireEvent.click(screen.getByRole('button', { name: 'Widget hinzufügen' }));
  fireEvent.change(screen.getByLabelText('Inhalt'), { target: { value: 'recent' } });
  const count = screen.getByLabelText('Einträge') as HTMLInputElement;
  expect(count.tagName).toBe('INPUT');
  expect(count.value).toBe('5');
  fireEvent.change(count, { target: { value: '11' } });
  fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
  expect(screen.getByText('Ganze Zahl von 1 bis 10 eingeben.')).toBeTruthy();
  expect(count.getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByRole('dialog', { name: 'Widget hinzufügen' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Einträge'), { target: { value: '7' } });
  fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
  await screen.findByRole('button', { name: 'Anpassen' });
  expect(puts[0].widgets[0].limit).toBe(7);
});

it('asks for a field where the content needs one', async () => {
  setup({ fields: [field('menge', 'number', { scale: 1, unit: 'ml' })] });
  await customize();
  fireEvent.click(screen.getByRole('button', { name: 'Widget hinzufügen' }));
  fireEvent.change(screen.getByLabelText('Inhalt'), { target: { value: 'tags' } });
  fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
  expect(screen.getByText(/Kein passendes Feld vorhanden/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Inhalt'), { target: { value: 'low' } });
  // The only number field is chosen; the threshold is still missing.
  expect((screen.getByLabelText('Feld') as HTMLSelectElement).value).toBe('menge');
  fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
  expect(screen.getByText('Grenzwert eingeben.')).toBeInTheDocument();
});

it('opens the matching list from a key figure, a tag bar and a donut part', async () => {
  const navigate = vi.fn();
  const options = 'abcdefgh'.split('').map((id) => ({ id, label: 'Option ' + id }));
  setup({
    navigate,
    total: 8,
    fields: [field('tags', 'tags'), field('status', 'select', { options })],
    widgets: [
      widget('count', 'count', { title: '' }),
      widget('fav', 'favorites', { title: '' }),
      widget('bars', 'tags', { title: 'Tags', fieldId: 'tags' }),
      widget('ring', 'donut', { title: 'Status', fieldId: 'status', limit: 10 }),
    ],
    results: {
      count: { count: 8 },
      fav: { count: 4 },
      bars: { tags: [{ id: 't1', name: 'Frucht', paletteId: 'orange', count: 3 }] },
      ring: {
        count: 8,
        segments: options.map((o, i) => ({ id: o.id, label: o.label, count: 8 - i })),
      },
    },
  });
  const band = await screen.findByRole('region', { name: 'Kennzahlen' });
  fireEvent.click(await within(band).findByRole('link', { name: 'Anzahl Liquids: 8, in der Sammlung' }));
  expect(navigate).toHaveBeenLastCalledWith('/liquids');
  fireEvent.click(await within(band).findByRole('link', { name: 'Favoriten: 4, von 8 markiert' }));
  expect(navigate).toHaveBeenLastCalledWith('/liquids?favorite=true');
  fireEvent.click(screen.getByRole('button', { name: 'Frucht filtern (3)' }));
  const url = new URL('http://x' + navigate.mock.lastCall![0]);
  expect(url.pathname).toBe('/liquids');
  expect(JSON.parse(url.searchParams.get('filters')!)).toEqual({
    op: 'and',
    conditions: [{ fieldId: 'tags', operator: 'any', value: ['t1'] }],
  });
  // Eight options fold into five and "Weitere"; each chart has a table for screen readers.
  const ring = screen.getByRole('region', { name: 'Status' });
  expect(within(ring).getAllByText('Weitere').length).toBeGreaterThan(0);
  const table = within(ring).getByRole('table', { name: 'Liquids je Status' });
  expect(within(table).getAllByRole('row')).toHaveLength(1 + 6);
  fireEvent.click(within(ring).getByRole('button', { name: /Option b/ }));
  expect(JSON.parse(new URL('http://x' + navigate.mock.lastCall![0]).searchParams.get('filters')!)).toEqual({
    op: 'and',
    conditions: [{ fieldId: 'status', operator: 'eq', value: 'b' }],
  });
});

it('opens a liquid of a widget in its detail', async () => {
  const liquid: Liquid = {
    id: 'l1',
    name: 'Citrus Mint',
    favorite: false,
    version: 1,
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-01T10:00:00Z',
    values: {},
  };
  setup({ widgets: [widget('new', 'recent', { title: 'Neu', size: 'wide' })], results: { new: { items: [liquid] } } });
  fireEvent.click(await screen.findByRole('button', { name: 'Citrus Mint' }));
  expect(await screen.findByRole('dialog', { name: 'Citrus Mint' })).toBeInTheDocument();
});

it('shows visitors the overview without anything that changes it', async () => {
  setup({ role: 'visitor', widgets: [widget('A', 'count', { title: 'Alle' })], results: { A: { count: 3 } } });
  await screen.findByRole('link', { name: 'Alle: 3, in der Sammlung' });
  expect(screen.queryByRole('button', { name: 'Anpassen' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Liquid hinzufügen' })).not.toBeInTheDocument();
});

it('welcomes an empty collection instead of empty widgets', async () => {
  setup({ total: 0, widgets: [widget('A', 'count')] });
  expect(await screen.findByText('Willkommen bei Puffolio')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Erstes Liquid hinzufügen' })).toBeInTheDocument();
  cleanup();
  setup({ total: 0, role: 'visitor', widgets: [widget('A', 'count')] });
  expect(await screen.findByText('Noch keine Liquids')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Erstes Liquid hinzufügen' })).not.toBeInTheDocument();
});

it('shows a widget that cannot be answered as a notice', async () => {
  setup({
    widgets: [widget('broken', 'tags', { title: 'Aromen', fieldId: 'gone' })],
    results: { broken: { error: 'Feld fehlt oder ist archiviert' } },
  });
  const notice = await screen.findByText('Widget kann nicht angezeigt werden');
  expect(notice.closest('.notice')).toHaveTextContent(
    'Feld fehlt oder ist archiviert. Unter „Anpassen“ das Widget bearbeiten.',
  );
});
