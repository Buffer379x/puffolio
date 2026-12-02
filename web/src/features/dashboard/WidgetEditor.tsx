/* The widget dialog of the customise mode: content, field, title, width, entries, filter. */
import { useId, useState } from 'react';
import { useApp } from '../../app/state';
import type { Field as FieldDef, Filter, Widget, WidgetType } from '../../app/types';
import { createUUID } from '../../app/uuid';
import { FieldInput } from '../../components/FieldInput';
import { useDraftGuard } from '../../components/useDraftGuard';
import { Button, Checkbox, Field, Input, Segmented, Select } from '../../ui/controls';
import { Dialog } from '../../ui/overlays';
import { FilterBuilder } from '../liquids/FilterBuilder';
import { normalizeFilter, useTags } from '../liquids/data';
import { countConditions } from '../liquids/filters';
import {
  FIELD_TYPES,
  LIMITED_TYPES,
  SIZE_OPTIONS,
  TYPE_GROUPS,
  WIDGET_TITLES,
  isStat,
} from './widgetData';
import { parseWidgetLimit } from './widgetLimit';

const FIELD_KIND: Record<string, string> = {
  number: 'Zahlenfeld',
  rating: 'Bewertungsfeld',
  tags: 'Tagfeld',
  date: 'Datumsfeld',
  select: 'Auswahlfeld',
  text: 'Textfeld',
  boolean: 'Ja/Nein-Feld',
};

function filterSummary(filter?: Filter) {
  const n = countConditions(filter);
  if (!n) return 'Alle Liquids';
  if (n === 1) return '1 Bedingung';
  return `${n} Bedingungen, ${filter?.op === 'or' ? 'eine muss passen' : 'alle müssen passen'}`;
}

type Errors = Partial<Record<'field' | 'limit' | 'threshold' | 'window', string>>;

