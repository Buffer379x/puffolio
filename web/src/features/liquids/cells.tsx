import type { CSSProperties } from 'react';
import type { Field, Liquid, Preferences, Scalar, Tag } from '../../app/types';
import { Badge, Stars, TagList } from '../../ui/display';
import { formatDate, formatNumber } from '../fields/values';

/** The stored value of a field; an empty tag list counts as no value. */
export function valueOf(liquid: Liquid, id: string | undefined): Scalar | undefined {
  if (!id) return undefined;
  const stored = liquid.values[id]?.value;
  return Array.isArray(stored) && !stored.length ? null : stored;
}

/** Used up: the status field holds the option chosen for "aufgebraucht" in the settings. */
export function isConsumed(liquid: Liquid, preferences: Preferences) {
  const status = preferences.roles.status;
  return !!status && !!preferences.consumedOption && valueOf(liquid, status) === preferences.consumedOption;
}

/** A value as plain text, for subtitles and single lines. Empty is "". */
export function valueText(field: Field, value: Scalar | undefined, tags: Tag[] = []): string {
  if (value === null || value === undefined || value === '') return '';
  switch (field.type) {
    case 'number':
      return formatNumber(String(value)) + (field.config.unit ? ' ' + field.config.unit : '');
    case 'date':
      return formatDate(String(value));
    case 'boolean':
      return value ? 'Ja' : 'Nein';
    case 'rating':
      return `${value} von ${field.config.stars || 5}`;
    case 'select':
      return field.config.options?.find((o) => o.id === value)?.label || 'Option nicht verfügbar';
    case 'tags':
      return (value as string[])
        .map((id) => tags.find((t) => t.id === id)?.name || 'Tag nicht verfügbar')
        .join(', ');
    case 'image':
      return field.label;
    default:
      return String(value);
  }
}

const dash = (
  <span className="muted">
    <span aria-hidden="true">—</span>
    <span className="visually-hidden">Kein Wert</span>
  </span>
);

/**
 * One field value in a table cell, a row or a card line. Ratings are stars, tags two tags
 * and "+n", the status a badge; nothing is a dash, never an empty cell that reads as zero.
 */
export function CellValue({
  field,
  liquid,
  tags = [],
  status,
  maxTags = 2,
}: {
  field: Field;
  liquid: Liquid;
  tags?: Tag[];
  /** The status role field shows its option as a badge. */
  status?: boolean;
  maxTags?: number;
}) {
  const value = valueOf(liquid, field.id);
  if (value === null || value === undefined || value === '') return dash;
  switch (field.type) {
    case 'rating':
      return <Stars value={Number(value)} max={field.config.stars || 5} />;
    case 'tags':
      return <TagList ids={value as string[]} tags={tags} max={maxTags} />;
    case 'select':
      return status ? <Badge>{valueText(field, value)}</Badge> : <>{valueText(field, value)}</>;
    case 'date':
      return <time dateTime={String(value)}>{valueText(field, value)}</time>;
    case 'number':
      return <span className="num">{valueText(field, value)}</span>;
    case 'color':
      return (
        <span className="color-cell">
          <span
            className="color-cell__swatch"
            style={{ '--swatch': String(value) } as CSSProperties}
            aria-hidden="true"
          />
          {String(value)}
        </span>
      );
    case 'image':
      return (
        <img
          className="field-thumb"
          loading="lazy"
          decoding="async"
          src={'/api/v1/media/' + value + '?variant=thumbnail'}
          alt={field.label}
        />
      );
    case 'longtext':
      return <span className="cell-text" title={String(value)}>{String(value)}</span>;
    default:
      return <>{valueText(field, value, tags)}</>;
  }
}
