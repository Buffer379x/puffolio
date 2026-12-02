import type { Field, Preferences } from '../../app/types';
/**
 * One line of a card below its name. The rows are the same for every card in a view.
 * `rating` and `number` share the meta line: the stars left, the number right.
 */
export type CardRow =
  | { kind: 'subtitle' | 'rating' | 'number' | 'tags'; field: Field }
  | { kind: 'data'; fields: Field[] }
  | { kind: 'shelf' };
export interface CardLayout {
  rows: CardRow[];
  /** Images are off or the image field is not chosen: the card has no photo. */
  stripped: boolean;
}
export function shownFields(fields: Field[], preferences: Preferences, view: 'grid' | 'list') {
  const chosen = view === 'grid' ? preferences.gridFields : preferences.listFields;
  return fields.filter(
    (f) =>
      !f.archived &&
      f.visibility[view] &&
      (preferences.images || f.type !== 'image') &&
      chosen.includes(f.id),
  );
}
export function shelfEnabled(preferences: Preferences) {
  return (
    !!preferences.roles.purchase &&
    (preferences.shelfLifeMonths > 0 || !!preferences.roles.shelfOverride)
  );
}
/** The main rating of a view: the rating role if shown, else the first rating shown. */
export function mainRating(shown: Field[], preferences: Preferences) {
  return (
    shown.find((f) => f.id === preferences.roles.rating && f.type === 'rating') ??
    shown.find((f) => f.type === 'rating')
  );
}
/**
 * The card rule, the same for every collection whatever its fields are:
 * name, the first text field as the subtitle, one meta line (main rating left, first number
 * right), the shelf meter, the first tag field, then every further field as label and value
 * in the field order. The image and colour roles have no line of their own.
 */
export function cardLayout(fields: Field[], preferences: Preferences): CardLayout {
  const { image, color } = preferences.roles;
  const shown = shownFields(fields, preferences, 'grid');
  const imageRole = fields.find((f) => f.id === image && !f.archived);
  const lines = shown.filter((f) => f.id !== image && f.id !== color);
  const subtitle = lines.find((f) => f.type === 'text');
  const rating = mainRating(lines, preferences);
  const number = lines.find((f) => f.type === 'number');
  const tags = lines.find((f) => f.type === 'tags');
  const rest = lines.filter((f) => ![subtitle, rating, number, tags].includes(f));
  const rows: CardRow[] = [];
  if (subtitle) rows.push({ kind: 'subtitle', field: subtitle });
  if (rating) rows.push({ kind: 'rating', field: rating });
  if (number) rows.push({ kind: 'number', field: number });
  if (shelfEnabled(preferences)) rows.push({ kind: 'shelf' });
  if (tags) rows.push({ kind: 'tags', field: tags });
  if (rest.length) rows.push({ kind: 'data', fields: rest });
  return {
    rows,
    stripped: !preferences.images || (!!imageRole && !shown.includes(imageRole)),
  };
}
