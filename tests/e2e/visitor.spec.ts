import {
  test,
  expect,
  addLiquid,
  fields,
  goto,
  isPhone,
  editLiquid,
  switchView,
} from './fixtures';
const today = new Date();
const yearsAgo = (years: number) =>
  `${today.getFullYear() - years}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
test('visitors read, search, sort and switch views but cannot change anything', async ({
  app,
  browser,
  server,
}) => {
  const liquid = await addLiquid(app, 'Öffentlich', {}, true);
  await addLiquid(app, 'Zweites');
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(server.url + '/liquids');
  // The grid is the default view.
  await expect(page.locator('.liquid-card')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Öffentlich', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /hinzufügen/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /bearbeiten$/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Aktionen für/ })).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /Favorit entfernen|als Favorit markieren/i }),
  ).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Einstellungen' })).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  // A visitor's display choice stays in this browser and does not touch the owner's.
  const ownerView = (await (await app.api.get('/api/v1/preferences')).json()).view;
  expect(ownerView).toBe('grid');
  await switchView(page, 'Liste');
  // Phones show the list as rows instead of a table.
  const phone = isPhone(page);
  const list = phone
    ? page.getByRole('list', { name: 'Liquids', exact: true })
    : page.getByRole('table');
  const rows = phone ? list.getByRole('listitem') : page.locator('tbody tr');
  await expect(list).toBeVisible();
  await page.goto(server.url + '/liquids');
  await expect(list).toBeVisible();
  await expect(page.locator('.liquid-card')).toHaveCount(0);
  expect((await (await app.api.get('/api/v1/preferences')).json()).view).toBe(ownerView);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  const sortByName = async (direction: 'aufsteigend' | 'absteigend') => {
    if (!phone) return page.getByRole('button', { name: 'Liquid', exact: true }).click();
    // Rows have no column headers: the sort menu offers the same order.
    await page.getByRole('button', { name: /^Sortierung: / }).click();
    const item = direction === 'aufsteigend' ? 'Name' : 'Absteigend';
    await page.getByRole('menuitemradio', { name: item, exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Sortierung: Name, ' + direction, exact: true }),
    ).toBeVisible();
  };
  await sortByName('aufsteigend');
  await expect(rows.first()).toContainText('Öffentlich');
  await sortByName('absteigend');
  await expect(rows.first()).toContainText('Zweites');
  await page.getByLabel('Sammlung durchsuchen').fill('Öffentl');
  await expect(rows).toHaveCount(1);
  await page.getByRole('button', { name: 'Öffentlich', exact: true }).click();
  const detail = page.getByRole('dialog', { name: 'Öffentlich' });
  await expect(detail).toBeVisible();
  await expect(detail.getByText('Favorit', { exact: true })).toBeVisible();
  await expect(detail.getByRole('button', { name: 'Weitere Aktionen' })).toHaveCount(0);
  await expect(detail.getByRole('button', { name: 'Bearbeiten' })).toHaveCount(0);
  await expect(detail.getByRole('button', { name: /Favorit/ })).toHaveCount(0);
  await expect(detail.getByRole('radio')).toHaveCount(0);
  await expect(detail.getByRole('combobox')).toHaveCount(0);
  await detail.getByRole('button', { name: 'Schließen' }).click();
  await page.goto(server.url + '/dashboard');
  await expect(page.getByRole('heading', { name: 'Übersicht', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anpassen' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Zuletzt hinzugefügt' })).toBeVisible();
  const denied = await context.request.patch(server.url + '/api/v1/liquids/' + liquid.id, {
    headers: { Origin: server.url },
    data: { version: liquid.version, name: 'Angriff' },
  });
  expect(denied.status()).toBe(401);
  await context.close();
});
test('visitors sign in on request and settings stay behind the login', async ({
  app,
  browser,
  server,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(server.url + '/settings');
  await expect(page.getByRole('heading', { name: 'Anmelden', exact: true })).toBeVisible();
  // Visitors start in the collection (was the dashboard).
  await page.getByRole('link', { name: 'Ohne Anmeldung ansehen' }).click();
  await expect(page.getByRole('heading', { name: 'Sammlung', exact: true })).toBeVisible();
  await page.goto(server.url + '/login');
  await page.getByLabel('Benutzername').fill(app.username);
  await page.getByLabel('Passwort', { exact: true }).fill(app.password);
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Anpassen', exact: true })).toBeVisible();
  // The old "data" section split into export, trash and backup; its bookmark still works.
  await page.goto(server.url + '/settings?section=data');
  await expect(page.getByRole('heading', { name: 'Export und Import', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/section=export/);
  await page.goto(server.url + '/settings?section=backup');
  await expect(page.getByRole('heading', { name: 'Sicherung', exact: true })).toBeVisible();
  await page.goto(server.url + '/settings?section=trash');
  await expect(page.getByRole('heading', { name: 'Papierkorb', exact: true })).toBeVisible();
  await context.close();
});
test('shelf life drains from the purchase date and follows settings, overrides and status', async ({
  app,
}) => {
  const defs = await fields(app);
  const purchase = defs.find((f) => f.label === 'Kaufdatum');
  const override = defs.find((f) => f.label === 'Eigene Haltedauer');
  const status = defs.find((f) => f.label === 'Status');
  const used = status.config.options.find((o: any) => o.label === 'Aufgebraucht').id;
  const bought = (years: number) => ({ [purchase.id]: { type: 'date', value: yearsAgo(years) } });
  await addLiquid(app, 'Ein Jahr alt', bought(1));
  await addLiquid(app, 'Überlagert', bought(6));
  await addLiquid(app, 'Ohne Kaufdatum');
  await addLiquid(app, 'Kurz haltbar', {
    ...bought(1),
    [override.id]: { type: 'number', value: '24' },
  });
  await addLiquid(app, 'Leer', { ...bought(9), [status.id]: { type: 'select', value: used } });
  await goto(app, '/liquids?view=grid');
  const card = (name: string) => app.page.locator('.liquid-card').filter({ hasText: name });
  const meter = (name: string) => card(name).getByRole('meter', { name: 'Haltbarkeit' });
  await expect(meter('Ein Jahr alt')).toHaveAttribute('aria-valuenow', '80');
  await expect(meter('Kurz haltbar')).toHaveAttribute('aria-valuenow', '50');
  await expect(meter('Überlagert')).toHaveAttribute('aria-valuenow', '0');
  await expect(card('Überlagert').getByText('Abgelaufen')).toBeVisible();
  await expect(meter('Ohne Kaufdatum')).toHaveCount(0);
  await expect(meter('Leer')).toHaveCount(0);
  const width = await meter('Ein Jahr alt')
    .locator('.meter__fill')
    .evaluate((el) => el.style.width);
  expect(width).toBe('80%');
  // The form explains what an empty own value means, and a value overrides the default.
  await editLiquid(app.page, 'Ein Jahr alt');
  const form = app.page.getByRole('dialog', { name: 'Liquid bearbeiten' });
  await expect(form.getByLabel('Eigene Haltedauer', { exact: true })).toHaveAccessibleDescription(
    'Leer lassen für den Standard (60 Monate).',
  );
  await form.getByLabel('Eigene Haltedauer', { exact: true }).fill('24');
  await form.getByRole('button', { name: 'Änderungen speichern', exact: true }).click();
  await expect(meter('Ein Jahr alt')).toHaveAttribute('aria-valuenow', '50');
  await goto(app, '/settings?section=shelf');
  await app.page.getByLabel('Standardhaltedauer', { exact: true }).fill('2');
  await app.page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(app.page.getByRole('status').first()).toContainText('Haltbarkeit gespeichert');
  await goto(app, '/liquids?view=list&sort=shelf&direction=asc');
  const rows = isPhone(app.page)
    ? app.page.getByRole('list', { name: 'Liquids', exact: true }).getByRole('listitem')
    : app.page.locator('tbody tr');
  await expect(rows.first()).toContainText('Überlagert');
  await expect(rows.last().getByRole('meter')).toHaveCount(0);
  await goto(app, '/dashboard');
  const expired = app.page
    .getByRole('region', { name: 'Kennzahlen', exact: true })
    .locator('.stat')
    .filter({ has: app.page.locator('.stat__label', { hasText: 'Abgelaufen' }) });
  await expect(expired.locator('.stat__value')).toHaveText('1');
  const soon = app.page.getByRole('region', { name: 'Läuft bald ab', exact: true });
  await expect(soon).toBeVisible();
  await expect(soon.getByText('Leer', { exact: true })).toHaveCount(0);
  // Without a status assignment the used-up liquid counts again.
  await goto(app, '/settings?section=shelf');
  await app.page.getByLabel('Gilt als aufgebraucht', { exact: true }).selectOption('');
  await app.page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(app.page.getByRole('status').first()).toContainText('Haltbarkeit gespeichert');
  await goto(app, '/dashboard');
  await expect(expired.locator('.stat__value')).toHaveText('2');
});
test('new fields appear immediately and the whole card opens the detail', async ({ app }) => {
  await addLiquid(app, 'Kartenklick');
  await goto(app, '/settings?section=fields');
  await app.page.getByRole('button', { name: 'Feld hinzufügen', exact: true }).click();
  const d = app.page.getByRole('dialog');
  await d.getByRole('textbox', { name: 'Name', exact: true }).fill('Bezugsquelle');
  await d.getByRole('button', { name: 'Feld anlegen', exact: true }).click();
  await expect(d).not.toBeVisible();
  await goto(app, '/liquids?view=list');
  // The table gets a sortable column; phones show rows, whose sort menu offers the field.
  if (!isPhone(app.page))
    await expect(app.page.getByRole('button', { name: 'Bezugsquelle', exact: true })).toBeVisible();
  await app.page.getByRole('button', { name: /^Sortierung: / }).click();
  await expect(
    app.page.getByRole('menuitemradio', { name: 'Bezugsquelle', exact: true }),
  ).toBeVisible();
  await app.page.keyboard.press('Escape');
  await goto(app, '/liquids?view=grid');
  const image = app.page
    .locator('article.liquid-card')
    .filter({ hasText: 'Kartenklick' })
    .locator('.liquid-image');
  await expect(image).toBeVisible();
  const box = (await image.boundingBox())!;
  expect(Math.abs(box.width - box.height)).toBeLessThan(1);
  await app.page.mouse.click(box.x + box.width / 4, box.y + box.height / 2);
  await expect(app.page.getByRole('dialog', { name: 'Kartenklick' })).toBeVisible();
});
// Intended change: the detail moves a liquid to the trash without a confirmation; the toast's
// undo is the way back.
test('moving a liquid to the trash from the detail can be undone', async ({ app }) => {
  await addLiquid(app, 'Testflasche');
  await goto(app, '/liquids?view=grid');
  await app.page.getByRole('button', { name: 'Testflasche', exact: true }).click();
  const detail = app.page.getByRole('dialog', { name: 'Testflasche' });
  await detail.getByRole('button', { name: 'Weitere Aktionen', exact: true }).click();
  await app.page.getByRole('menuitem', { name: 'In Papierkorb', exact: true }).click();
  await expect(app.page.getByRole('dialog')).toHaveCount(0);
  await expect(app.page.getByText('Noch keine Liquids', { exact: true })).toBeVisible();
  await expect(app.page.locator('.toast')).toContainText('„Testflasche“ im Papierkorb');
  await app.page.locator('.toast').getByRole('button', { name: 'Rückgängig' }).click();
  await expect(app.page.locator('.liquid-card')).toHaveCount(1);
});
test('closing a detail leaves no focus ring around the list', async ({ app }) => {
  await addLiquid(app, 'Fokus');
  await goto(app, '/liquids?view=list');
  await app.page.getByRole('button', { name: 'Fokus', exact: true }).click();
  const detail = app.page.getByRole('dialog', { name: 'Fokus' });
  await detail.getByRole('button', { name: 'Schließen', exact: true }).click();
  await expect(detail).not.toBeVisible();
  expect(
    await app.page.evaluate(() => !!document.activeElement?.matches('.table-wrap, .rows')),
  ).toBe(false);
});
// Neighbouring key figures now form one band across the row; the other widgets still fill
// their rows by growing in proportion.
test('every dashboard row fills the width, whatever the widget sizes', async ({ app }) => {
  const size = app.page.viewportSize()!;
  test.skip(size.width < 1200, 'Rows only mix sizes on the desktop layout');
  // An empty collection shows the welcome instead of the widgets.
  await addLiquid(app, 'Füllung');
  const layout = await (await app.api.get('/api/v1/dashboard')).json();
  const widget = (id: string, type: string, sizing: string) => ({
    id,
    type,
    title: id,
    size: sizing,
  });
  await app.write('/dashboard', 'PUT', {
    version: layout.version,
    widgets: [
      widget('breit', 'recent', 'wide'),
      widget('klein', 'count', 'small'),
      widget('k1', 'count', 'small'),
      widget('k2', 'count', 'small'),
      widget('k3', 'count', 'small'),
      widget('k4', 'count', 'small'),
      widget('m1', 'expiring', 'medium'),
      widget('m2', 'shelfStatus', 'medium'),
    ],
  });
  await goto(app, '/dashboard');
  const band = app.page.getByRole('region', { name: 'Kennzahlen', exact: true });
  await expect(band.locator('.stat__label', { hasText: 'k4' })).toBeVisible();
  await expect(app.page.getByRole('heading', { name: 'm2', exact: true })).toBeVisible();
  const boxes = await app.page
    .locator('.widgets > *')
    .evaluateAll((slots) => slots.map((s) => s.getBoundingClientRect().toJSON()));
  const grid = await app.page.locator('.widgets').boundingBox();
  const rows = new Map<number, any[]>();
  for (const box of boxes) rows.set(box.top, [...(rows.get(box.top) || []), box]);
  // The wide widget alone, the band of five key figures, two medium widgets side by side.
  expect([...rows.values()].map((r) => r.length)).toEqual([1, 1, 2]);
  for (const row of rows.values())
    expect(Math.abs(row.at(-1).right - (grid!.x + grid!.width))).toBeLessThan(1);
  const stats = await band
    .locator('.stat')
    .evaluateAll((list) => list.map((s) => s.getBoundingClientRect().toJSON()));
  expect(stats).toHaveLength(5);
  expect(new Set(stats.map((s) => Math.round(s.top))).size).toBe(1);
  expect(Math.abs(stats.at(-1)!.right - (grid!.x + grid!.width))).toBeLessThan(2);
});
test('statistic widgets show donut, columns and shelf status', async ({ app }) => {
  const defs = await fields(app);
  const rating = defs.find((f) => f.type === 'rating');
  const purchase = defs.find((f) => f.label === 'Kaufdatum');
  const tags = defs.find((f) => f.type === 'tags');
  const tag = await app.write('/fields/' + tags.id + '/tags', 'POST', {
    name: 'Frucht',
    paletteId: 'orange',
  });
  await addLiquid(app, 'Statistik', {
    [rating.id]: { type: 'rating', value: 4 },
    [purchase.id]: { type: 'date', value: yearsAgo(0) },
    [tags.id]: { type: 'tags', value: [tag.id] },
  });
  const layout = await (await app.api.get('/api/v1/dashboard')).json();
  await app.write('/dashboard', 'PUT', {
    version: layout.version,
    widgets: [
      ...layout.widgets,
      { id: 'noten', type: 'ratings', title: 'Noten', size: 'medium', fieldId: rating.id },
      { id: 'beste', type: 'top', title: 'Beste', size: 'medium', fieldId: rating.id, limit: 3 },
    ],
  });
  await goto(app, '/dashboard');
  const panel = (name: string) => app.page.getByRole('region', { name, exact: true });
  // The ring has a background circle and one segment per tag.
  await expect(panel('Tags').locator('.donut circle')).toHaveCount(2);
  await expect(panel('Tags').locator('.legend')).toContainText('Frucht');
  await expect(panel('Käufe pro Monat').locator('.columns__bar')).toHaveCount(12);
  await expect(panel('Noten').locator('.columns__bar')).toHaveCount(5);
  await expect(panel('Haltbarkeit').locator('.stack-bar__seg')).toHaveCount(1);
  await expect(panel('Beste')).toContainText('Statistik');
  // Hidden chart tables must not stretch the page.
  expect(
    await app.page.evaluate(
      () =>
        document.documentElement.scrollHeight -
        Math.max(
          innerHeight,
          document.querySelector('main')!.getBoundingClientRect().bottom + scrollY,
        ),
    ),
  ).toBeLessThanOrEqual(1);
  await panel('Tags')
    .getByRole('button', { name: /Frucht/ })
    .click();
  await expect(app.page.getByRole('heading', { name: 'Sammlung', exact: true })).toBeVisible();
  await expect(
    app.page
      .getByRole('group', { name: 'Schnellfilter' })
      .getByRole('button', { name: 'Frucht', exact: true }),
  ).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
