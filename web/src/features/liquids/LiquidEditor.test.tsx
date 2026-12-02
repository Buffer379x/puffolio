import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { it, expect, vi, afterEach, beforeAll } from 'vitest';
import { AppContext } from '../../app/state';
import { LiquidEditor } from './LiquidEditor';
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
it('preserves the edited draft on409 and submits only changed shown values', async () => {
  let sent: any;
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    if (init.method === 'GET') return new Response(JSON.stringify(original));
    sent = JSON.parse(init.body as string);
    return new Response(JSON.stringify({ error: { code: 'conflict', message: 'Geändert' } }), {
      status: 409,
    });
  });
  const field = {
    id: 'visible',
    label: 'Menge',
    type: 'number',
    config: { scale: 1 },
    visibility: { form: true, detail: true, list: true, grid: true },
    version: 1,
    position: 0,
    required: false,
    archived: false,
  };
  const hidden = {
    ...field,
    id: 'hidden',
    label: 'Privat',
    visibility: { ...field.visibility, form: false },
  };
  const original = {
    id: 'liquid',
    name: 'Alt',
    favorite: false,
    version: 3,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    values: {
      visible: { type: 'number', value: '0.0' },
      hidden: { type: 'number', value: '123.0' },
    },
  };
  render(
    <AppContext.Provider
      value={{ fields: [field, hidden], preferences: { roles: {}, shelfLifeMonths: 0 } } as any}
    >
      <LiquidEditor
        liquid={original}
        onClose={() => {}}
        onSaved={() => {
          throw new Error('must not save');
        }}
      />
    </AppContext.Provider>,
  );
  const name = await screen.findByRole('textbox', { name: 'Name' });
  fireEvent.change(name, { target: { value: 'Entwurf' } });
  fireEvent.change(screen.getByLabelText('Menge'), { target: { value: '2,5' } });
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
  const notice = await screen.findByRole('alert');
  expect(notice).toHaveTextContent('Nicht gespeichert');
  expect(notice).toHaveTextContent('Deine Eingaben bleiben erhalten.');
  expect(screen.getByRole('button', { name: 'Aktuellen Stand vergleichen' })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Entwurf');
  expect(screen.getByLabelText('Menge')).toHaveValue('2,5');
  expect(sent).toMatchObject({
    version: 3,
    name: 'Entwurf',
    values: { visible: { type: 'number', value: '2.5' } },
  });
  expect(sent.values.hidden).toBeUndefined();
});

const formField = (
  id: string,
  type: string,
  label: string,
  extra: Record<string, unknown> = {},
) => ({
  id,
  label,
  type,
  config: {},
  visibility: { form: true, detail: true, list: true, grid: true },
  version: 1,
  position: 0,
  required: false,
  archived: false,
  ...extra,
});
const formFields = [
  formField('notes', 'longtext', 'Notizen'),
  formField('amount', 'number', 'Menge', { config: { scale: 1, unit: 'ml' } }),
  formField('maker', 'text', 'Hersteller', { required: true, config: { defaultValue: 'Haus' } }),
  formField('tags', 'tags', 'Tags'),
];
function mountForm(props: Partial<Parameters<typeof LiquidEditor>[0]> = {}) {
  const sent: { url: string; method?: string; body: any }[] = [];
  const tags: any[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    if (init.method && init.method !== 'GET') sent.push({ url, method: init.method, body });
    if (url.endsWith('/tags') && init.method === 'POST') {
      const tag = { id: 'tag-' + tags.length, fieldId: 'tags', version: 1, ...body };
      tags.push(tag);
      return new Response(JSON.stringify(tag), { status: 201 });
    }
    if (url.endsWith('/tags')) return new Response(JSON.stringify({ items: tags }));
    return new Response(
      JSON.stringify({ id: 'saved', version: 1, values: {}, ...body, name: body?.name ?? 'x' }),
    );
  });
  const onSaved = vi.fn();
  render(
    <AppContext.Provider
      value={{ fields: formFields, preferences: { roles: {}, shelfLifeMonths: 0 } } as any}
    >
      <LiquidEditor onClose={() => {}} onSaved={onSaved} {...props} />
    </AppContext.Provider>,
  );
  return { sent, onSaved };
}

