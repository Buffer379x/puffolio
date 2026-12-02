import { test, expect, addField, fields, goto } from './fixtures';
type App = Parameters<typeof goto>[0];
const preview = (app: App) => app.page.getByRole('region', { name: 'Kachelvorschau', exact: true });
/** The field section; below 900 px its title is the page heading instead of a second level. */
const openFields = async (app: App) => {
  await app.page.goto(app.url + '/settings?section=fields');
  await expect(app.page.getByRole('heading', { name: 'Felder', exact: true })).toBeVisible();
};
const openSettings = async (app: App, width: number, height: number) => {
  await app.page.setViewportSize({ width, height });
  await openFields(app);
  await expect(preview(app).locator('.liquid-card')).toBeVisible();
};
const geometry = (app: App) =>
  app.page.evaluate(() => {
    const scroll = document.querySelector('.fields-table-wrap[aria-label="Felder"]')!;
    const section = document.querySelector('section[aria-labelledby="card-preview-title"]')!;
    const lastRow = section.querySelector('.liquid-card__body')!.lastElementChild!.getBoundingClientRect();
    const a = scroll.getBoundingClientRect();
    const b = section.getBoundingClientRect();
    return {
      // The column with the table starts with its "Feld hinzufügen" bar.
      columnTop: document.querySelector('.fields-layout__main')!.getBoundingClientRect().top,
      tableRight: a.right,
      tableBottom: a.bottom,
      previewLeft: b.left,
      previewTop: b.top,
      lastRowBottom: lastRow.bottom,
      tableOverflow: scroll.scrollWidth - scroll.clientWidth,
      pageOverflow: document.documentElement.scrollWidth - innerWidth,
      height: innerHeight,
    };
  });
for (const [width, height] of [
  [1440, 900],
  [1280, 800],
  [1024, 768],
  [768, 1024],
  [820, 1180],
])
  test(`table and preview sit side by side at ${width} x ${height}`, async ({ app }) => {
    await openSettings(app, width, height);
    const g = await geometry(app);
    expect(g.previewLeft).toBeGreaterThanOrEqual(g.tableRight);
    expect(Math.abs(g.previewTop - g.columnTop)).toBeLessThanOrEqual(1);
    // Every line of the card is there at first sight, without scrolling.
    expect(g.lastRowBottom).toBeLessThanOrEqual(g.height);
    expect(g.tableOverflow).toBeLessThanOrEqual(0);
    expect(g.pageOverflow).toBeLessThanOrEqual(0);
  });
for (const [width, height] of [
  [901, 768],
  [600, 800],
  [360, 800],
  [640, 400], // 1280 x 800 at 200 % zoom
])
  test(`table and preview stack at ${width} x ${height}`, async ({ app }) => {
    await openSettings(app, width, height);
    const g = await geometry(app);
    expect(g.previewTop).toBeGreaterThanOrEqual(g.tableBottom);
    expect(g.pageOverflow).toBeLessThanOrEqual(0);
  });
for (const [width, height] of [
  [1280, 800],
  [768, 1024],
])
  test(`the preview stays in view while a long field list scrolls at ${width}`, async ({ app }) => {
    // Hidden on the card, so only the table grows.
    for (let i = 0; i < 20; i++)
      await app.write('/fields', 'POST', {
        label: `Zusatz ${i}`,
        type: 'text',
        visibility: { form: true, detail: true, list: true, grid: false },
        config: { filterable: true },
      });
    await openSettings(app, width, height);
    const before = await geometry(app);
    expect(before.tableBottom).toBeGreaterThan(height + 500);
    await app.page.evaluate(() => scrollTo(0, 800));
    await expect.poll(() => app.page.evaluate(() => scrollY)).toBeGreaterThan(700);
    const g = await geometry(app);
    expect(g.previewTop).toBeGreaterThanOrEqual(0);
    expect(g.lastRowBottom).toBeLessThanOrEqual(g.height);
    // Not hidden behind the top bar of the tablet layout.
    const onTop = await app.page.evaluate(() => {
      const section = document.querySelector('section[aria-labelledby="card-preview-title"]')!;
      const title = document.getElementById('card-preview-title')!.getBoundingClientRect();
      const hit = document.elementFromPoint(title.left + 4, title.top + title.height / 2);
      return !!hit && section.contains(hit);
    });
    expect(onTop).toBe(true);
  });
