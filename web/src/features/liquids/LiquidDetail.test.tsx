import { useState } from 'react';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { AppContext } from '../../app/state';
import type { Field, Liquid, Preferences } from '../../app/types';
import { ToastProvider } from '../../ui/overlays';
import { LiquidDetail } from './LiquidDetail';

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

const field = (id: string, type: Field['type'], label: string, config: Field['config'] = {}): Field => ({
  id,
  label,
  type,
  position: 0,
  version: 1,
  required: false,
  archived: false,
  visibility: { form: true, detail: true, list: true, grid: true },
  config,
});
const fields = [
  field('maker', 'text', 'Hersteller'),
  field('rating', 'rating', 'Bewertung', { stars: 5 }),
  field('status', 'select', 'Status', {
    options: [
      { id: 'use', label: 'In Gebrauch' },
      { id: 'stock', label: 'Vorrat' },
    ],
  }),
  field('nicotine', 'number', 'Nikotin', { scale: 1, unit: 'mg/ml' }),
  field('notes', 'longtext', 'Notizen'),
];
const preferences = {
  version: 1,
  theme: 'light',
  timezone: 'Europe/Berlin',
  view: 'grid',
  images: false,
  listFields: [],
  gridFields: [],
  roles: { rating: 'rating', status: 'status' },
  shelfLifeMonths: 0,
} as Preferences;
const make = (id: string, name: string, extra: Partial<Liquid> = {}): Liquid => ({
  id,
  name,
  favorite: false,
  version: 3,
  createdAt: '2026-01-01T10:00:00Z',
  updatedAt: '2026-01-01T10:00:00Z',
  values: {
    maker: { type: 'text', value: 'Nordwind' },
    rating: { type: 'rating', value: 4 },
    status: { type: 'select', value: 'use' },
    nicotine: { type: 'number', value: '3.0' },
  },
  ...extra,
});
const list = [make('a', 'Apfel'), make('b', 'Birne'), make('c', 'Cassis')];

function Harness({
  start = list[1],
  role = 'admin',
  onChange = () => {},
  onTrashed,
  onClose = () => {},
}: {
  start?: Liquid;
  role?: 'admin' | 'visitor';
  onChange?: (l?: Liquid) => void;
  onTrashed?: (l: Liquid) => void;
  onClose?: () => void;
}) {
  const [current, setCurrent] = useState(start);
  return (
    <AppContext.Provider
      value={{ fields, preferences, me: { user: { role } } } as any}
    >
      <ToastProvider>
        <LiquidDetail
          liquid={current}
          tags={[]}
          siblings={list}
          onNavigate={setCurrent}
          onClose={onClose}
          onEdit={() => {}}
          onDuplicate={() => {}}
          onChange={onChange}
          onTrashed={onTrashed}
        />
      </ToastProvider>
    </AppContext.Provider>
  );
}
const panel = (name: string) => screen.getByRole('dialog', { name });

it('steps through the visible list with the buttons and the arrow keys, not inside the rating', () => {
  render(<Harness />);
  const birne = panel('Birne');
  expect(within(birne).getByText('2 von 3')).toBeInTheDocument();
  fireEvent.click(within(birne).getByRole('button', { name: 'Nächstes Liquid' }));
  expect(panel('Cassis')).toBeInTheDocument();
  // At the end the button stays focusable but does nothing.
  const next = screen.getByRole('button', { name: 'Nächstes Liquid' });
  expect(next).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(next);
  expect(panel('Cassis')).toBeInTheDocument();
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
  expect(panel('Birne')).toBeInTheDocument();
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
  expect(panel('Apfel')).toBeInTheDocument();
  fireEvent.keyDown(document.body, { key: 'ArrowRight' });
  expect(panel('Birne')).toBeInTheDocument();
  // Arrows inside the rating move between stars and never change the liquid.
  const star = screen.getByRole('radio', { name: '4 von 5' });
  star.focus();
  fireEvent.keyDown(star, { key: 'ArrowRight' });
  expect(panel('Birne')).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: '5 von 5' })).toHaveFocus();
  // A modifier is someone else's shortcut.
  fireEvent.keyDown(document.body, { key: 'ArrowRight', altKey: true });
  expect(panel('Birne')).toBeInTheDocument();
});

