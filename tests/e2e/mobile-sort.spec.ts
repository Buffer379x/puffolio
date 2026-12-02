import { test, expect, addField, addLiquid, goto } from './fixtures';
// The sort select and the two direction buttons became one menu button ("Sortierung: …")
// with the sort keys and both directions as menu items. Target heights follow the design
// system: 44 px on touch screens, the regular control and menu heights with a mouse.
test('mobile sorting keeps ordinary labels readable and long field names available', async ({
  app,
}) => {
  const label =
    'Sehr langer eigener Feldname für die Sortierung mit vollständig lesbarer Bezeichnung';
  const field = await addField(app, label, 'text');
  // An empty collection shows no toolbar.
  await addLiquid(app, 'Sortierprobe');
  const touch = await app.page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  const button = app.page.getByRole('button', { name: /^Sortierung: / });
  const menu = app.page.getByRole('menu', { name: 'Sortierung', exact: true });
  for (const width of [320, 360, 390]) {
    await app.page.setViewportSize({ width, height: 800 });
    await goto(app, '/liquids');
    const choose = async (item: string) => {
      await button.click();
      await expect(menu).toBeVisible();
      const geometry = await menu.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return {
          menu: { left: box.left, right: box.right },
          items: Array.from(el.querySelectorAll('[role^="menuitem"]')).map((item) => {
            const rect = item.getBoundingClientRect(),
              text = item.querySelector('span')!;
            return {
              text: text.textContent,
              height: rect.height,
              left: rect.left,
              right: rect.right,
              clipped:
                text.scrollWidth > text.clientWidth + 1 ||
                text.scrollHeight > text.clientHeight + 1,
            };
          }),
          scroll: document.documentElement.scrollWidth,
          viewport: innerWidth,
        };
      });
      expect(geometry.items.map((i) => i.text)).toEqual(
        expect.arrayContaining(['Name', 'Aufsteigend', 'Absteigend', label]),
      );
      expect(geometry.menu.left).toBeGreaterThanOrEqual(0);
      expect(geometry.menu.right).toBeLessThanOrEqual(width);
      for (const item of geometry.items) {
        expect(item.height + 0.5, item.text!).toBeGreaterThanOrEqual(touch ? 44 : 32);
        expect(item.clipped, item.text!).toBe(false);
        expect(item.left).toBeGreaterThanOrEqual(0);
        expect(item.right).toBeLessThanOrEqual(width);
      }
      expect(geometry.scroll).toBeLessThanOrEqual(geometry.viewport);
      await menu.getByRole('menuitemradio', { name: item, exact: true }).click();
      await expect(menu).toBeHidden();
    };
    for (const [item, direction] of [
      ['Aufsteigend', 'asc'],
      ['Absteigend', 'desc'],
    ]) {
      await choose(item);
      await expect
        .poll(() => new URL(app.page.url()).searchParams.get('direction'))
        .toBe(direction);
      const box = (await button.boundingBox())!;
      expect(box.height + 0.5).toBeGreaterThanOrEqual(touch ? 44 : 36);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(
        await app.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      ).toBe(true);
    }
    await choose(label);
    await expect
      .poll(() => new URL(app.page.url()).searchParams.get('sort'))
      .toBe('field:' + field.id);
    // The button shows only the icon on phones; its name carries the whole field name.
    await expect(button).toHaveAccessibleName(`Sortierung: ${label}, aufsteigend`);
    expect(await app.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});
