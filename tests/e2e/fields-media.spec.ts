import { test, expect, fields, addLiquid, goto, syntheticPNG, type App } from './fixtures';
/** A settings section by its address; below 900 px its title is the page heading. */
const openSection = async (app: App, id: string, title: string) => {
  await app.page.goto(app.url + '/settings?section=' + id);
  await expect(app.page.getByRole('heading', { name: title, exact: true })).toBeVisible();
};
/** Waits until the dialog's opening animation (a slight zoom) is over. */
const settled = (dialog: import('@playwright/test').Locator) =>
  dialog.evaluate((node) =>
    Promise.all(
      node
        .getAnimations({ subtree: true })
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished),
    ),
  );
const nameField = (app: App) => app.page.getByRole('textbox', { name: 'Name', exact: true });
/** Editing goes through the detail, which every layout and device has. */
const editLiquid = async (app: App, name: string) => {
  await app.page.locator('[data-open]').filter({ hasText: name }).first().click();
  const detail = app.page.getByRole('dialog', { name, exact: true });
  await detail.getByRole('button', { name: 'Bearbeiten', exact: true }).click();
  await expect(app.page.getByRole('dialog', { name: 'Liquid bearbeiten', exact: true })).toBeVisible();
};
test('dynamic dates, false and zero work; required scalar backfill is explicit', async ({
  app,
}) => {
  await addLiquid(app, 'Vorhanden');
  await openSection(app, 'fields', 'Felder');
  await app.page.getByRole('button', { name: 'Feld hinzufügen', exact: true }).click();
  const d = app.page.getByRole('dialog', { name: 'Feld hinzufügen', exact: true });
  await d.getByRole('textbox', { name: 'Name', exact: true }).fill('Prüfdatum');
  await d.getByLabel('Typ', { exact: true }).selectOption('date');
  await d.getByRole('button', { name: 'Feld anlegen', exact: true }).click();
  await expect(d).not.toBeVisible();
  await app.page.getByRole('button', { name: 'Feld hinzufügen', exact: true }).click();
  await d.getByRole('textbox', { name: 'Name', exact: true }).fill('Geprüft');
  await d.getByLabel('Typ', { exact: true }).selectOption('boolean');
  await d.getByLabel('Pflichtfeld', { exact: true }).check();
  await d.getByLabel('Pflichtfeld für vorhandene Liquids').selectOption('backfill');
  await d.getByRole('combobox', { name: 'Auffüllwert', exact: true }).selectOption('false');
  await d.getByRole('button', { name: 'Feld anlegen', exact: true }).click();
  await expect(d).not.toBeVisible();
  const defs = await fields(app);
  const flag = defs.find((f) => f.label === 'Geprüft');
  const initial = (await (await app.api.get('/api/v1/liquids')).json()).items[0];
  expect(initial.values[flag.id].value).toBe(false);
  await goto(app, '/liquids');
  await app.page.getByRole('button', { name: 'Liquid hinzufügen', exact: true }).first().click();
  await nameField(app).fill('Datum und Null');
  await app.page.getByLabel('Prüfdatum', { exact: true }).fill('2028-02-29');
  await app.page.getByRole('combobox', { name: 'Geprüft', exact: true }).selectOption('false');
  await app.page.getByRole('textbox', { name: 'Nikotin', exact: true }).fill('0');
  await app.page.getByRole('button', { name: 'Liquid anlegen', exact: true }).click();
  await expect(app.page.getByRole('dialog')).not.toBeVisible();
  const saved = (await (await app.api.get('/api/v1/liquids?search=Datum')).json()).items[0];
  expect(saved.values[flag.id].value).toBe(false);
  expect(saved.values[defs.find((f) => f.label === 'Prüfdatum').id].value).toBe('2028-02-29');
  expect(saved.values[defs.find((f) => f.label === 'Nikotin').id].value).toBe('0.0');
});
test('new upload crops immediately; canceling recrop retains old immutable image reference', async ({
  app,
}) => {
  await goto(app, '/liquids');
  await app.page.getByRole('button', { name: 'Liquid hinzufügen', exact: true }).first().click();
  await nameField(app).fill('Bildtest');
  await app.page
    .getByLabel('Foto wählen', { exact: true })
    .setInputFiles({ name: 'synthetic.png', mimeType: 'image/png', buffer: syntheticPNG() });
  const crop = app.page.getByRole('dialog', { name: 'Bildausschnitt', exact: true });
  await expect(crop).toBeVisible();
  await crop.getByLabel('Zoom', { exact: true }).fill('2');
  await crop.getByLabel('Horizontal', { exact: true }).fill('0');
  await crop.getByRole('button', { name: 'Ausschnitt übernehmen', exact: true }).click();
  await expect(crop).not.toBeVisible();
  await app.page.getByRole('button', { name: 'Liquid anlegen', exact: true }).click();
  await expect(app.page.getByRole('dialog')).not.toBeVisible();
  const defs = await fields(app);
  const image = defs.find((f) => f.type === 'image');
  const liquid = (await (await app.api.get('/api/v1/liquids')).json()).items[0];
  const original = liquid.values[image.id].value;
  await editLiquid(app, 'Bildtest');
  await nameField(app).fill('Bildtest Entwurf');
  const cropOpener = app.page.getByRole('button', { name: 'Ausschnitt ändern', exact: true });
  await cropOpener.focus();
  await cropOpener.click();
  await crop.getByLabel('Zoom', { exact: true }).fill('3');
  await app.page.keyboard.press('Escape');
  await expect(crop).not.toBeVisible();
  await expect(
    app.page.getByRole('dialog', { name: 'Liquid bearbeiten', exact: true }),
  ).toBeVisible();
  await expect(nameField(app)).toHaveValue('Bildtest Entwurf');
  await expect(cropOpener).toBeFocused();
  await app.page.getByRole('button', { name: 'Änderungen speichern', exact: true }).click();
  await expect(app.page.getByRole('dialog')).not.toBeVisible();
  expect(
    (await (await app.api.get('/api/v1/liquids/' + liquid.id)).json()).values[image.id].value,
  ).toBe(original);
  await editLiquid(app, 'Bildtest Entwurf');
  await app.page.getByRole('button', { name: 'Ausschnitt ändern', exact: true }).click();
  await crop.getByLabel('Zoom', { exact: true }).fill('3');
  await crop.getByRole('button', { name: 'Ausschnitt übernehmen', exact: true }).click();
  await app.page.getByRole('button', { name: 'Änderungen speichern', exact: true }).click();
  await expect(app.page.getByRole('dialog')).not.toBeVisible();
  expect(
    (await (await app.api.get('/api/v1/liquids/' + liquid.id)).json()).values[image.id].value,
  ).not.toBe(original);
});
const preview = (app: { page: import('@playwright/test').Page }) =>
  app.page.getByRole('region', { name: 'Kachelvorschau', exact: true });
