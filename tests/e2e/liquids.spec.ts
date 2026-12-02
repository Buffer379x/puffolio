import {
  test,
  expect,
  fields,
  addLiquid,
  editLiquid,
  goto,
  isPhone,
  switchView,
} from './fixtures';
test('view switch preserves page search sort and combined favorite/tag filters', async ({
  app,
}) => {
  const defs = await fields(app);
  const tagField = defs.find((f) => f.type === 'tags');
  const tag = await app.write('/fields/' + tagField.id + '/tags', 'POST', {
    name: 'Testtag',
    paletteId: 'teal',
  });
  for (let i = 0; i < 25; i++)
    await addLiquid(
      app,
      'Treffer ' + String(i).padStart(2, '0'),
      { [tagField.id]: { type: 'tags', value: [tag.id] } },
      true,
    );
  const filters = { fieldId: tagField.id, operator: 'all', value: [tag.id] };
  await goto(
    app,
    '/liquids?view=grid&search=Treffer&favorite=true&sort=name&direction=asc&page=2&pageSize=24&filters=' +
      encodeURIComponent(JSON.stringify(filters)),
  );
  const pages = app.page.getByRole('navigation', { name: 'Seiten', exact: true });
  const onPage2 = async () => {
    await expect(pages.getByRole('button', { name: 'Seite 2', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(pages).toContainText('25–25 von 25');
  };
  await onPage2();
  await expect(app.page.getByRole('button', { name: 'Treffer 24', exact: true })).toBeVisible();
  await switchView(app.page, 'Liste');
  await expect(app.page).toHaveURL(/view=list/);
  await onPage2();
  // A phone row's button also reads the tags after the name.
  await expect(
    app.page.getByRole('button', { name: 'Treffer 24', exact: !isPhone(app.page) }),
  ).toBeVisible();
  const params = new URL(app.page.url()).searchParams;
  expect(params.get('filters')).toBe(JSON.stringify(filters));
  expect(params.get('search')).toBe('Treffer');
  expect(params.get('favorite')).toBe('true');
  expect(params.get('sort')).toBe('name');
  if (isPhone(app.page)) {
    // Rows have no heart of their own; back on the cards the page is still the same.
    await switchView(app.page, 'Kacheln');
    await expect(app.page).toHaveURL(/view=grid/);
    await onPage2();
  }
  await app.page
    .getByRole('button', { name: 'Treffer 24: Favorit entfernen', exact: true })
    .click();
  await expect(app.page.getByRole('button', { name: 'Treffer 24', exact: true })).not.toBeVisible();
});
test('409 keeps visible draft and hidden field values survive subsequent edit', async ({ app }) => {
  const defs = await fields(app);
  const quantity = defs.find((f) => f.type === 'number');
  const text = defs.find((f) => f.type === 'text');
  const liquid = await addLiquid(app, 'Konflikt', {
    [quantity.id]: { type: 'number', value: '0.0' },
    [text.id]: { type: 'text', value: 'Versteckt' },
  });
  await app.write('/fields/' + text.id, 'PATCH', {
    ...text,
    visibility: { ...text.visibility, form: false },
  });
  await goto(app, '/liquids?view=grid');
  await editLiquid(app.page, 'Konflikt');
  const name = app.page.getByRole('textbox', { name: 'Name', exact: true });
  await name.fill('Mein Entwurf');
  await app.write('/liquids/' + liquid.id, 'PATCH', {
    version: liquid.version,
    name: 'Anderer Stand',
  });
  await app.page.getByRole('button', { name: 'Änderungen speichern', exact: true }).click();
  await expect(app.page.getByRole('alert').first()).toContainText(
    'Deine Eingaben bleiben erhalten',
  );
  await expect(name).toHaveValue('Mein Entwurf');
  // The current state is one click away and the draft stays as it is.
  await app.page.getByRole('button', { name: 'Aktuellen Stand vergleichen', exact: true }).click();
  await expect(
    app.page.getByRole('region', { name: 'Aktueller Stand', exact: true }),
  ).toContainText('Anderer Stand');
  await expect(name).toHaveValue('Mein Entwurf');
  await app.page.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  await app.page.getByRole('button', { name: 'Verwerfen', exact: true }).click();
  await expect(app.page.getByRole('dialog')).toHaveCount(0);
  await editLiquid(app.page, 'Anderer Stand');
  await expect(name).toHaveValue('Anderer Stand');
  await app.page.getByLabel(quantity.label, { exact: true }).fill('2,5');
  await app.page.getByRole('button', { name: 'Änderungen speichern', exact: true }).click();
  await expect(app.page.getByRole('dialog')).not.toBeVisible();
  const saved = await (await app.api.get('/api/v1/liquids/' + liquid.id)).json();
  expect(saved.values[text.id].value).toBe('Versteckt');
  expect(saved.values[quantity.id].value).toBe('2.5');
});
// Editing moved into the card's "…" menu. The design system keeps 44 px for touch only
// (32 px round photo buttons with a mouse, 40 px on touch); touch screens show no card menu
// and edit through the detail.
test('card offers editing as an icon with a full name and target', async ({ app }) => {
  await addLiquid(app, 'Testliquid');
  await goto(app, '/liquids?view=grid');
  const touch = await app.page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  const actions = app.page.getByRole('button', { name: 'Aktionen für Testliquid', exact: true });
  const heart = app.page.getByRole('button', {
    name: 'Testliquid als Favorit markieren',
    exact: true,
  });
  for (const icon of touch ? [heart] : [actions, heart]) {
    await expect(icon).toHaveText('');
    const box = (await icon.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(touch ? 40 : 32);
    expect(box.height).toBeGreaterThanOrEqual(touch ? 40 : 32);
  }
  if (touch) {
    await expect(actions).toBeHidden();
    await app.page.getByRole('button', { name: 'Testliquid', exact: true }).click();
    await app.page
      .getByRole('dialog', { name: 'Testliquid' })
      .getByRole('button', { name: 'Bearbeiten', exact: true })
      .click();
  } else {
    await actions.click();
    await app.page.getByRole('menuitem', { name: 'Bearbeiten', exact: true }).click();
  }
  await expect(
    app.page.getByRole('dialog', { name: 'Liquid bearbeiten', exact: true }),
  ).toBeVisible();
});
