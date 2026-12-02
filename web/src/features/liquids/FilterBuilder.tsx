import type { CSSProperties } from 'react';
import type { Field, Filter, Scalar, Tag } from '../../app/types';
import { paletteColor } from '../../components/PalettePicker';
import { Button, Checkbox, IconButton, Input, Select } from '../../ui/controls';
export const filterOperatorLabels: Record<string, string> = {
  eq: 'Gleich',
  contains: 'Enthält',
  empty: 'Fehlt',
  notEmpty: 'Vorhanden',
  gte: 'Mindestens',
  lte: 'Höchstens',
  before: 'Vor',
  after: 'Nach',
  between: 'Zwischen',
  any: 'Einer von',
  all: 'Alle',
  none: 'Keiner von',
};
export function allowedOperators(type: string) {
  return [
    'empty',
    'notEmpty',
    ...(type === 'image'
      ? []
      : type === 'tags'
        ? ['any', 'all', 'none']
        : type === 'text' || type === 'longtext'
          ? ['eq', 'contains']
          : type === 'number' || type === 'rating'
            ? ['eq', 'gte', 'lte', 'between']
            : type === 'date'
              ? ['eq', 'before', 'after', 'between']
              : ['eq']),
  ];
}
// URL/saved-view JSON reaches this boundary before the API can reject it.
// This checks renderable structure only; the server retains value validation.
export function isFilterStructure(value: unknown, depth = 1): value is Filter {
  if (!value || typeof value !== 'object' || Array.isArray(value) || depth > 3) return false;
  const node = value as Filter;
  if (node.op !== undefined)
    return (
      (node.op === 'and' || node.op === 'or') &&
      Array.isArray(node.conditions) &&
      node.conditions.length <= 20 &&
      node.conditions.every((child) => isFilterStructure(child, depth + 1))
    );
  return typeof node.fieldId === 'string' && typeof node.operator === 'string';
}
const leaves = (f: Filter): number =>
  f.op ? (f.conditions || []).reduce((n, c) => n + leaves(c), 0) : 1;
const listOperators = ['any', 'all', 'none'];
const singleOperators = ['eq', 'contains', 'gte', 'lte', 'before', 'after', 'between'];
const FAVORITE: Field = {
  id: 'favorite',
  label: 'Favorit',
  type: 'boolean',
  position: -1,
  version: 1,
  required: false,
  archived: false,
  visibility: { form: false, detail: false, list: false, grid: false },
  config: { filterable: true },
};
const fresh = (f: Field): Filter =>
  f.id === 'favorite'
    ? { fieldId: f.id, operator: 'eq', value: true }
    : { fieldId: f.id, operator: 'notEmpty' };

/** The input for one filter value, by field type. Values stay in the API's form. */
function ValueInput({
  field,
  value,
  onChange,
  label,
}: {
  field: Field;
  value: Scalar | undefined;
  onChange: (v: Scalar) => void;
  label: string;
}) {
  const text = value === null || value === undefined ? '' : String(value);
  switch (field.type) {
    case 'boolean':
      return (
        <Select
          size="sm"
          aria-label={label}
          value={text}
          onChange={(e) => onChange(e.target.value === '' ? null : e.target.value === 'true')}
        >
          <option value="">Wert wählen</option>
          <option value="true">Ja</option>
          <option value="false">Nein</option>
        </Select>
      );
    case 'rating':
      return (
        <Select
          size="sm"
          aria-label={label}
          value={text}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        >
          <option value="">Wert wählen</option>
          {Array.from({ length: field.config.stars || 5 }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1 === 1 ? '1 Stern' : `${i + 1} Sterne`}
            </option>
          ))}
        </Select>
      );
    case 'select':
      return (
        <Select
          size="sm"
          aria-label={label}
          value={text}
          onChange={(e) => onChange(e.target.value || null)}
        >
          <option value="">Wert wählen</option>
          {field.config.options
            ?.filter((o) => !o.archived || o.id === value)
            .map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
                {o.archived ? ' (archiviert)' : ''}
              </option>
            ))}
        </Select>
      );
    case 'date':
      return (
        <Input
          size="sm"
          type="date"
          aria-label={label}
          value={text}
          onChange={(e) => onChange(e.target.value || null)}
        />
      );
    case 'number':
      return (
        <span className="input-unit input-unit--sm">
          <Input
            size="sm"
            className="num"
            inputMode="decimal"
            aria-label={label}
            value={text.replace('.', ',')}
            maxLength={32}
            onChange={(e) => onChange(e.target.value || null)}
          />
          {field.config.unit && (
            <span className="input-unit__unit" aria-hidden="true">
              {field.config.unit}
            </span>
          )}
        </span>
      );
    default:
      return (
        <Input
          size="sm"
          aria-label={label}
          placeholder={field.type === 'color' ? '#RRGGBB' : 'Wert'}
          value={text}
          maxLength={field.type === 'color' ? 7 : 500}
          onChange={(e) => onChange(e.target.value || null)}
        />
      );
  }
}