test('a card with many fields scrolls inside the preview', async ({ app }) => {
  for (let i = 0; i < 12; i++) await addField(app, `Kachelzeile ${i}`, 'text', {});
  await openSettings(app, 1280, 800);
  await expect(preview(app).locator('.liquid-card__field')).toHaveCount(12);
  await app.page.evaluate(() => scrollTo(0, 400));
  await expect.poll(() => app.page.evaluate(() => scrollY)).toBeGreaterThan(300);
  const box = await preview(app).boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(800);
  await preview(app).evaluate((node) => (node.scrollTop = node.scrollHeight));
  await expect(preview(app).locator('summary')).toBeInViewport();
});
test('a preview taller than the window scrolls by itself', async ({ app }) => {
  await openSettings(app, 1280, 500);
  const inner = await preview(app).evaluate((node) => ({
    overflow: node.scrollHeight - node.clientHeight,
    bottom: node.getBoundingClientRect().height,
  }));
  expect(inner.overflow).toBeGreaterThan(0);
  expect(inner.bottom).toBeLessThanOrEqual(500);
  // The page brings it fully into the window, then it scrolls by itself.
  await app.page.evaluate(() => scrollTo(0, 300));
  await expect.poll(() => app.page.evaluate(() => scrollY)).toBeGreaterThan(200);
  await preview(app).evaluate((node) => (node.scrollTop = node.scrollHeight));
  await expect(preview(app).locator('summary')).toBeInViewport();
});
test('a window of low height keeps the preview in the page flow', async ({ app }) => {
  await openSettings(app, 1280, 460);
  const position = await preview(app).evaluate((node) => getComputedStyle(node).position);
  expect(position).toBe('static');
});
test('a long field name wraps instead of pushing the table or page wider', async ({ app }) => {
  await addField(app, 'Sehrlangerfeldname'.repeat(5), 'text', {});
  await openSettings(app, 1024, 768);
  const g = await geometry(app);
  expect(g.tableOverflow).toBeLessThanOrEqual(0);
  expect(g.pageOverflow).toBeLessThanOrEqual(0);
  expect(g.previewLeft).toBeGreaterThanOrEqual(g.tableRight);
});
test('a box ticked in the table shows in the preview without moving the page', async ({ app }) => {
  await openSettings(app, 1280, 800);
  // Nikotin is the number on the card's meta line.
  const nicotine = preview(app).locator('.liquid-card__meta').getByText('1 mg/ml', { exact: true });
  await expect(nicotine).toBeVisible();
  await app.page.evaluate(() => scrollTo(0, 100));
  const y = await app.page.evaluate(() => scrollY);
  await app.page.getByRole('checkbox', { name: 'Nikotin: Kachel', exact: true }).click();
  await expect(nicotine).toHaveCount(0);
  expect(await app.page.evaluate(() => scrollY)).toBe(y);
});
test('the order is folded under the card and opens by keyboard', async ({ app }) => {
  await openSettings(app, 1280, 800);
  const list = preview(app).getByRole('list', { name: 'Reihenfolge', exact: true });
  await expect(list).toHaveCount(0);
  const summary = preview(app).locator('summary');
  await expect(summary).toHaveText('Reihenfolge');
  const box = await summary.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await summary.focus();
  await app.page.keyboard.press('Enter');
  await expect(list).toBeVisible();
  await expect(list.getByRole('listitem').first()).toHaveText('Bild');
  await expect(list.getByRole('listitem').filter({ hasText: 'Nikotin' })).toHaveCount(1);
  // Stays open when a change redraws the preview.
  await app.page.getByRole('checkbox', { name: 'Nikotin: Kachel', exact: true }).click();
  await expect(list.getByRole('listitem')).toHaveText([
    'Bild',
    'Name',
    'Hersteller',
    'Bewertung',
    'Haltbarkeit',
    'Tags',
  ]);
  await expect(list).toBeVisible();
});

const row = (app: App, label: string) =>
  app.page.locator('.fields-table tbody tr').filter({
    has: app.page.getByRole('button', { name: `${label} bearbeiten`, exact: true }),
  });
const openDialog = async (app: App, label: string) => {
  await openFields(app);
  await app.page.getByRole('button', { name: `${label} bearbeiten`, exact: true }).click();
  return app.page.getByRole('dialog', { name: `Feld „${label}“`, exact: true });
};
/** Waits until the dialog's opening animation (a slight zoom) is over. */
const settled = (dialog: ReturnType<App['page']['getByRole']>) =>
  dialog.evaluate((node) =>
    Promise.all(
      node
        .getAnimations({ subtree: true })
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished),
    ),
  );
/** Mouse controls are 36 px high, touch controls 44 px (DESIGN_SYSTEM.md, "Höhen"). */
const controlHeight = async (app: App) =>
  (await app.page.evaluate(() => matchMedia('(pointer: coarse)').matches)) ? 44 : 36;
