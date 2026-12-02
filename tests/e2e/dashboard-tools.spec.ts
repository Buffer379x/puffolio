import { test, expect, addField, addLiquid, fields, goto, type App } from './fixtures';
test('duplicate date widgets save as whole layout and persist across reload; cancel discards draft', async ({
  app,
}) => {
  const dateA = await addField(app, 'Datum A', 'date'),
    dateB = await addField(app, 'Datum B', 'date');
  // An empty collection shows the welcome instead of the widgets.
  await addLiquid(app, 'Eins');
  await goto(app, '/dashboard');
  await app.page.getByRole('button', { name: 'Anpassen', exact: true }).click();
  const before = (await (await app.api.get('/api/v1/dashboard')).json()).widgets;
  for (const [field, title] of [
    [dateA, 'Erste Termine'],
    [dateB, 'Zweite Termine'],
  ] as const) {
    await app.page.getByRole('button', { name: 'Widget hinzufügen', exact: true }).click();
    const d = app.page.getByRole('dialog', { name: 'Widget hinzufügen', exact: true });
    await d.getByLabel('Inhalt', { exact: true }).selectOption('dates');
    await d.getByRole('textbox', { name: /^Titel/ }).fill(title);
    await d.getByLabel('Feld', { exact: true }).selectOption(field.id);
    await d.getByLabel('Zeitraum', { exact: true }).selectOption('custom');
    await d.getByLabel('Von', { exact: true }).fill('2026-01-01');
    await d.getByLabel('Bis', { exact: true }).fill('2028-12-31');
    await d.getByRole('button', { name: 'Übernehmen', exact: true }).click();
    await expect(d).not.toBeVisible();
  }
  await app.page.getByRole('button', { name: 'Zweite Termine anpassen', exact: true }).click();
  await app.page.getByRole('menuitem', { name: 'Nach vorne', exact: true }).click();
  await app.page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(app.page.getByRole('button', { name: 'Anpassen', exact: true })).toBeVisible();
  const saved = await (await app.api.get('/api/v1/dashboard')).json();
  const dates = (widgets: any[]) => widgets.filter((w) => w.type === 'dates').length;
  expect(dates(saved.widgets)).toBe(dates(before) + 2);
  expect(saved.widgets.length).toBe(before.length + 2);
  expect(saved.widgets.slice(-2).map((w: any) => w.title)).toEqual(['Zweite Termine', 'Erste Termine']);
  await app.page.reload();
  await expect(app.page.getByRole('heading', { name: 'Erste Termine', exact: true })).toBeVisible();
  await expect(
    app.page.getByRole('heading', { name: 'Zweite Termine', exact: true }),
  ).toBeVisible();
  await app.page.getByRole('button', { name: 'Anpassen', exact: true }).click();
  await app.page.getByRole('button', { name: 'Zweite Termine anpassen', exact: true }).click();
  await app.page.getByRole('menuitem', { name: 'Entfernen', exact: true }).click();
  await app.page.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  const discard = app.page.getByRole('dialog', {
    name: 'Änderungen an der Übersicht verwerfen?',
    exact: true,
  });
  await discard.getByRole('button', { name: 'Verwerfen', exact: true }).click();
  await expect(discard).not.toBeVisible();
  await expect(
    app.page.getByRole('heading', { name: 'Zweite Termine', exact: true }),
  ).toBeVisible();
  expect((await (await app.api.get('/api/v1/dashboard')).json()).widgets).toEqual(saved.widgets);
});
test('tool contains only image/title and the calculator never shows a result of older input', async ({
  app,
}) => {
  await goto(app, '/tools');
  const tool = app.page.locator('.tool-list > li');
  await expect(tool).toHaveCount(1);
  await expect(tool.getByRole('img')).toHaveCount(0);
  await tool.getByRole('link', { name: 'Nikotinrechner', exact: true }).click();
  await expect(app.page.getByRole('heading', { name: 'Nikotinrechner', exact: true })).toBeVisible();
  // The result follows the input while typing; there is no "Berechnen" that could lag behind.
  await expect(app.page.getByRole('button', { name: 'Berechnen', exact: true })).toHaveCount(0);
  const result = app.page.locator('.calculator__result [role="status"]');
  const value = (label: string) =>
    app.page.locator('.calc-hero__item').filter({ hasText: label }).locator('.calc-hero__value');
  await app.page.getByLabel('Flaschenmenge', { exact: true }).fill('120');
  await app.page.getByLabel('Aroma', { exact: true }).fill('10');
  await app.page.getByLabel('Nikotinshots', { exact: true }).fill('20');
  await app.page.getByLabel('Stärke der Shots', { exact: true }).fill('20');
  await expect(value('Nikotinstärke')).toHaveText('3,333mg/ml');
  await expect(value('Base hinzufügen')).toHaveText('90ml');
  await expect(app.page.getByLabel('Einheit der Shotstärke')).toHaveCount(0);
  await expect(app.page.getByText(/mg\/l\b/)).toHaveCount(0);
  await app.page.getByLabel('Stärke der Shots', { exact: true }).fill('18');
  await expect(result).not.toContainText('3,333');
  await expect(value('Nikotinstärke')).toHaveText('3mg/ml');
  await app.page.getByLabel('Nikotinshots', { exact: true }).fill('110');
  await expect(value('Base hinzufügen')).toHaveText('0ml');
  await app.page.getByLabel('Nikotinshots', { exact: true }).fill('111');
  // Too much: the message stands at the field and no result of the earlier input stays.
  await expect(app.page.getByLabel('Nikotinshots', { exact: true })).toHaveAccessibleDescription(
    /überschreiten/,
  );
  await expect(app.page.getByRole('alert').first()).toContainText('überschreiten');
  await expect(value('Base hinzufügen')).toHaveCount(0);
  await expect(result).toContainText('Noch kein Ergebnis');
  expect((await (await app.api.get('/api/v1/liquids')).json()).total).toBe(0);
});
test('key figures sit on the same surface as every other widget', async ({ app }) => {
  await addLiquid(app, 'Eins');
  await goto(app, '/dashboard');
  const surface = (locator: import('@playwright/test').Locator) =>
    locator.evaluate((node) => {
      const s = getComputedStyle(node);
      return {
        background: s.backgroundColor,
        border: `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}`,
        radius: s.borderTopLeftRadius,
      };
    });
  // Neighbouring key figures form one band.
  const band = app.page.getByRole('region', { name: 'Kennzahlen', exact: true });
  await expect(band.locator('.stat__label')).toHaveText(['Liquids', 'Favoriten', 'Bewertung', 'Abgelaufen']);
  const reference = await surface(app.page.getByRole('region', { name: 'Zuletzt hinzugefügt', exact: true }));
  expect(await surface(band)).toEqual(reference);
  const look = (label: string) =>
    band
      .locator('.stat')
      .filter({ has: app.page.locator('.stat__label', { hasText: label }) })
      .evaluate((stat) =>
        ['.stat__label', '.stat__value'].map((part) => {
          const s = getComputedStyle(stat.querySelector(part)!);
          return [s.fontSize, s.fontWeight, s.color];
        }),
      );
  const figure = await look('Liquids');
  expect(await look('Favoriten')).toEqual(figure);
  expect(await look('Abgelaufen')).toEqual(figure);
});
async function taggedLiquids(app: App, count: number) {
  const tagField = (await fields(app)).find((f) => f.type === 'tags');
  const tag = await app.write(`/fields/${tagField.id}/tags`, 'POST', {
    name: 'Testtag',
    paletteId: 'teal',
  });
  for (let i = 0; i < count; i++)
    await addLiquid(app, 'Liquid ' + i, { [tagField.id]: { type: 'tags', value: [tag.id] } });
  return tagField;
}
/**
 * The ring is drawn in a 100-unit viewBox, so its size follows from the SVG's on-screen scale.
 * Since the redesign every donut is a fixed 128 px ring (the shared Donut); what matters is
 * that it keeps that size, is not clipped and that its row still fills the width.
 */
