import { visualLineCount } from '../../web/src/test/textGeometry';
import { test, expect, fields, addField, addLiquid, goto, isPhone } from './fixtures';
test('visible labels and grouped field descriptions work with native controls', async ({ app }) => {
  await addField(app, 'Heute-Datum', 'date', { defaultToday: true });
  await goto(app, '/liquids');
  await app.page.getByRole('button', { name: 'Liquid hinzufügen', exact: true }).first().click();
  const dialog = app.page.getByRole('dialog', { name: 'Liquid hinzufügen', exact: true });
  // The required mark "*" (aria-hidden) is part of the visible label.
  await dialog
    .locator('label')
    .filter({ hasText: /^Name\*$/ })
    .click();
  const name = dialog.getByRole('textbox', { name: 'Name', exact: true });
  await expect(name).toBeFocused();
  await name.fill('Beschriftungstest');
  for (const name of ['Bewertung', 'Tags', 'Bild', 'Farbe'])
    await expect(dialog.getByRole('group', { name, exact: true })).toBeVisible();
  await dialog.getByRole('radio', { name: 'Bewertung: 3 von 5', exact: true }).focus();
  await app.page.keyboard.press('Space');
  await expect(
    dialog.getByRole('radio', { name: 'Bewertung: 3 von 5', exact: true }),
  ).toBeChecked();
  await expect(dialog.getByLabel('Heute-Datum', { exact: true })).toHaveAccessibleDescription(
    'Heute beim Anlegen',
  );
  await dialog
    .locator('label')
    .filter({ hasText: /^Nikotin$/ })
    .click();
  const quantity = dialog.getByLabel('Nikotin', { exact: true });
  await expect(quantity).toBeFocused();
  await quantity.fill('keine Zahl');
  await dialog.getByRole('button', { name: 'Liquid anlegen', exact: true }).click();
  await expect(quantity).toHaveAccessibleDescription('Zahl eingeben.');
  await expect(quantity).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.locator('label label')).toHaveCount(0);
  expect(
    await dialog.evaluate((el) =>
      Array.from(el.querySelectorAll<HTMLLabelElement>('label[for]')).every(
        (label) =>
          !!label.control &&
          ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(label.control.tagName),
      ),
    ),
  ).toBe(true);
});
test('typed table values stay unbroken, actions align and bounded scrolling reaches every column', async ({
  app,
}) => {
  const definitions = await fields(app);
  for (const field of definitions.filter((f) => !f.visibility.list)) {
    await app.write('/fields/' + field.id, 'PATCH', {
      ...field,
      visibility: { ...field.visibility, list: true },
    });
  }
  const values: Record<string, unknown> = {};
  for (const f of definitions) {
    let value: unknown;
    if (f.type === 'rating') value = 4;
    else if (f.type === 'number') value = f.config.scale ? '3.0' : '24';
    else if (f.type === 'date') value = '2026-11-03';
    else if (f.type === 'color') value = '#A1B2C3';
    else if (f.type === 'text') value = 'Beispielhersteller';
    else if (f.type === 'longtext')
      value =
        'Ein langer echter Text darf sinnvoll umbrechen und bleibt im Detail vollständig lesbar. '.repeat(
          8,
        );
    if (value !== undefined) values[f.id] = { type: f.type, value };
  }
  await addLiquid(app, 'Geometrie A', values);
  await addLiquid(app, 'Geometrie B', values);
  const prefs = await (await app.api.get('/api/v1/preferences')).json();
  await app.write('/preferences', 'PUT', { ...prefs, listFields: definitions.map((f) => f.id) });
  // 1512 px: the sidebar with labels; 1024 px: the icon rail, where this many columns no
  // longer fit and the table scrolls inside its frame; 360 px: rows instead of a table.
  for (const width of [1512, 1024, 360]) {
    await app.page.setViewportSize({ width, height: 900 });
    await goto(app, '/liquids?view=list');
    const touch = await app.page.evaluate(() => matchMedia('(pointer: coarse)').matches);
    if (isPhone(app.page)) {
      // Phones show rows instead of the table: no horizontal scrolling at all, values on
      // one line, selection through "Mehrere auswählen" with large enough check boxes.
      await expect(app.page.getByRole('table')).toHaveCount(0);
      const list = app.page.getByRole('list', { name: 'Liquids', exact: true });
      await expect(list.getByRole('listitem')).toHaveCount(2);
      const rows = await list.evaluate((el) =>
        Array.from(el.querySelectorAll('.row')).map((row) => {
          const box = row.getBoundingClientRect();
          const name = row.querySelector<HTMLElement>('.row__name')!;
          const number = row.querySelector<HTMLElement>('.row__sub .num')!;
          return {
            right: box.right,
            scroll: row.scrollWidth - row.clientWidth,
            nameLines:
              name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight),
            numberHeight: number.getBoundingClientRect().height,
            numberLine: parseFloat(getComputedStyle(number).lineHeight) || 20,
          };
        }),
      );
      for (const row of rows) {
        expect(row.right).toBeLessThanOrEqual(width);
        expect(row.scroll).toBeLessThanOrEqual(0);
        expect(row.nameLines).toBeLessThanOrEqual(2.05);
        expect(row.numberHeight).toBeLessThanOrEqual(row.numberLine + 1);
      }
      expect(
        await app.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      ).toBe(true);
      await app.page.getByRole('button', { name: 'Anzeige', exact: true }).click();
      await app.page
        .getByRole('menuitemcheckbox', { name: 'Mehrere auswählen', exact: true })
        .click();
      const a = app.page.getByRole('checkbox', { name: 'Geometrie A auswählen', exact: true });
      const label = a.locator('xpath=..');
      const hitbox = (await label.boundingBox())!;
      expect(hitbox.width).toBeGreaterThanOrEqual(40);
      expect(hitbox.height).toBeGreaterThanOrEqual(touch ? 44 : 40);
      await label.click({ position: { x: 2, y: 2 } });
      await expect(a).toBeChecked();
      await a.focus();
      await app.page.keyboard.press('Space');
      await expect(a).not.toBeChecked();
      continue;
    }
    await expect(app.page.getByRole('button', { name: 'Geometrie A', exact: true })).toBeVisible();
    const table = app.page.getByRole('table');
    const geometry = await table.evaluate((el) => {
      const textRects = (cell: Element) => {
        const rects: { top: number; bottom: number }[] = [];
        const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
          if (!node.textContent?.trim()) continue;
          // Text for screen readers only ("Kein Wert") has no visual line.
          if (node.parentElement?.closest('.visually-hidden')) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const rect of range.getClientRects())
            if (rect.width > 0.5 && rect.height > 0.5)
              rects.push({ top: rect.top, bottom: rect.bottom });
        }
        return rects;
      };
      return {
        headers: Array.from(el.querySelectorAll('thead th')).map(textRects),
        typed: Array.from(
          el.querySelectorAll(
            ['date', 'rating', 'number', 'color']
              .map((type) => `tbody tr:first-child td[data-type="${type}"]`)
              .join(','),
          ),
        ).map(textRects),
        textHeight:
          el
            .querySelector('tbody tr:first-child td[data-type="longtext"] .cell-text')
            ?.getBoundingClientRect().height || 0,
      };
    });
    expect(
      geometry.headers.every((rects) => visualLineCount(rects) <= 1),
      JSON.stringify(geometry),
    ).toBe(true);
    expect(geometry.typed.length).toBeGreaterThan(3);
    expect(
      // Ratings are drawn as icons and have no text line of their own.
      geometry.typed.every((rects) => visualLineCount(rects) <= 1),
      JSON.stringify(geometry),
    ).toBe(true);
    expect(geometry.textHeight).toBeGreaterThan(20);
    expect(geometry.textHeight).toBeLessThanOrEqual(61);
    // A table wider than its frame scrolls inside it, never the page.
    const scroll = app.page.locator('.table-wrap');
    const scrolls = await scroll.evaluate((el) => el.scrollWidth > el.clientWidth);
    if (width === 1024) expect(scrolls).toBe(true);
    expect(await app.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const selectAll = app.page.getByRole('checkbox', {
      name: 'Alle auf dieser Seite auswählen',
      exact: true,
    });
    const label = selectAll.locator('xpath=..');
    const hitbox = await label.boundingBox();
    // Design system: check box targets 40 px with a mouse, 44 px on touch.
    expect(hitbox!.width).toBeGreaterThanOrEqual(40);
    expect(hitbox!.height).toBeGreaterThanOrEqual(touch ? 44 : 40);
    await label.click({ position: { x: 2, y: 2 } });
    await expect(
      app.page.getByRole('checkbox', { name: 'Geometrie A auswählen', exact: true }),
    ).toBeChecked();
    await expect(
      app.page.getByRole('checkbox', { name: 'Geometrie B auswählen', exact: true }),
    ).toBeChecked();
    await selectAll.focus();
    await app.page.keyboard.press('Space');
    await expect(
      app.page.getByRole('checkbox', { name: 'Geometrie A auswählen', exact: true }),
    ).not.toBeChecked();
    await scroll.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
    });
    // Favourite and "…" menu; small buttons with a mouse, 40 px on touch.
    const buttons = table.locator('tbody tr').first().locator('.row-actions button');
    await expect(buttons).toHaveCount(2);
    const a = await buttons.nth(0).boundingBox(),
      b = await buttons.nth(1).boundingBox(),
      bounds = await scroll.boundingBox();
    expect(Math.abs(a!.y - b!.y)).toBeLessThan(1);
    expect(a!.width).toBeGreaterThanOrEqual(touch ? 40 : 28);
    expect(b!.width).toBeGreaterThanOrEqual(touch ? 40 : 28);
    expect(a!.x).toBeGreaterThanOrEqual(bounds!.x);
    expect(b!.x + b!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width);
    if (scrolls) {
      // The check box column and the name stay pinned at the left edge while scrolling.
      const row = table.locator('tbody tr').first();
      const check = (await row.locator('td.table__check').boundingBox())!;
      const pinned = (await row.locator('th.table__rowhead').boundingBox())!;
      expect(Math.abs(check.x - bounds!.x)).toBeLessThan(2);
      expect(Math.abs(pinned.x - (check.x + check.width))).toBeLessThan(2);
    }
  }
});
test('card rows line up across a row, whatever the name and values', async ({ app }) => {
  const defs = await fields(app);
  const byType = (type: string) => defs.find((f) => f.type === type);
  const purchase = defs.find((f) => f.label === 'Kaufdatum');
  const amount = await addField(app, 'Menge', 'number');
  const tagField = byType('tags');
  const tagIds: string[] = [];
  for (const name of ['Erdbeere', 'Vanillecreme', 'Waldmeister', 'Pfefferminze', 'Tabak'])
    tagIds.push(
      (await app.write(`/fields/${tagField.id}/tags`, 'POST', { name, paletteId: 'teal' })).id,
    );
  const complete = (tagged: string[]) => ({
    [byType('text').id]: { type: 'text', value: 'Hersteller' },
    [byType('rating').id]: { type: 'rating', value: 4 },
    [purchase.id]: { type: 'date', value: new Date().toISOString().slice(0, 10) },
    [tagField.id]: { type: 'tags', value: tagged },
    [amount.id]: { type: 'number', value: '3' },
  });
  const longName = 'Sehr langer Name '.repeat(7).trim();
  const unbroken = 'Donaudampfschifffahrtsgesellschaft'.repeat(3);
  await addLiquid(app, 'Kurz', complete(tagIds.slice(0, 1)));
  await addLiquid(app, longName, complete(tagIds));
  await addLiquid(app, unbroken, {
    ...complete(tagIds.slice(0, 2)),
    [byType('text').id]: { type: 'text', value: 'Ein sehr langer Hersteller '.repeat(6).trim() },
  });
  await addLiquid(app, 'Ohne Werte');
  await goto(app, '/liquids?view=grid');
  await expect(app.page.locator('article.liquid-card')).toHaveCount(4);
  const cards = await app.page.locator('article.liquid-card').evaluateAll((list) =>
    list.map((card) => {
      const name = card.querySelector<HTMLElement>('.liquid-card__open span')!;
      const box = card.getBoundingClientRect();
      return {
        top: box.top,
        height: box.height,
        rowTops: [...card.querySelector('.liquid-card__body')!.children].map(
          (row) => row.getBoundingClientRect().top,
        ),
        headHeight: card.querySelector('.liquid-card__head')!.getBoundingClientRect().height,
        nameHeight: name.getBoundingClientRect().height,
        lineHeight: parseFloat(getComputedStyle(name).lineHeight),
        clamped: name.scrollHeight > name.clientHeight,
        insideCard: [...card.querySelectorAll('.liquid-card__body > *')].every(
          (row) => row.getBoundingClientRect().right <= box.right + 0.5,
        ),
      };
    }),
  );
  const rows = Map.groupBy(cards, (card) => Math.round(card.top));
  expect([...rows.values()].some((row) => row.length > 1)).toBe(true);
  for (const row of rows.values()) {
    for (const card of row) {
      expect(card.rowTops.length).toBe(row[0].rowTops.length);
      card.rowTops.forEach((top, i) => expect(Math.abs(top - row[0].rowTops[i])).toBeLessThan(1));
      expect(Math.abs(card.height - row[0].height)).toBeLessThan(1);
      // The name block is as high as its neighbours', whatever the name's length.
      expect(Math.abs(card.headHeight - row[0].headHeight)).toBeLessThan(1);
    }
  }
  for (const card of cards) {
    // One or two lines of name; longer names are clamped (the cards share their grid rows,
    // so a short name no longer reserves a second line inside its own box).
    expect(card.nameHeight).toBeGreaterThanOrEqual(card.lineHeight - 1);
    expect(card.nameHeight).toBeLessThanOrEqual(2 * card.lineHeight + 1);
    expect(card.insideCard).toBe(true);
  }
  expect(cards.filter((card) => card.clamped).length).toBeGreaterThanOrEqual(2);
  const fullName = app.page.getByRole('button', { name: longName, exact: true });
  await expect(fullName).toHaveCount(1);
  await expect(fullName).toHaveAttribute('title', longName);
  const empty = app.page.locator('article.liquid-card').filter({ hasText: 'Ohne Werte' });
  await expect(empty.locator('.liquid-card__fields')).toContainText('—');
  await expect(empty.locator('.liquid-card__meta')).toContainText('—');
  await expect(empty.locator('.liquid-card__maker')).toHaveText('—');
  const overflow = await app.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
