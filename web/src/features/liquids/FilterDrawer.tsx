import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { api } from '../../app/api';
import { useApp } from '../../app/state';
import type { Field, Filter, Page, Liquid, Tag } from '../../app/types';
import { paletteColor } from '../../components/PalettePicker';
import { ErrorMessage } from '../../components/ui';
import { Button, Checkbox, Field as FormField, Input, Switch } from '../../ui/controls';
import { RatingInput } from '../../ui/display';
import { Icon } from '../../ui/icons';
import { Dialog } from '../../ui/overlays';
import { canonicalNumber, formatDecimal } from '../fields/values';
import { normalizeFilter } from './data';
import { FilterBuilder } from './FilterBuilder';
import {
  countConditions,
  facetFields,
  joinFacets,
  MAX_CONDITIONS,
  noFacets,
  splitFacets,
  type Facets,
} from './filters';

type RangeText = Record<string, { min: string; max: string }>;

/** A number as typed, or the reason it cannot be one. */
function parse(raw: string, field: Field): { value?: string; error?: string } {
  if (!raw.trim()) return {};
  try {
    return { value: canonicalNumber(raw, field.config.scale || 0) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Zahl eingeben.' };
  }
}

function RangeInput({
  field,
  label,
  value,
  onChange,
  invalid,
  describedBy,
}: {
  field: Field;
  label: string;
  value: string;
  onChange: (v: string) => void;
  invalid: boolean;
  describedBy?: string;
}) {
  const input = (
    <Input
      className="num"
      inputMode="decimal"
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      placeholder={label.endsWith('von') ? 'von' : 'bis'}
      value={value}
      maxLength={32}
      onChange={(e) => onChange(e.target.value)}
    />
  );
  if (!field.config.unit) return input;
  return (
    <span className="input-unit">
      {input}
      <span className="input-unit__unit" aria-hidden="true">
        {field.config.unit}
      </span>
    </span>
  );
}

/**
 * The filter drawer: facets for the common filters, the full condition builder one click
 * further. Everything maps onto the filter JSON the API and saved views already use.
 */
export function FilterDrawer({
  search,
  favorite: initialFavorite,
  filters,
  tags,
  onApply,
  onClose,
}: {
  search: string;
  favorite: boolean;
  filters?: Filter;
  tags: Tag[];
  onApply: (next: { favorite: boolean; filters?: Filter }) => void;
  onClose: () => void;
}) {
  const { fields } = useApp();
  const ff = useMemo(() => facetFields(fields), [fields]);
  const initial = useMemo(() => splitFacets(filters, ff), []);
  const [favorite, setFavorite] = useState(initialFavorite);
  const [facets, setFacets] = useState<Facets>(initial.facets);
  const [ranges, setRanges] = useState<RangeText>(() =>
    Object.fromEntries(
      ff.numbers.map((f) => {
        const r = initial.facets.ranges[f.id] || {};
        return [
          f.id,
          {
            min: r.min === undefined ? '' : formatDecimal(r.min),
            max: r.max === undefined ? '' : formatDecimal(r.max),
          },
        ];
      }),
    ),
  );
  const [custom, setCustom] = useState<Filter | undefined>(initial.custom);
  const [advanced, setAdvanced] = useState(!!initial.custom);
  const [error, setError] = useState<unknown>();
  const [count, setCount] = useState<number>();
  const [countError, setCountError] = useState<unknown>();

  // Ranges as the API wants them, and the typing errors to show at the fields.
  const parsed = ff.numbers.map((f) => ({
    field: f,
    min: parse(ranges[f.id]?.min || '', f),
    max: parse(ranges[f.id]?.max || '', f),
  }));
  const invalid = parsed.some((p) => p.min.error || p.max.error);
  const draft: Facets = {
    ...facets,
    ranges: Object.fromEntries(
      parsed.map((p) => [p.field.id, { min: p.min.value, max: p.max.value }]),
    ),
  };
  const build = (): Filter | undefined => joinFacets(normalizeFilter(custom, fields), draft, ff);
  let next: Filter | undefined;
  let buildError: unknown;
  try {
    next = invalid ? undefined : build();
  } catch (e) {
    buildError = e;
  }
  const key = invalid || buildError ? '' : JSON.stringify([favorite, next ?? null]);
  const tooMany = countConditions(next) > MAX_CONDITIONS;

  // How many liquids the draft shows, asked again a moment after each change.
  useEffect(() => {
    setCountError(undefined);
    if (!key) return setCount(undefined);
    const c = new AbortController();
    const t = setTimeout(() => {
      const p = new URLSearchParams({
        search,
        favorite: String(favorite),
        page: '1',
        pageSize: '1',
      });
      if (next) p.set('filters', JSON.stringify(next));
      api<Page<Liquid>>('/liquids?' + p, 'GET', undefined, c.signal).then(
        (r) => setCount(r.total),
        (e) => {
          if (e?.name === 'AbortError') return;
          setCount(undefined);
          setCountError(e);
        },
      );
    }, 250);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [key, search]);

  const toggle = (list: string[], v: string) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
  const tagOptions = ff.tags ? tags.filter((t) => t.fieldId === ff.tags!.id) : [];
  const facetLeaves = countConditions(joinFacets(undefined, draft, ff));
  const apply = () => {
    if (invalid) return;
    try {
      onApply({ favorite, filters: build() });
    } catch (e) {
      setError(e);
    }
  };
  return (
    <Dialog
      kind="drawer"
      title="Filter"
      onClose={onClose}
      footerStart={
        <Button
          variant="ghost"
          onClick={() => {
            setFavorite(false);
            setFacets(noFacets());
            setRanges(Object.fromEntries(ff.numbers.map((f) => [f.id, { min: '', max: '' }])));
            setCustom(undefined);
            setError(undefined);
          }}
        >
          Zurücksetzen
        </Button>
      }
      footer={
        <Button variant="primary" disabled={invalid} onClick={apply}>
          {count === undefined
            ? 'Liquids zeigen'
            : count === 1
              ? '1 Liquid zeigen'
              : `${count} Liquids zeigen`}
        </Button>
      }
    >
      <div className="filter-form">
        <Switch
          label="Nur Favoriten"
          checked={favorite}
          onChange={(e) => setFavorite(e.target.checked)}
        />
        {ff.tags && tagOptions.length > 0 && (
          <FormField label={ff.tags.label} group hint="Zeigt Liquids mit mindestens einem der Tags.">
            {() => (
              <div className="inline-list">
                {tagOptions.map((t) => {
                  const on = facets.tags.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className="tag-toggle"
                      aria-pressed={on}
                      style={{ '--tag': paletteColor(t.paletteId) } as CSSProperties}
                      onClick={() => setFacets({ ...facets, tags: toggle(facets.tags, t.id) })}
                    >
                      {on && <Icon name="check" size="sm" className="tag-toggle__check" />}
                      {t.name}
                    </button>
                  );
                })}
              </div>
            )}
          </FormField>
        )}
        {ff.selects.map((f) => {
          const chosen = facets.options[f.id] || [];
          const options = (f.config.options || []).filter(
            (o) => !o.archived || chosen.includes(o.id),
          );
          if (!options.length) return null;
          return (
            <FormField key={f.id} label={f.label} group hint={chosen.length > 1 ? 'Eine der Optionen reicht.' : undefined}>
              {() => (
                <div className="filter-form__checks">
                  {options.map((o) => (
                    <Checkbox
                      key={o.id}
                      label={o.archived ? `${o.label} (archiviert)` : o.label}
                      checked={chosen.includes(o.id)}
                      onChange={() =>
                        setFacets({
                          ...facets,
                          options: { ...facets.options, [f.id]: toggle(chosen, o.id) },
                        })
                      }
                    />
                  ))}
                </div>
              )}
            </FormField>
          );
        })}
        {ff.ratings.map((f) => (
          <FormField key={f.id} label={`${f.label} mindestens`} group>
            {(b) => (
              <RatingInput
                labelledBy={b['aria-labelledby']}
                max={f.config.stars || 5}
                value={facets.ratings[f.id] || null}
                onChange={(v) =>
                  setFacets({ ...facets, ratings: { ...facets.ratings, [f.id]: v ?? 0 } })
                }
              />
            )}
          </FormField>
        ))}
        {parsed.map(({ field: f, min, max }) => (
          <FormField
            key={f.id}
            label={f.label}
            group
            hint={f.config.unit ? `In ${f.config.unit}, beide Werte optional.` : 'Beide Werte optional.'}
            error={min.error || max.error}
          >
            {(b) => (
              <div className="filter-form__range">
                <RangeInput
                  field={f}
                  label={`${f.label} von`}
                  value={ranges[f.id]?.min || ''}
                  invalid={!!min.error}
                  describedBy={b['aria-describedby']}
                  onChange={(v) => setRanges({ ...ranges, [f.id]: { ...ranges[f.id], min: v } })}
                />
                <span aria-hidden="true">bis</span>
                <RangeInput
                  field={f}
                  label={`${f.label} bis`}
                  value={ranges[f.id]?.max || ''}
                  invalid={!!max.error}
                  describedBy={b['aria-describedby']}
                  onChange={(v) => setRanges({ ...ranges, [f.id]: { ...ranges[f.id], max: v } })}
                />
              </div>
            )}
          </FormField>
        ))}
        <div className="filter-form__advanced">
          <Button
            variant="ghost"
            icon={advanced ? 'chevronUp' : 'chevronDown'}
            aria-expanded={advanced}
            onClick={() => setAdvanced(!advanced)}
          >
            Eigene Bedingungen
            {countConditions(custom) ? (
              <span className="btn__count">{countConditions(custom)}</span>
            ) : null}
          </Button>
          {advanced && (
            <>
              <p className="field__hint filter-form__hint">
                Für alles, was die Felder oben nicht abdecken, zum Beispiel ODER-Verknüpfungen,
                Datumsbereiche oder fehlende Werte.
              </p>
              <FilterBuilder
                fields={fields}
                tags={tags}
                value={custom}
                used={facetLeaves}
                onChange={(v) => {
                  setCustom(v);
                  setError(undefined);
                }}
              />
            </>
          )}
        </div>
        {tooMany && (
          <p className="field__error" role="alert">
            Ein Filter hat höchstens 20 Bedingungen. Bitte einige entfernen.
          </p>
        )}
        <ErrorMessage error={error || countError} />
      </div>
    </Dialog>
  );
}