const donutGeometry = (app: App, title: string) =>
  app.page.getByRole('region', { name: title, exact: true }).evaluate((widget) => {
    const svg = widget.querySelector<SVGSVGElement>('.donut svg')!;
    const scale = svg.getScreenCTM()!;
    const ring = svg.getBoundingClientRect();
    const body = widget.querySelector('.widget__body')!.getBoundingClientRect();
    const own = widget.getBoundingClientRect();
    const grid = widget.parentElement!.getBoundingClientRect();
    const row = [...widget.parentElement!.children]
      .filter((el) => el.matches('.widget'))
      .map((el) => el.getBoundingClientRect())
      .filter((box) => Math.abs(box.top - own.top) < 1);
    return {
      ring: 100 * Math.hypot(scale.a, scale.b),
      clipped:
        ring.left < body.left - 0.5 ||
        ring.right > body.right + 0.5 ||
        ring.top < body.top - 0.5 ||
        ring.bottom > body.bottom + 0.5,
      rowStart: Math.min(...row.map((box) => box.left)) - grid.left,
      rowEnd: grid.right - Math.max(...row.map((box) => box.right)),
      neighbours: row.length - 1,
      // Widgets of a row are equally high.
      heights: new Set(row.map((box) => Math.round(box.height))).size,
    };
  });
