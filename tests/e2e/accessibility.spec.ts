import { test, expect, goto } from './fixtures';
// The phone drawer is gone: below 900 px a tab bar replaces the sidebar, which stays in the
// DOM and must then be out of reach for keyboard and screen readers, like the closed drawer.
test('native dialog Escape restores focus and the hidden sidebar is out of reach on phones', async ({
  app,
}) => {
  await app.page.setViewportSize({ width: 360, height: 800 });
  await goto(app, '/liquids');
  const opener = app.page.getByRole('button', { name: 'Liquid hinzufügen', exact: true }).first();
  await opener.click();
  await expect(
    app.page.getByRole('dialog', { name: 'Liquid hinzufügen', exact: true }),
  ).toBeVisible();
  await app.page.keyboard.press('Escape');
  await expect(app.page.getByRole('dialog')).not.toBeVisible();
  await expect(opener).toBeFocused();
  const nav = app.page.getByRole('navigation', { name: 'Hauptnavigation', exact: true });
  await expect(nav).toHaveCount(1);
  await expect(nav).toHaveClass(/tabbar/);
  await expect(nav.getByRole('link', { name: 'Sammlung', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  // Tab through the whole page: focus reaches the tab bar but never the hidden sidebar.
  const visited: { sidebar: boolean; tabbar: boolean }[] = [];
  await app.page.locator('body').focus();
  for (let i = 0; i < 30; i++) {
    await app.page.keyboard.press('Tab');
    visited.push(
      await app.page.evaluate(() => ({
        sidebar: !!document.activeElement?.closest('.sidebar'),
        tabbar: !!document.activeElement?.closest('.tabbar'),
      })),
    );
  }
  expect(visited.some((v) => v.sidebar)).toBe(false);
  expect(visited.some((v) => v.tabbar)).toBe(true);
  // The account menu took over the drawer's sign-out: Escape closes it and returns focus.
  const account = app.page.getByRole('button', { name: 'Konto: Testkonto', exact: true });
  await account.click();
  const menu = app.page.getByRole('menu', { name: 'Konto', exact: true });
  await expect(menu).toBeVisible();
  await app.page.keyboard.press('End');
  await expect(menu.getByRole('menuitem', { name: 'Abmelden', exact: true })).toBeFocused();
  await app.page.keyboard.press('Escape');
  await expect(menu).not.toBeVisible();
  await expect(account).toBeFocused();
  await app.page.setViewportSize({ width: 320, height: 800 });
  expect(await app.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
    true,
  );
});