it('changes the rating with only that value and the version, and offers undo', async () => {
  const sent: any[] = [];
  let version = 3;
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    sent.push(body);
    version++;
    return new Response(
      JSON.stringify(
        make('b', 'Birne', {
          version,
          values: { ...list[1].values, rating: body.values.rating },
        }),
      ),
    );
  });
  const onChange = vi.fn();
  render(<Harness onChange={onChange} />);
  fireEvent.click(screen.getByRole('radio', { name: '5 von 5' }));
  // Shown at once, before the server answers.
  expect(screen.getByRole('radio', { name: '5 von 5' })).toHaveAttribute('aria-checked', 'true');
  await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
  expect(sent[0]).toEqual({ values: { rating: { type: 'rating', value: 5 } }, version: 3 });
  expect(onChange.mock.calls[0][0]).toMatchObject({ id: 'b', version: 4 });
  // Generous waits: under a loaded parallel run the toast can take longer than a second.
  const slow = { timeout: 4000 };
  fireEvent.click(await screen.findByRole('button', { name: /Rückgängig/ }, slow));
  await waitFor(() => expect(sent).toHaveLength(2), slow);
  expect(sent[1]).toEqual({ values: { rating: { type: 'rating', value: 4 } }, version: 4 });
  await waitFor(
    () =>
      expect(screen.getByRole('radio', { name: '4 von 5' })).toHaveAttribute('aria-checked', 'true'),
    slow,
  );
});

it('shows a conflict in the panel, keeps the stored value and loads the current state on request', async () => {
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    calls.push(init.method || 'GET');
    if (init.method === 'PATCH')
      return new Response(
        JSON.stringify({ error: { code: 'version_conflict', message: 'Zwischenzeitlich geändert.' } }),
        { status: 409 },
      );
    return new Response(
      JSON.stringify(
        make('b', 'Birne', {
          version: 7,
          values: { ...list[1].values, status: { type: 'select', value: 'stock' } },
        }),
      ),
    );
  });
  const onChange = vi.fn();
  render(<Harness onChange={onChange} />);
  fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), {
    target: { value: 'stock' },
  });
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Nicht gespeichert');
  expect(alert).toHaveTextContent('Nichts wurde überschrieben');
  expect(screen.getByRole('combobox', { name: 'Status' })).toHaveValue('use');
  expect(onChange).not.toHaveBeenCalled();
  expect(calls).toEqual(['PATCH']);
  fireEvent.click(within(alert).getByRole('button', { name: 'Aktuellen Stand laden' }));
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Status' })).toHaveValue('stock'));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ version: 7 }));
});

it('toggles the favorite with only the favorite and the version', async () => {
  let sent: any;
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    sent = JSON.parse(String(init.body));
    return new Response(JSON.stringify(make('b', 'Birne', { version: 4, favorite: true })));
  });
  render(<Harness />);
  const toggle = screen.getByRole('button', { name: 'Als Favorit' });
  expect(toggle).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(toggle);
  await waitFor(() => expect(sent).toEqual({ favorite: true, version: 3 }));
  expect(await screen.findByRole('button', { name: 'Favorit' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

it('moves a liquid to the trash from the menu with its version', async () => {
  let request: { url: string; method?: string; body: any } | undefined;
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    request = { url, method: init.method, body: JSON.parse(String(init.body)) };
    return new Response(JSON.stringify({ ...list[1], deletedAt: '2026-12-02' }));
  });
  const onTrashed = vi.fn();
  const onClose = vi.fn();
  const onChange = vi.fn();
  render(<Harness onTrashed={onTrashed} onClose={onClose} onChange={onChange} />);
  fireEvent.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'In Papierkorb' }));
  await waitFor(() => expect(onTrashed).toHaveBeenCalled());
  expect(request).toEqual({ url: '/api/v1/liquids/b', method: 'DELETE', body: { version: 3 } });
  expect(onClose).toHaveBeenCalled();
  expect(onChange).toHaveBeenCalledWith();
});