test('donut keeps its fixed size beside a taller neighbour and the row fills the width', async ({
  app,
}) => {
  await taggedLiquids(app, 6);
  await app.page.setViewportSize({ width: 1440, height: 1000 });
  await goto(app, '/dashboard');
  await expect(app.page.locator('.donut')).toBeVisible();
  const g = await donutGeometry(app, 'Tags');
  expect(g.neighbours).toBe(1);
  expect(g.heights).toBe(1);
  expect(Math.abs(g.ring - 128)).toBeLessThanOrEqual(1);
  expect(g.clipped).toBe(false);
  expect(Math.abs(g.rowStart)).toBeLessThanOrEqual(1);
  expect(Math.abs(g.rowEnd)).toBeLessThanOrEqual(1);
});
test('donut keeps its size alone in a row and on a phone', async ({ app }) => {
  const tagField = await taggedLiquids(app, 2);
  const { version } = await (await app.api.get('/api/v1/dashboard')).json();
  await app.write('/dashboard', 'PUT', {
    version,
    widgets: [
      { id: 'solo', type: 'donut', title: 'Solo', size: 'wide', fieldId: tagField.id, limit: 5 },
    ],
  });
  await app.page.setViewportSize({ width: 1440, height: 1000 });
  await goto(app, '/dashboard');
  await expect(app.page.locator('.donut')).toBeVisible();
  const wide = await donutGeometry(app, 'Solo');
  expect(Math.abs(wide.ring - 128)).toBeLessThanOrEqual(1);
  expect(wide.clipped).toBe(false);
  expect(Math.abs(wide.rowStart)).toBeLessThanOrEqual(1);
  expect(Math.abs(wide.rowEnd)).toBeLessThanOrEqual(1);
  await app.page.setViewportSize({ width: 360, height: 800 });
  await expect.poll(async () => (await donutGeometry(app, 'Solo')).rowEnd).toBeLessThanOrEqual(1);
  const phone = await donutGeometry(app, 'Solo');
  expect(Math.abs(phone.ring - 128)).toBeLessThanOrEqual(1);
  expect(phone.clipped).toBe(false);
  expect(Math.abs(phone.rowStart)).toBeLessThanOrEqual(1);
  const overflow = await app.page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
test('recently added keeps its rows aligned for any name length', async ({ app }) => {
  const longName = 'Sehr langer Name '.repeat(7).trim();
  await addLiquid(app, 'Kurz');
  await addLiquid(app, longName);
  await addLiquid(app, 'Donaudampfschifffahrtsgesellschaft'.repeat(3));
  await app.page.setViewportSize({ width: 1440, height: 1000 });
  await goto(app, '/dashboard');
  const items = app.page
    .getByRole('region', { name: 'Zuletzt hinzugefügt', exact: true })
    .locator('.shelf-item');
  await expect(items).toHaveCount(3);
  const cards = await items.evaluateAll((list) =>
    list.map((card) => {
      const name = card.querySelector<HTMLElement>('.shelf-item__name')!;
      return {
        subtitleTop: card.querySelector('.shelf-item__sub')!.getBoundingClientRect().top,
        ratingTop: card.lastElementChild!.getBoundingClientRect().top,
        nameHeight: name.getBoundingClientRect().height,
        lineHeight: parseFloat(getComputedStyle(name).lineHeight),
        width: name.getBoundingClientRect().right <= card.getBoundingClientRect().right + 0.5,
      };
    }),
  );
  for (const card of cards) {
    expect(Math.abs(card.subtitleTop - cards[0].subtitleTop)).toBeLessThan(1);
    expect(Math.abs(card.ratingTop - cards[0].ratingTop)).toBeLessThan(1);
    // One line, cut with an ellipsis; the full name is in the title.
    expect(Math.abs(card.nameHeight - card.lineHeight)).toBeLessThan(1);
    expect(card.width).toBe(true);
  }
  await expect(items.locator('.shelf-item__name').filter({ hasText: longName })).toHaveAttribute(
    'title',
    longName,
  );
  const empty = items.filter({ hasText: 'Kurz' });
  await expect(empty.locator('.shelf-item__sub')).toHaveText('—');
  await expect(empty.locator('.shelf-item__open + *')).toHaveText('—Keine Bewertung');
});