function ConditionRow({
  condition: c,
  n,
  available,
  active,
  tags,
  onChange,
  onRemove,
}: {
  condition: Filter;
  n: number;
  available: Field[];
  active: Field[];
  tags: Tag[];
  onChange: (next: Filter) => void;
  onRemove: () => void;
}) {
  const field = available.find((f) => f.id === c.fieldId && !f.archived);
  const operators = c.fieldId === 'favorite' ? ['eq'] : allowedOperators(field?.type || 'image');
  const needsValue = !!field && !['empty', 'notEmpty'].includes(c.operator || '');
  const isTags = needsValue && field?.type === 'tags';
  const isRange = needsValue && c.operator === 'between';
  return (
    <div className="condition" role="group" aria-label={`Bedingung ${n}`}>
      <Select
        size="sm"
        aria-label={`Filterfeld ${n}`}
        value={c.fieldId}
        onChange={(e) => {
          const next = available.find((f) => f.id === e.target.value);
          if (next) onChange(fresh(next));
        }}
      >
        {!field && <option value={c.fieldId}>Feld nicht verfügbar</option>}
        {active.map((f) => (
          <option key={f.id} value={f.id}>
            {f.label}
          </option>
        ))}
      </Select>
      <Select
        size="sm"
        aria-label={`Operator ${n}`}
        value={c.operator}
        onChange={(e) => {
          const op = e.target.value;
          const before = c.operator || '';
          // A value of the same kind carries over; the second range value only to "between".
          const keep =
            (listOperators.includes(before) && listOperators.includes(op)) ||
            (singleOperators.includes(before) && singleOperators.includes(op));
          onChange({
            fieldId: c.fieldId,
            operator: op,
            ...(keep && c.value !== undefined ? { value: c.value } : {}),
            ...(keep && op === 'between' && c.value2 !== undefined ? { value2: c.value2 } : {}),
          });
        }}
      >
        {!operators.includes(c.operator || '') && (
          <option value={c.operator}>{filterOperatorLabels[c.operator || ''] || c.operator}</option>
        )}
        {operators.map((op) => (
          <option key={op} value={op}>
            {filterOperatorLabels[op]}
          </option>
        ))}
      </Select>
      {needsValue && !isTags && field ? (
        <ValueInput
          field={field}
          label={isRange ? `Filterwert von ${n}` : `Filterwert ${n}`}
          value={c.value}
          onChange={(v) => onChange({ ...c, value: v })}
        />
      ) : (
        <span />
      )}
      <IconButton size="sm" icon="close" label={`Bedingung ${n} entfernen`} onClick={onRemove} />
      {isRange && field && (
        <div className="condition__wide condition__range">
          <span aria-hidden="true">bis</span>
          <ValueInput
            field={field}
            label={`Filterwert bis ${n}`}
            value={c.value2}
            onChange={(v) => onChange({ ...c, value2: v })}
          />
        </div>
      )}
      {isTags && field && (
        <div className="condition__wide condition__tags">
          {tags
            .filter((t) => t.fieldId === field.id)
            .map((t) => {
              const chosen = Array.isArray(c.value) ? c.value : [];
              return (
                <Checkbox
                  key={t.id}
                  checked={chosen.includes(t.id)}
                  onChange={(e) =>
                    onChange({
                      ...c,
                      value: e.target.checked
                        ? [...chosen, t.id]
                        : chosen.filter((v) => v !== t.id),
                    })
                  }
                  label={
                    <span className="legend-inline">
                      <span
                        className="condition__swatch"
                        style={{ '--chip-color': paletteColor(t.paletteId) } as CSSProperties}
                        aria-hidden="true"
                      />
                      {t.name}
                    </span>
                  }
                />
              );
            })}
        </div>
      )}
    </div>
  );
}