// The list is folded away; fields-layout.spec.ts opens it. Here only its content matters.
const previewOrder = (app: { page: import('@playwright/test').Page }) =>
  preview(app).locator('ol[aria-labelledby="card-preview-order"] li');
test('preview shows the card in field order', async ({ app, browser, server }) => {
  const defs = await fields(app);
  const tags = defs.find((f) => f.type === 'tags');
  await addLiquid(app, 'Echt', {
    [tags.id]: {
      type: 'tags',
      value: [
        (await app.write(`/fields/${tags.id}/tags`, 'POST', { name: 'Minze', paletteId: 'teal' }))
          .id,
      ],
    },
    [defs.find((f) => f.label === 'Nikotin').id]: { type: 'number', value: '3.0' },
  });
  // Two further fields on the card: they follow the field order below the fixed lines.
  for (const label of ['Status', 'Kaufdatum']) {
    const f = defs.find((x) => x.label === label);
    await app.write(`/fields/${f.id}`, 'PATCH', {
      version: f.version,
      visibility: { ...f.visibility, grid: true },
    });
  }
  await openSection(app, 'fields', 'Felder');
  await expect(preview(app).locator('.liquid-card .liquid-card__open')).toHaveText('Beispiel-Liquid');
  await expect(preview(app).locator('.liquid-image .liquid-image__bottle')).toBeVisible();
  await expect(previewOrder(app)).toHaveText([
    'Bild',
    'Name',
    'Hersteller',
    'Bewertung',
    'Nikotin',
    'Haltbarkeit',
    'Tags',
    'Status',
    'Kaufdatum',
  ]);
  // Kaufdatum moves past Status.
  await app.page.getByRole('button', { name: 'Aktionen für Kaufdatum', exact: true }).click();
  await app.page.getByRole('menuitem', { name: 'Nach oben', exact: true }).click();
  await expect(app.page.locator('.fields-table tbody tr').nth(6)).toContainText('Kaufdatum');
  await expect(previewOrder(app)).toHaveText([
    'Bild',
    'Name',
    'Hersteller',
    'Bewertung',
    'Nikotin',
    'Haltbarkeit',
    'Tags',
    'Kaufdatum',
    'Status',
  ]);
  const rowOrder = (scope: import('@playwright/test').Locator) =>
    scope.locator('.liquid-card__body').first().evaluate((body) => [
      ...[...body.children].map((row) => row.className),
      ...[...body.querySelectorAll('dt')].map((dt) => dt.textContent),
    ]);
  const inPreview = await rowOrder(preview(app));
  expect(inPreview.slice(-2)).toEqual(['Kaufdatum', 'Status']);
  await app.page.goto(app.url + '/liquids?view=grid');
  await expect(app.page.locator('main .liquid-card')).toHaveCount(1);
  expect(await rowOrder(app.page.locator('main'))).toEqual(inPreview);

  await openSection(app, 'fields', 'Felder');
  await app.page.getByRole('checkbox', { name: 'Nikotin: Kachel', exact: true }).click();
  await expect(previewOrder(app)).toHaveText([
    'Bild',
    'Name',
    'Hersteller',
    'Bewertung',
    'Haltbarkeit',
    'Tags',
    'Kaufdatum',
    'Status',
  ]);
  // Without images the card has no photo slot and no colour band: it starts with the name.
  const prefs = await (await app.api.get('/api/v1/preferences')).json();
  await app.write('/preferences', 'PUT', { ...prefs, images: false });
  await openSection(app, 'fields', 'Felder');
  await expect(preview(app).locator('.liquid-card--bare')).toBeVisible();
  await expect(preview(app).locator('.liquid-image')).toHaveCount(0);
  await expect(previewOrder(app).first()).toHaveText('Name');

  const context = await browser.newContext();
  const visitor = await context.newPage();
  await visitor.goto(server.url + '/settings');
  await expect(visitor.getByRole('heading', { name: 'Anmelden', exact: true })).toBeVisible();
  await expect(visitor.getByText('Kachelvorschau', { exact: true })).toHaveCount(0);
  await context.close();
});
test('preview card is for looking only', async ({ app }) => {
  await openSection(app, 'fields', 'Felder');
  const card = preview(app).locator('.liquid-card');
  await expect(card.locator('.photo-btn')).toBeVisible();
  expect(await card.evaluate((node) => !!node.closest('[inert]'))).toBe(true);
});
test('ticking a view box shows the field; a choice made in the view dialog is named', async ({
  app,
}) => {
  await openSection(app, 'fields', 'Felder');
  const hint = preview(app).getByText(/unter „Anzeige“ ausgeblendet/);
  await expect(hint).toHaveCount(0);
  await app.page.getByRole('checkbox', { name: 'Kaufdatum: Kachel', exact: true }).click();
  await expect(previewOrder(app).filter({ hasText: 'Kaufdatum' })).toHaveCount(1);
  await addLiquid(app, 'Echt');
  await app.page.goto(app.url + '/liquids?view=grid');
  await expect(app.page.locator('main .liquid-card dt', { hasText: 'Kaufdatum' })).toBeVisible();

  await app.page.getByRole('button', { name: 'Anzeige', exact: true }).click();
  await app.page.getByRole('menuitem', { name: 'Felder auf Kacheln wählen…', exact: true }).click();
  const view = app.page.getByRole('dialog', { name: 'Felder auf den Kacheln', exact: true });
  await view
    .getByRole('group', { name: 'Kachelfelder' })
    .getByLabel('Kaufdatum', { exact: true })
    .uncheck();
  await view.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(view).not.toBeVisible();
  await openSection(app, 'fields', 'Felder');
  await expect(previewOrder(app).filter({ hasText: 'Kaufdatum' })).toHaveCount(0);
  await expect(hint).toHaveText('In der Sammlung unter „Anzeige“ ausgeblendet: Kaufdatum');

  const list = app.page.getByRole('checkbox', { name: 'Kaufdatum: Liste', exact: true });
  await list.click();
  await expect(list).toBeChecked();
  // The tick shows at once and saves in the background; leave only once it is saved.
  await expect(app.page.getByRole('status').filter({ hasText: 'Gespeichert' })).toBeVisible();
  await app.page.goto(app.url + '/liquids?view=list');
  await app.page.getByRole('button', { name: 'Anzeige', exact: true }).click();
  await app.page.getByRole('menuitem', { name: 'Spalten wählen…', exact: true }).click();
  await expect(
    app.page
      .getByRole('dialog', { name: 'Spalten der Liste', exact: true })
      .getByRole('group', { name: 'Listenspalten' })
      .getByLabel('Kaufdatum', { exact: true }),
  ).toBeChecked();
});
test('a new palette colour is kept and reaches card and chart', async ({ app }) => {
  const mint = '#BDEBCB';
  /** The palette colour a tag mark or chart part is drawn from. */
  const colourOf = (locator: import('@playwright/test').Locator, property: string) =>
    locator.evaluate((node, p) => getComputedStyle(node).getPropertyValue(p).trim(), property);
  await goto(app, '/liquids');
  await app.page.getByRole('button', { name: 'Liquid hinzufügen', exact: true }).first().click();
  await nameField(app).fill('Frisch');
  await app.page.getByRole('button', { name: 'Neuer Tag', exact: true }).click();
  const tag = app.page.getByRole('dialog', { name: 'Neuer Tag', exact: true });
  await tag.getByRole('textbox', { name: 'Name', exact: true }).fill('Frischetag');
  await tag.getByRole('radio', { name: 'Minze', exact: true }).click();
  await tag.getByRole('button', { name: 'Tag anlegen', exact: true }).click();
  await expect(tag).not.toBeVisible();
  await app.page.getByRole('button', { name: 'Liquid anlegen', exact: true }).click();
  await expect(app.page.getByRole('dialog')).not.toBeVisible();
  await app.page.goto(app.url + '/liquids?view=grid');
  const badge = app.page.locator('main .liquid-card .tag').filter({ hasText: 'Frischetag' });
  await expect(badge).toBeVisible();
  expect(await colourOf(badge, '--tag')).toBe(mint);

  await openSection(app, 'tags', 'Tags');
  await app.page.getByRole('button', { name: 'Frischetag bearbeiten', exact: true }).click();
  const edit = app.page.getByRole('dialog', { name: 'Tag bearbeiten', exact: true });
  await expect(edit.getByRole('radio', { name: 'Minze', exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await edit.getByRole('button', { name: 'Abbrechen', exact: true }).click();

  const tagField = (await fields(app)).find((f) => f.type === 'tags');
  const { version } = await (await app.api.get('/api/v1/dashboard')).json();
  await app.write('/dashboard', 'PUT', {
    version,
    widgets: [
      { id: 'd', type: 'donut', title: 'Aromen', size: 'wide', fieldId: tagField.id, limit: 5 },
    ],
  });
  await goto(app, '/dashboard');
  // The first circle is the ring behind the parts; tag parts are deepened from their colour.
  await expect(app.page.locator('.donut circle').nth(1)).toHaveAttribute(
    'stroke',
    new RegExp(`^color-mix\\(in oklab, ${mint} `),
  );
  expect(await colourOf(app.page.locator('.donut .legend__swatch'), '--swatch')).toContain(mint);
});
for (const width of [1440, 620, 360, 320])
  test(`all colours fit the tag dialog at ${width} px and each stays a full target`, async ({
    app,
  }) => {
    await app.page.setViewportSize({ width, height: 800 });
    await openSection(app, 'tags', 'Tags');
    await app.page.getByRole('button', { name: 'Tag anlegen', exact: true }).first().click();
    const dialog = app.page.getByRole('dialog', { name: 'Neuer Tag', exact: true });
    const swatches = dialog.getByRole('group', { name: 'Farbe', exact: true }).getByRole('radio');
    await expect(swatches).toHaveCount(32);
    await settled(dialog);
    const geometry = await dialog.evaluate((node) => {
      const picker = node.querySelector('.palette')!;
      const boxes = [...picker.querySelectorAll('[role="radio"]')].map((b) =>
        b.getBoundingClientRect(),
      );
      return {
        dialogRight: node.getBoundingClientRect().right,
        overflow: picker.scrollWidth - picker.clientWidth,
        pageOverflow: document.documentElement.scrollWidth - innerWidth,
        right: Math.max(...boxes.map((box) => box.right)),
        columns: new Set(boxes.map((box) => box.left)).size,
        smallest: Math.min(...boxes.flatMap((box) => [box.width, box.height])),
        touch: matchMedia('(pointer: coarse)').matches,
      };
    });
    expect(geometry.columns).toBe(width <= 600 ? 4 : 8);
    // The spectrum reads row by row, the same on every size.
    const top = async (name: string) =>
      (await dialog.getByRole('radio', { name, exact: true }).boundingBox())!.y;
    const firstRow = await top('Rot');
    expect(await top('Mandarine')).toBe(firstRow);
    if (width <= 600) expect(await top('Orange')).toBeGreaterThan(firstRow);
    else expect(await top('Gelb')).toBe(firstRow);
    expect(await top('Grau')).toBeGreaterThan(await top('Immergrün'));
    // Phones 44 px; touch screens 40 px; with a mouse the design's 32 px swatch.
    expect(geometry.smallest).toBeGreaterThanOrEqual(width <= 600 ? 44 : geometry.touch ? 40 : 32);
    expect(geometry.right).toBeLessThanOrEqual(geometry.dialogRight);
    expect(geometry.overflow).toBeLessThanOrEqual(0);
    expect(geometry.pageOverflow).toBeLessThanOrEqual(0);
  });
