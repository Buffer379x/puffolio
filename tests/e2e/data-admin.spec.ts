import { test, expect, addLiquid, type App } from './fixtures';
import { readFile } from 'node:fs/promises';
/** A settings section by its address; below 900 px its title is the page heading. */
const openSection = async (app: App, id: string, title: string) => {
  await app.page.goto(app.url + '/settings?section=' + id);
  await expect(app.page.getByRole('heading', { name: title, exact: true })).toBeVisible();
};
/** A trash row's action: buttons in the table, a menu in the rows below 720 px. */
const trashAction = async (app: App, name: string, action: 'Wiederherstellen' | 'Endgültig löschen') => {
  if (app.page.viewportSize()!.width < 720) {
    await app.page.getByRole('button', { name: `Aktionen für ${name}`, exact: true }).click();
    await app.page.getByRole('menuitem', { name: action, exact: true }).click();
  } else if (action === 'Wiederherstellen')
    await app.page.getByRole('button', { name: 'Wiederherstellen', exact: true }).click();
  else await app.page.getByRole('button', { name: `${name} endgültig löschen`, exact: true }).click();
};
test('real ZIP export/import preview and commit; trash restores and permanently deletes', async ({
  app,
}) => {
  let liquid = await addLiquid(app, 'Transfer');
  // A bookmark of 0.4.1 still lands on export and import.
  await openSection(app, 'data', 'Export und Import');
  await expect(app.page).toHaveURL(/section=export$/);
  const pending = app.page.waitForEvent('download');
  await app.page.getByRole('button', { name: 'Sammlung exportieren', exact: true }).click();
  const download = await pending;
  const bytes = await readFile((await download.path())!);
  expect(bytes.subarray(0, 2).toString()).toBe('PK');
  await app.page
    .getByLabel('Importdatei')
    .setInputFiles({ name: 'collection.zip', mimeType: 'application/zip', buffer: bytes });
  const d = app.page.getByRole('dialog', { name: 'Import prüfen', exact: true });
  await expect(d).toBeVisible();
  await d.getByRole('button', { name: '1 Liquid importieren', exact: true }).click();
  await expect(d).not.toBeVisible();
  expect((await (await app.api.get('/api/v1/liquids')).json()).total).toBe(2);
  await app.write('/liquids/' + liquid.id, 'DELETE', { version: liquid.version });
  await openSection(app, 'trash', 'Papierkorb');
  await trashAction(app, 'Transfer', 'Wiederherstellen');
  await expect(app.page.getByText('Der Papierkorb ist leer', { exact: true })).toBeVisible();
  liquid = await (await app.api.get('/api/v1/liquids/' + liquid.id)).json();
  await app.write('/liquids/' + liquid.id, 'DELETE', { version: liquid.version });
  await app.page.reload();
  await trashAction(app, 'Transfer', 'Endgültig löschen');
  const confirm = app.page.getByRole('dialog', { name: '„Transfer“ endgültig löschen?', exact: true });
  await confirm.getByRole('button', { name: 'Endgültig löschen', exact: true }).click();
  await expect(app.page.getByText('Der Papierkorb ist leer', { exact: true })).toBeVisible();
  expect((await app.api.get('/api/v1/liquids/' + liquid.id)).status()).toBe(404);
});
test('backup in the settings requires the administrator password', async ({ app }) => {
  await openSection(app, 'backup', 'Sicherung');
  await expect(app.page.getByRole('link', { name: 'Verwaltung' })).toHaveCount(0);
  await app.page.getByRole('button', { name: 'Sicherung herunterladen', exact: true }).click();
  const d = app.page.getByRole('dialog', { name: 'Sicherung herunterladen', exact: true });
  await d.getByLabel('Administratorpasswort').fill(app.password);
  const pending = app.page.waitForEvent('download');
  await d.getByRole('button', { name: 'Herunterladen', exact: true }).click();
  const bytes = await readFile((await (await pending).path())!);
  expect(bytes.subarray(0, 2).toString()).toBe('PK');
});