function Group({
  group,
  depth,
  start,
  room,
  available,
  active,
  tags,
  onChange,
  onRemove,
}: {
  group: Filter;
  depth: number;
  /** Number of the first condition in this group, counted through the whole filter. */
  start: number;
  /** How many conditions may still be added in the whole filter. */
  room: number;
  available: Field[];
  active: Field[];
  tags: Tag[];
  onChange: (next: Filter) => void;
  onRemove?: () => void;
}) {
  const conditions = group.conditions || [];
  const set = (items: Filter[]) => onChange({ ...group, conditions: items });
  let n = start;
  const nested = depth > 1;
  return (
    <div
      className={'condition-group' + (nested ? ' condition-group--nested' : '')}
      role={nested ? 'group' : undefined}
      aria-label={nested ? 'Gruppe' : undefined}
    >
      {conditions.map((c, i) => {
        const first = n;
        n += leaves(c);
        const change = (next: Filter) => set(conditions.map((x, j) => (i === j ? next : x)));
        const remove = () => set(conditions.filter((_, j) => i !== j));
        return c.op ? (
          <Group
            key={i}
            group={c}
            depth={depth + 1}
            start={first}
            room={room}
            available={available}
            active={active}
            tags={tags}
            onChange={(next) => ((next.conditions || []).length ? change(next) : remove())}
            onRemove={remove}
          />
        ) : (
          <ConditionRow
            key={i}
            condition={c}
            n={first}
            available={available}
            active={active}
            tags={tags}
            onChange={change}
            onRemove={remove}
          />
        );
      })}
      <div className="condition-group__foot">
        <Button
          size="sm"
          icon="plus"
          disabled={room <= 0 || conditions.length >= 20 || !active.length}
          onClick={() => set([...conditions, fresh(active[0])])}
        >
          {nested ? 'Bedingung zur Gruppe hinzufügen' : 'Bedingung hinzufügen'}
        </Button>
        {conditions.length > 0 && (
          <Select
            size="sm"
            className="condition-group__op"
            aria-label={nested ? 'Verknüpfung der Gruppe' : 'Verknüpfung'}
            value={group.op || 'and'}
            onChange={(e) => onChange({ ...group, op: e.target.value as 'and' | 'or' })}
          >
            <option value="and">Alle Bedingungen müssen passen (UND)</option>
            <option value="or">Eine Bedingung reicht (ODER)</option>
          </Select>
        )}
        {onRemove && (
          <Button size="sm" variant="ghost" onClick={onRemove}>
            Gruppe entfernen
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * Own conditions: any filterable field with every operator, linked with AND or OR, up to 20
 * conditions. Groups from links and saved views stay editable.
 */
export function FilterBuilder({
  value,
  onChange,
  fields,
  tags = [],
  used = 0,
}: {
  value?: Filter;
  onChange: (v: Filter | undefined) => void;
  fields: Field[];
  tags?: Tag[];
  /** Conditions the filter already has outside this builder (the drawer's facets). */
  used?: number;
}) {
  if (value !== undefined && !isFilterStructure(value))
    return (
      <div className="condition-builder">
        <p className="field__error" role="alert">
          Ungültiger Feldfilter. Bitte entfernen und neu anlegen.
        </p>
        <div>
          <Button size="sm" onClick={() => onChange(undefined)}>
            Ungültigen Feldfilter entfernen
          </Button>
        </div>
      </div>
    );
  const available = [FAVORITE, ...fields];
  const active = available.filter((f) => !f.archived && f.config.filterable);
  const root: Filter = value?.op
    ? value
    : { op: 'and', conditions: value ? [value] : [] };
  const room = 20 - used - leaves(root);
  return (
    <div className="condition-builder">
      <Group
        group={root}
        depth={1}
        start={1}
        room={room}
        available={available}
        active={active}
        tags={tags}
        onChange={(next) => onChange((next.conditions || []).length ? next : undefined)}
      />
      {room <= 0 && (
        <p className="field__hint">Ein Filter hat höchstens 20 Bedingungen.</p>
      )}
    </div>
  );
}
