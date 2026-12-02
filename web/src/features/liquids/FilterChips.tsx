import type { ReactNode } from 'react';
import type { Field, Filter, Scalar, Tag } from '../../app/types';
import { Icon } from '../../ui/icons';
import { formatDate, formatDecimal } from '../fields/values';
import { filterOperatorLabels, isFilterStructure } from './FilterBuilder';

function removeCondition(filter: Filter, path: number[]): Filter | undefined {
  if (!path.length) return undefined;
  const [index, ...rest] = path;
  const conditions = (filter.conditions || []).flatMap((child, i) => {
    const remaining = i === index ? removeCondition(child, rest) : child;
    return remaining ? [remaining] : [];
  });
  return conditions.length ? { ...filter, conditions } : undefined;
}

/** An active filter as a chip; its button removes it. The text says what is filtered. */
export function ActiveChip({
  label,
  onRemove,
  removeLabel = 'Filter entfernen: ' + label,
}: {
  label: string;
  onRemove: () => void;
  removeLabel?: string;
}) {
  return (
    <span className="chip chip--active">
      {label}
      <button type="button" className="chip__remove" aria-label={removeLabel} onClick={onRemove}>
        <Icon name="close" size="sm" />
      </button>
    </span>
  );
}

/** Formats one condition for its chip, e.g. "Nikotin Mindestens 3 mg/ml". */
export function conditionLabel(condition: Filter, fields: Field[], tags: Tag[]) {
  const field = fields.find((f) => f.id === condition.fieldId);
  const format = (value: Scalar | undefined): string => {
    if (value === undefined || value === null) return '';
    if (typeof value === 'boolean') return value ? 'Ja' : 'Nein';
    if (Array.isArray(value))
      return value
        .map(
          (id) =>
            tags.find((t) => t.id === id)?.name ||
            field?.config.options?.find((o) => o.id === id)?.label ||
            id,
        )
        .join(', ');
    if (field?.type === 'number')
      return formatDecimal(String(value)) + (field.config.unit ? ' ' + field.config.unit : '');
    if (field?.type === 'date') return formatDate(String(value));
    if (field?.type === 'select')
      return field.config.options?.find((o) => o.id === value)?.label || String(value);
    return String(value);
  };
  return [
    condition.fieldId === 'favorite' ? 'Favorit' : field?.label || 'Feld nicht verfügbar',
    filterOperatorLabels[condition.operator || ''] || condition.operator,
    format(condition.value),
    condition.value2 !== undefined && condition.value2 !== null ? 'bis ' + format(condition.value2) : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * The own conditions as removable chips. Removing one keeps the AND/OR groups as they are;
 * a group shows its link when it is not the plain AND of the whole filter.
 */
export function FilterChips({
  value,
  fields,
  tags,
  onChange,
}: {
  value: Filter;
  fields: Field[];
  tags: Tag[];
  onChange: (value: Filter | undefined) => void;
}) {
  if (!isFilterStructure(value))
    return (
      <ActiveChip
        label="Ungültiger Feldfilter"
        removeLabel="Ungültigen Feldfilter entfernen"
        onRemove={() => onChange(undefined)}
      />
    );
  const render = (condition: Filter, path: number[]): ReactNode => {
    if (condition.op) {
      const label = condition.op === 'and' ? 'Alle Bedingungen (UND)' : 'Eine Bedingung (ODER)';
      const children = condition.conditions?.map((child, i) => render(child, [...path, i]));
      const plain =
        !path.length && condition.op === 'and' && !condition.conditions?.some((c) => c.op);
      if (plain) return <span key="root" style={{ display: 'contents' }}>{children}</span>;
      return (
        <span className="chip-group" role="group" aria-label={label} key={path.join('.') || 'root'}>
          <span className="chip-group__label">{label}</span>
          {children}
        </span>
      );
    }
    const label = conditionLabel(condition, fields, tags);
    return (
      <ActiveChip
        key={path.join('.')}
        label={label}
        onRemove={() => onChange(removeCondition(value, path))}
      />
    );
  };
  return <>{render(value, [])}</>;
}
