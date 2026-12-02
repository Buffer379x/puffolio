/*
 * The overview's charts: server results mapped onto the shared chart blocks in src/ui/charts
 * (legend or direct labels with numbers, a table for screen readers, colour by entity).
 */
import type { Field, Filter, Widget, WidgetResult } from '../../app/types';
import { paletteColor } from '../../components/PalettePicker';
import { BarList, Columns, Donut, StackBar, type Datum } from '../../ui/charts';
import { SHELF_STEPS } from '../../ui/format';
import {
  collectionUrl,
  donutParts,
  monthLabel,
  ownFilter,
  tagCondition,
  withCondition,
} from './widgetData';

type Go = (url: string) => void;
const narrowed = (w: Widget, condition: Filter) =>
  collectionUrl({ filters: withCondition(ownFilter(w.filters), condition) });

/** Tags as horizontal bars in their own colours; a bar opens the collection filtered by it. */
export function TagBars({ widget, result, go }: { widget: Widget; result: WidgetResult; go: Go }) {
  const data: Datum[] = (result.tags ?? []).map((t) => ({
    key: t.id,
    label: t.name,
    value: t.count,
    color: paletteColor(t.paletteId),
    onSelect: () => go(narrowed(widget, tagCondition(widget.fieldId, t.id))),
  }));
  return <BarList data={data} caption="Liquids je Tag" tags />;
}

/** Parts of the collection by one field; a legend row opens the collection filtered by it. */
export function DonutWidget({
  widget,
  result,
  field,
  go,
}: {
  widget: Widget;
  result: WidgetResult;
  field?: Field;
  go: Go;
}) {
  const data: Datum[] = donutParts(result.segments ?? [], field).map((p) => ({
    key: p.key,
    label: p.label,
    value: p.value,
    color: p.color,
    onSelect: p.condition ? () => go(narrowed(widget, p.condition!)) : undefined,
  }));
  return (
    <Donut
      data={data}
      caption={field ? `Liquids je ${field.label}` : 'Verteilung'}
      // One liquid can carry several tags, so the parts count assignments.
      centerLabel={field?.type === 'tags' ? 'Zuordnungen' : 'Liquids'}
    />
  );
}

/** Count per star value, empty steps included so the shape stays honest. */
export function RatingColumns({ result }: { result: WidgetResult }) {
  const data = (result.segments ?? []).map((s) => ({ key: s.id, label: `${s.label} ★`, value: s.count }));
  return <Columns data={data} caption="Anzahl je Bewertung" height={120} />;
}

/** A date field per month over the last twelve months. */
export function TimelineColumns({
  result,
  field,
  purchase,
}: {
  result: WidgetResult;
  field?: Field;
  /** The field is the purchase date: the text says "Käufe". */
  purchase: boolean;
}) {
  const segments = result.segments ?? [];
  const data = segments.map((s, i) => ({
    key: s.id,
    label: monthLabel(s.id, s.id.endsWith('-01') || i === 0),
    value: s.count,
    tick: i % 2 === 1,
  }));
  const total = data.reduce((n, d) => n + d.value, 0);
  const summary = purchase
    ? `${total} ${total === 1 ? 'Kauf' : 'Käufe'} in den letzten 12 Monaten`
    : `${total} ${total === 1 ? 'Liquid' : 'Liquids'} mit ${field?.label ?? 'Datum'} in den letzten 12 Monaten`;
  return (
    <Columns
      data={data}
      caption={(purchase ? 'Käufe' : (field?.label ?? 'Einträge')) + ' je Monat, letzte 12 Monate'}
      height={96}
      summary={summary}
    />
  );
}

const SHELF_KEYS: Record<string, string> = { fresh: 'good', half: 'fair', soon: 'low', expired: 'expired' };

/** The four shelf steps as one stacked bar, in the colours of every shelf meter. */
export function ShelfStack({ result }: { result: WidgetResult }) {
  const counts = new Map((result.segments ?? []).map((s) => [SHELF_KEYS[s.id] ?? s.id, s.count]));
  const data: Datum[] = SHELF_STEPS.map((st) => ({
    key: st.step,
    label: st.label,
    value: counts.get(st.step) ?? 0,
    color: st.token,
  }));
  return <StackBar data={data} caption="Liquids je Haltbarkeitsstufe" />;
}