it('shows visitors the same facts read-only, the favorite as information', () => {
  render(<Harness role="visitor" start={make('b', 'Birne', { favorite: true })} />);
  const birne = panel('Birne');
  expect(within(birne).getByText('Favorit')).toBeInTheDocument();
  expect(within(birne).getByText('In Gebrauch')).toBeInTheDocument();
  expect(within(birne).getByRole('img', { name: '4 von 5 Sternen' })).toBeInTheDocument();
  expect(within(birne).getByText('3 mg/ml')).toBeInTheDocument();
  expect(within(birne).queryByRole('radio')).not.toBeInTheDocument();
  expect(within(birne).queryByRole('combobox')).not.toBeInTheDocument();
  for (const name of ['Als Favorit', 'Favorit', 'Bearbeiten', 'Weitere Aktionen'])
    expect(within(birne).queryByRole('button', { name })).not.toBeInTheDocument();
  // Visitors are not told which fields are empty.
  expect(within(birne).queryByText(/Nicht ausgefüllt/)).not.toBeInTheDocument();
});

function Direct({ liquid, siblings, onNavigate }: { liquid: Liquid; siblings?: Liquid[]; onNavigate?: (l: Liquid) => void }) {
  return (
    <AppContext.Provider value={{ fields, preferences, me: { user: { role: 'admin' } } } as any}>
      <LiquidDetail
        liquid={liquid}
        tags={[]}
        siblings={siblings}
        onNavigate={onNavigate}
        onClose={() => {}}
        onEdit={() => {}}
        onDuplicate={() => {}}
        onChange={() => {}}
      />
    </AppContext.Provider>
  );
}

it('follows the liquid prop of the mounted panel and starts over without old errors', async () => {
  vi.stubGlobal(
    'fetch',
    async () =>
      new Response(JSON.stringify({ error: { code: 'version_conflict', message: 'Geändert.' } }), {
        status: 409,
      }),
  );
  const cassis = make('c', 'Cassis', {
    values: { ...list[2].values, status: { type: 'select', value: 'stock' } },
  });
  const view = render(<Direct liquid={list[1]} siblings={list} onNavigate={() => {}} />);
  const before = screen.getByRole('dialog');
  fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value: 'stock' } });
  expect(await screen.findByRole('alert')).toHaveTextContent('Nicht gespeichert');
  // The caller steps by passing another liquid, without a new key.
  view.rerender(<Direct liquid={cassis} siblings={list} onNavigate={() => {}} />);
  expect(screen.getByRole('dialog')).toBe(before);
  expect(screen.getByRole('dialog', { name: 'Cassis' })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Status' })).toHaveValue('stock');
  expect(screen.getByText('3 von 3')).toBeInTheDocument();
  // A newer version of the same liquid replaces what the panel shows.
  view.rerender(
    <Direct
      liquid={{ ...cassis, version: 9, values: { ...cassis.values, rating: { type: 'rating', value: 2 } } }}
      siblings={list}
      onNavigate={() => {}}
    />,
  );
  expect(screen.getByRole('radio', { name: '2 von 5' })).toHaveAttribute('aria-checked', 'true');
});

it.each([
  ['missing', undefined],
  ['without the open liquid', [list[0], list[2]]],
])('offers no stepping when the siblings are %s', (_name, siblings) => {
  const onNavigate = vi.fn();
  render(<Direct liquid={list[1]} siblings={siblings} onNavigate={onNavigate} />);
  expect(screen.getByRole('dialog', { name: 'Birne' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Nächstes Liquid' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Vorheriges Liquid' })).not.toBeInTheDocument();
  fireEvent.keyDown(document.body, { key: 'ArrowRight' });
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
  expect(onNavigate).not.toHaveBeenCalled();
});