export function WidgetEditor({
  widget,
  onClose,
  onApply,
}: {
  widget?: Widget;
  onClose: () => void;
  onApply: (w: Widget) => void;
}) {
  const { fields, preferences } = useApp();
  const [draft, setDraft] = useState<Widget>(() =>
    widget
      ? structuredClone(widget)
      : { id: createUUID(), type: 'count', title: '', size: 'small', limit: 5 },
  );
  const widthLabel = useId();
  const [initial] = useState(() => JSON.stringify(draft));
  const [initialLimit] = useState(() => String(draft.limit || 5));
  const [limitText, setLimitText] = useState(initialLimit);
  const [tried, setTried] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const guard = useDraftGuard(JSON.stringify(draft) !== initial || limitText !== initialLimit, onClose);
  const patch = (p: Partial<Widget>) => setDraft((d) => ({ ...d, ...p }));
  const usable = (t: WidgetType) =>
    fields.filter((f) => !f.archived && (FIELD_TYPES[t] ?? []).includes(f.type));
  const types = FIELD_TYPES[draft.type];
  const options = usable(draft.type);
  const referenced = options.find((f) => f.id === draft.fieldId);
  const limited = LIMITED_TYPES.includes(draft.type);

  const errors: Errors = {};
  if (types && !referenced)
    errors.field = options.length
      ? 'Feld auswählen.'
      : `Kein passendes Feld vorhanden. Zuerst unter Einstellungen ein ${types.map((t) => FIELD_KIND[t] ?? t).join(' oder ')} anlegen.`;
  if (limited && parseWidgetLimit(limitText) === null) errors.limit = 'Ganze Zahl von 1 bis 10 eingeben.';
  if (draft.type === 'low' && !draft.threshold?.trim()) errors.threshold = 'Grenzwert eingeben.';
  if (draft.type === 'dates' && !draft.window && (!draft.from || !draft.to || draft.from > draft.to))
    errors.window = 'Zeitraum wählen: „Von“ darf nicht nach „Bis“ liegen.';
  const shown = (k: keyof Errors) => (tried ? errors[k] : undefined);

  const changeType = (t: WidgetType) => {
    const role =
      t === 'dates' || t === 'timeline'
        ? preferences.roles.purchase
        : t === 'ratings' || t === 'top' || t === 'average'
          ? preferences.roles.rating
          : undefined;
    const next = usable(t);
    const fieldId = FIELD_TYPES[t]
      ? (next.find((f) => f.id === role) ?? next.find((f) => f.id === draft.fieldId) ?? next[0])?.id
      : undefined;
    const title = draft.title.trim();
    patch({
      type: t,
      fieldId,
      // A title the owner typed stays; a default one follows the new content.
      title: !title || title === WIDGET_TITLES[draft.type] ? '' : draft.title,
      size: isStat(t) ? 'small' : draft.size === 'small' ? 'medium' : draft.size,
      window: t === 'dates' ? (draft.type === 'dates' ? draft.window : 'past') : undefined,
    });
  };

  const apply = () => {
    setTried(true);
    if (Object.keys(errors).length) {
      // Focus the first field that needs an answer; its message is read with it.
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('.widget-editor [aria-invalid="true"]')?.focus(),
      );
      return;
    }
    const w: Widget = {
      ...draft,
      title: draft.title.trim(),
      fieldId: types ? referenced!.id : undefined,
      filters: normalizeFilter(draft.filters, fields),
    };
    if (limited) w.limit = parseWidgetLimit(limitText)!;
    if (w.type === 'low' && referenced) {
      w.threshold = String(
        normalizeFilter({ fieldId: referenced.id, operator: 'eq', value: w.threshold }, fields)?.value,
      );
    } else {
      delete w.threshold;
      delete w.inclusive;
    }
    if (w.type !== 'dates') {
      delete w.window;
      delete w.from;
      delete w.to;
    } else if (w.window) {
      delete w.from;
      delete w.to;
    }
    onApply(w);
  };

  return (
    <Dialog
      title={widget ? 'Widget bearbeiten' : 'Widget hinzufügen'}
      size="sm"
      className="widget-editor"
      onClose={guard.close}
      footer={
        <>
          <Button onClick={guard.close}>Abbrechen</Button>
          <Button variant="primary" onClick={apply}>
            Übernehmen
          </Button>
        </>
      }
    >
      <div className="stack-4">
        <Field label="Inhalt">
          {(b) => (
            <Select {...b} value={draft.type} onChange={(e) => changeType(e.target.value as WidgetType)}>
              {TYPE_GROUPS.map(([group, list]) => (
                <optgroup key={group} label={group}>
                  {list.map((t) => (
                    <option key={t} value={t}>
                      {WIDGET_TITLES[t]}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          )}
        </Field>
        {types && (
          <Field label="Feld" error={shown('field')}>
            {(b) => (
              <Select
                {...b}
                value={referenced?.id ?? ''}
                disabled={!options.length}
                onChange={(e) => patch({ fieldId: e.target.value })}
              >
                {!referenced && <option value="">{options.length ? 'Feld auswählen' : 'Kein passendes Feld'}</option>}
                {options.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Titel" optional hint={`Leer lassen für „${WIDGET_TITLES[draft.type]}“.`}>
          {(b) => (
            <Input
              {...b}
              value={draft.title}
              maxLength={100}
              placeholder={WIDGET_TITLES[draft.type]}
              onChange={(e) => patch({ title: e.target.value })}
            />
          )}
        </Field>
        {/* One group named by the visible label, not a fieldset around a second group. */}
        <div className="field">
          <span className="field__label" id={widthLabel}>
            Breite
          </span>
          <Segmented
            label="Breite"
            labelledBy={widthLabel}
            value={draft.size}
            onChange={(size) => patch({ size })}
            options={SIZE_OPTIONS}
          />
        </div>
        {limited && (
          <Field label="Einträge" hint="1 bis 10" error={shown('limit')}>
            {(b) => (
              <Input
                {...b}
                inputMode="numeric"
                className="num widget-editor__count"
                value={limitText}
                onChange={(e) => setLimitText(e.target.value)}
              />
            )}
          </Field>
        )}
        {draft.type === 'low' && referenced && (
          <>
            <FieldInput
              field={{ ...referenced, label: 'Grenzwert', required: true } as FieldDef}
              value={draft.threshold ?? null}
              error={shown('threshold')}
              onChange={(v) => patch({ threshold: String(v ?? '') })}
            />
            <Checkbox
              label="Grenzwert einschließen"
              hint="Auch Liquids mit genau diesem Wert zeigen."
              checked={!!draft.inclusive}
              onChange={(e) => patch({ inclusive: e.target.checked })}
            />
          </>
        )}
        {draft.type === 'dates' && (
          <>
            <Field label="Zeitraum">
              {(b) => (
                <Select
                  {...b}
                  value={draft.window || 'custom'}
                  onChange={(e) =>
                    patch({ window: e.target.value === 'custom' ? undefined : (e.target.value as 'past' | 'upcoming') })
                  }
                >
                  <option value="past">Vergangen, neueste zuerst</option>
                  <option value="upcoming">Bevorstehend</option>
                  <option value="custom">Fester Zeitraum</option>
                </Select>
              )}
            </Field>
            {!draft.window && (
              <div className="widget-editor__range">
                {(['from', 'to'] as const).map((k, i) => (
                  <Field key={k} label={i ? 'Bis' : 'Von'} error={i ? shown('window') : undefined}>
                    {(b) => (
                      <Input
                        {...b}
                        type="date"
                        aria-invalid={tried && !!errors.window ? true : undefined}
                        value={draft[k] || ''}
                        onChange={(e) => patch({ [k]: e.target.value })}
                      />
                    )}
                  </Field>
                ))}
              </div>
            )}
          </>
        )}
        <Field label="Filter" group hint="Nur Liquids, die zu den Bedingungen passen.">
          {() => (
            <span className="inline-list">
              <Button size="sm" icon="filter" onClick={() => setFilterOpen(true)}>
                Bedingungen festlegen
              </Button>
              <span className="muted">{filterSummary(draft.filters)}</span>
            </span>
          )}
        </Field>
      </div>
      {filterOpen && (
        <FilterDialog
          value={draft.filters}
          onClose={() => setFilterOpen(false)}
          onApply={(filters) => {
            patch({ filters });
            setFilterOpen(false);
          }}
        />
      )}
      {guard.confirmation}
    </Dialog>
  );
}

/** The widget's own filter, with every operator of the collection's "Eigene Bedingungen". */
function FilterDialog({
  value,
  onClose,
  onApply,
}: {
  value?: Filter;
  onClose: () => void;
  onApply: (f: Filter | undefined) => void;
}) {
  const { fields } = useApp();
  const tags = useTags();
  const [filters, setFilters] = useState(value);
  const guard = useDraftGuard(JSON.stringify(filters) !== JSON.stringify(value), onClose);
  return (
    <Dialog
      title="Filter für dieses Widget"
      onClose={guard.close}
      footer={
        <>
          <Button onClick={guard.close}>Abbrechen</Button>
          <Button variant="primary" onClick={() => onApply(normalizeFilter(filters, fields))}>
            Übernehmen
          </Button>
        </>
      }
    >
      <p className="muted">Das Widget zählt und zeigt nur Liquids, die zu diesen Bedingungen passen.</p>
      <FilterBuilder fields={fields} tags={tags.data} value={filters} onChange={setFilters} />
      {guard.confirmation}
    </Dialog>
  );
}