it('saves a new liquid with Enter in a one-line field, defaults and the Favorit checkbox', async () => {
  const { sent, onSaved } = mountForm();
  expect(screen.getByRole('dialog', { name: 'Liquid hinzufügen' })).toBeInTheDocument();
  const name = screen.getByRole('textbox', { name: 'Name' });
  expect(name).toHaveAttribute('aria-required', 'true');
  expect(screen.getByRole('textbox', { name: 'Hersteller' })).toHaveValue('Haus');
  expect(screen.getByRole('textbox', { name: 'Hersteller' })).toHaveAttribute('aria-required', 'true');
  fireEvent.change(name, { target: { value: 'Neu' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Favorit' }));
  // Enter in a multi-line field is a line break, not a save.
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Notizen' }), { key: 'Enter' });
  expect(sent).toHaveLength(0);
  fireEvent.keyDown(name, { key: 'Enter' });
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(sent).toEqual([
    {
      url: '/api/v1/liquids',
      method: 'POST',
      body: { name: 'Neu', favorite: true, values: { maker: { type: 'text', value: 'Haus' } } },
    },
  ]);
});

it('saves with Ctrl Enter anywhere and canonicalises numbers typed with a comma', async () => {
  const { sent, onSaved } = mountForm();
  fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Neu' } });
  fireEvent.change(screen.getByLabelText('Menge'), { target: { value: '2,5' } });
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Notizen' }), {
    key: 'Enter',
    ctrlKey: true,
  });
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(sent[0].body.values.amount).toEqual({ type: 'number', value: '2.5' });
});

it('names what is missing at the field instead of sending', async () => {
  const { sent } = mountForm();
  fireEvent.change(screen.getByLabelText('Menge'), { target: { value: 'viel' } });
  fireEvent.click(screen.getByRole('button', { name: 'Liquid anlegen' }));
  const name = screen.getByRole('textbox', { name: 'Name' });
  expect(name).toHaveAccessibleDescription('Namen eingeben. Er erscheint auf der Kachel.');
  expect(name).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByLabelText('Menge')).toHaveAccessibleDescription('Zahl eingeben.');
  await waitFor(() => expect(name).toHaveFocus());
  expect(sent).toHaveLength(0);
});

it('creates a tag from the form with Enter in its dialog without saving the liquid', async () => {
  const { sent, onSaved } = mountForm();
  fireEvent.click(await screen.findByRole('button', { name: 'Neuer Tag' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Neuer Tag' }));
  fireEvent.click(dialog.getByRole('radio', { name: 'Minze' }));
  const tagName = dialog.getByRole('textbox', { name: 'Name' });
  fireEvent.change(tagName, { target: { value: 'Frisch' } });
  fireEvent.keyDown(tagName, { key: 'Enter' });
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Neuer Tag' })).not.toBeInTheDocument(),
  );
  expect(sent).toEqual([
    {
      url: '/api/v1/fields/tags/tags',
      method: 'POST',
      body: { name: 'Frisch', paletteId: 'mint' },
    },
  ]);
  expect(await screen.findByRole('button', { name: 'Frisch' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(onSaved).not.toHaveBeenCalled();
});

it('duplicates under a copy name as a new liquid', async () => {
  const original = {
    id: 'orig',
    name: 'Mango',
    favorite: true,
    version: 5,
    createdAt: '',
    updatedAt: '',
    values: { maker: { type: 'text', value: 'Tropic' } },
  };
  const { sent, onSaved } = mountForm({ liquid: original, duplicate: true });
  expect(screen.getByRole('dialog', { name: 'Liquid duplizieren' })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Mango (Kopie)');
  fireEvent.click(screen.getByRole('button', { name: 'Liquid anlegen' }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(sent[0]).toMatchObject({
    url: '/api/v1/liquids',
    method: 'POST',
    body: { name: 'Mango (Kopie)', favorite: true, values: { maker: { value: 'Tropic' } } },
  });
  expect(sent[0].body.version).toBeUndefined();
});
