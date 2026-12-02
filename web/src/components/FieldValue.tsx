import type { Field, Scalar, Tag as TagT } from '../app/types';
import { formatDate, formatNumber } from '../features/fields/values';
import { Stars, Tag } from '../ui/display';
import { paletteColor } from './PalettePicker';
/** One stored value for reading: units, German dates and numbers, stars, tags, swatches. */
export function FieldValue({
  field,
  value,
  tags = [],
}: {
  field: Field;
  value: Scalar | undefined;
  tags?: TagT[];
}) {
  if (value === null || value === undefined) return <span className="muted">—</span>;
  switch (field.type) {
    case 'number':
      return (
        <span className="num">
          {formatNumber(String(value))}
          {field.config.unit ? ' ' + field.config.unit : ''}
        </span>
      );
    case 'date':
      return <time dateTime={String(value)}>{formatDate(String(value))}</time>;
    case 'boolean':
      return <>{value ? 'Ja' : 'Nein'}</>;
    case 'rating':
      return <Stars value={Number(value)} max={field.config.stars || 5} />;
    case 'image':
      return (
        <span className="liquid-image liquid-image--thumb">
          <img
            loading="lazy"
            src={'/api/v1/media/' + value + '?variant=thumbnail'}
            alt={field.label}
          />
        </span>
      );
    case 'color':
      return (
        <span className="inline-list color-value">
          <span className="swatch" style={{ backgroundColor: String(value) }} />
          <span className="num">{String(value)}</span>
        </span>
      );
    case 'select':
      return (
        <>{field.config.options?.find((o) => o.id === value)?.label || 'Option nicht verfügbar'}</>
      );
    case 'tags':
      return (
        <span className="tags">
          {(value as string[]).map((id) => {
            const t = tags.find((t) => t.id === id);
            return (
              <Tag
                key={id}
                name={t?.name || 'Tag nicht verfügbar'}
                color={paletteColor(t?.paletteId || 'slate')}
              />
            );
          })}
        </span>
      );
    default:
      return <span className="text-value">{String(value)}</span>;
  }
}