test('the field table offers move, edit and archive but no delete', async ({ app }) => {
  await openFields(app);
  await expect(row(app, 'Nikotin').getByRole('button')).toHaveCount(2);
  await row(app, 'Nikotin').getByRole('button', { name: 'Aktionen für Nikotin', exact: true }).click();
  const menu = app.page.getByRole('menu', { name: 'Aktionen für Nikotin', exact: true });
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Bearbeiten',
    'Nach oben',
    'Nach unten',
    'Archivieren',
  ]);
  await expect(app.page.getByRole('button', { name: 'Nikotin löschen', exact: true })).toHaveCount(0);
  await expect(app.page.getByRole('menuitem', { name: /Löschen/ })).toHaveCount(0);
});
test('a field is archived and activated again from its dialog', async ({ app }) => {
  const dialog = await openDialog(app, 'Nikotin');
  await dialog.getByRole('button', { name: 'Archivieren', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(row(app, 'Nikotin')).toContainText('Archiviert');
  await expect(row(app, 'Nikotin').getByRole('checkbox').first()).toBeDisabled();

  const again = await openDialog(app, 'Nikotin');
  await expect(again.getByRole('button', { name: 'Archivieren', exact: true })).toHaveCount(0);
  await again.getByRole('button', { name: 'Wieder aktivieren', exact: true }).click();
  await expect(again).not.toBeVisible();
  await expect(row(app, 'Nikotin')).not.toContainText('Archiviert');
});
test('a field is deleted from its dialog after the warning', async ({ app }) => {
  const dialog = await openDialog(app, 'Nikotin');
  await dialog.getByRole('button', { name: 'Löschen', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  const warning = app.page.getByRole('dialog', {
    name: 'Feld „Nikotin“ endgültig löschen?',
    exact: true,
  });
  await expect(warning).toContainText('Kein Liquid hat einen Wert in diesem Feld.');

  await warning.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  await expect(warning).not.toBeVisible();
  await expect(row(app, 'Nikotin')).toHaveCount(1);

  await app.page.getByRole('button', { name: 'Nikotin bearbeiten', exact: true }).click();
  await dialog.getByRole('button', { name: 'Löschen', exact: true }).click();
  await warning.getByRole('button', { name: 'Endgültig löschen', exact: true }).click();
  await expect(warning).not.toBeVisible();
  await expect(row(app, 'Nikotin')).toHaveCount(0);
  // Focus moves to the field that took its place.
  await expect(app.page.getByRole('button', { name: 'Status bearbeiten', exact: true })).toBeFocused();
  expect((await fields(app)).some((f: { label: string }) => f.label === 'Nikotin')).toBe(false);
});
test('archive and delete wait while the dialog has unsaved changes', async ({ app }) => {
  const dialog = await openDialog(app, 'Nikotin');
  const archive = dialog.getByRole('button', { name: 'Archivieren', exact: true });
  const remove = dialog.getByRole('button', { name: 'Löschen', exact: true });
  await expect(archive).toBeEnabled();
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Stärke');
  await expect(archive).toBeDisabled();
  await expect(remove).toBeDisabled();
  await expect(dialog).toContainText('Erst speichern oder verwerfen');
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Nikotin');
  await expect(archive).toBeEnabled();
});
test('archive and delete share a row in the dialog on a phone', async ({ app }) => {
  await app.page.setViewportSize({ width: 360, height: 800 });
  const dialog = await openDialog(app, 'Nikotin');
  await settled(dialog);
  const archive = await dialog.getByRole('button', { name: 'Archivieren', exact: true }).boundingBox();
  const remove = await dialog.getByRole('button', { name: 'Löschen', exact: true }).boundingBox();
  expect(archive!.y).toBe(remove!.y);
  expect(archive!.height).toBeGreaterThanOrEqual(await controlHeight(app));
  expect(remove!.x).toBeGreaterThanOrEqual(archive!.x + archive!.width);
  const footer = await dialog.locator('.dialog__foot').boundingBox();
  expect(remove!.x + remove!.width).toBeLessThanOrEqual(footer!.x + footer!.width);
});
test('a new field has neither archive nor delete', async ({ app }) => {
  await openFields(app);
  await app.page.getByRole('button', { name: 'Feld hinzufügen', exact: true }).click();
  const dialog = app.page.getByRole('dialog', { name: 'Feld hinzufügen', exact: true });
  await expect(dialog.getByRole('button', { name: 'Feld anlegen', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Archivieren', exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Löschen', exact: true })).toHaveCount(0);
});
