/* What each widget shows: key figures, lists of liquids and charts, from the server result. */
import type { ReactNode } from 'react';
import { useApp, useCanEdit } from '../../app/state';
import type { Field, Liquid, Tag, Widget, WidgetResult } from '../../app/types';
import { FieldValue } from '../../components/FieldValue';
import { LiquidImage, Notice, ShelfMeter, Skeleton, Stars } from '../../ui/display';
import { Icon } from '../../ui/icons';
import { formatDate, formatNumber } from '../fields/values';
import { DonutWidget, RatingColumns, ShelfStack, TagBars, TimelineColumns } from './charts';
import { collectionUrl, formatFixed, listLink, ownFilter, relativeDays, titleOf } from './widgetData';

export type Go = (url: string) => void;
export type Open = (liquid: Liquid, list: Liquid[]) => void;

/** The first text field reads as a liquid's subtitle, whatever it is named. */
export function useSubtitle() {
  const { fields } = useApp();
  const field = fields.find((f) => f.type === 'text' && !f.archived);
  return {
    has: !!field,
    of: (l: Liquid) => {
      const v = field && l.values[field.id]?.value;
      return typeof v === 'string' ? v : '';
    },
  };
}

/** A server message as a sentence. */
const sentence = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : s.trim() + '.');

export function WidgetProblem({ message, canEdit }: { message: string; canEdit: boolean }) {
  return (
    <Notice tone="warning" title="Widget kann nicht angezeigt werden" className="widget__problem">
      {sentence(message)}
      {canEdit && ' Unter „Anpassen“ das Widget bearbeiten.'}
    </Notice>
  );
}

export function WidgetSkeleton() {
  return (
    <div className="stack-3" aria-hidden="true">
      {[80, 65, 72].map((w) => (
        <Skeleton key={w} h={14} w={w + '%'} />
      ))}
    </div>
  );
}

/** "Alle" in the head of a list widget: the collection with the same filter and order. */
export function WidgetLink({ w, field, go }: { w: Widget; field?: Field; go: Go }) {
  const to = listLink(w, field);
  if (!to) return null;
  return (
    <a
      className="widget__link"
      href={to}
      aria-label={`${titleOf(w)}: alle in der Sammlung`}
      onClick={(e) => {
        e.preventDefault();
        go(to);
      }}
    >
      Alle
      <Icon name="chevronRight" size="sm" />
    </a>
  );
}

/** A key figure: label, number, what it refers to. The number opens the matching list. */
export function StatWidget({
  w,
  result,
  field,
  all,
  loading,
  late,
  go,
}: {
  w: Widget;
  result?: WidgetResult;
  field?: Field;
  /** Liquids the widget's filter allows, for "von 8 markiert". */
  all?: number;
  loading: boolean;
  /** Loading has taken longer than 300 ms: show the skeleton. */
  late: boolean;
  go: Go;
}) {
  const { preferences } = useApp();
  const canEdit = useCanEdit();
  const title = titleOf(w);
  const label = <span className="stat__label">{title}</span>;
  if (result?.error)
    return (
      <div className="stat">
        {label}
        <WidgetProblem message={result.error} canEdit={canEdit} />
      </div>
    );
  if (!result)
    return (
      <div className="stat">
        {label}
        {loading ? (
          late && (
            <>
              <Skeleton h={30} w={56} className="overview__value-skeleton" />
              <Skeleton h={12} w="60%" />
            </>
          )
        ) : (
          <>
            <span className="stat__value">—</span>
            <span className="stat__context">Keine Daten</span>
          </>
        )}
      </div>
    );
  const filters = ownFilter(w.filters);
  const count = result.count ?? 0;
  let value: ReactNode = '—';
  let unit = '';
  let context = '';
  let to: string | undefined;
  let alert = false;
  switch (w.type) {
    case 'count':
      value = count;
      context = filters ? 'passend zum Filter' : 'in der Sammlung';
      to = collectionUrl({ filters });
      break;
    case 'favorites':
      value = count;
      context = all === undefined ? 'markiert' : `von ${all} markiert`;
      to = collectionUrl({ filters, favorite: true });
      break;
    case 'average':
      if (result.value) {
        value = formatFixed(Number(result.value), 1);
        unit = field?.type === 'number' ? (field.config.unit ?? '') : `von ${field?.config.stars || 5}`;
        context =
          field?.type === 'number'
            ? `aus ${count} ${count === 1 ? 'Liquid' : 'Liquids'}`
            : `aus ${count} ${count === 1 ? 'Bewertung' : 'Bewertungen'}`;
      } else context = 'noch keine Bewertung';
      break;
    case 'expired':
      if (preferences.shelfLifeMonths > 0) {
        value = count;
        alert = count > 0;
        context = count ? 'Haltbarkeit überschritten' : 'nichts abgelaufen';
        to = collectionUrl({ filters, sort: 'shelf', direction: 'asc' });
      } else context = 'Keine Haltedauer festgelegt';
      break;
    case 'sum':
      if (result.value) {
        value = formatNumber(result.value);
        unit = field?.config.unit ?? '';
        context = `${field?.label ?? 'Summe'} aus ${count} ${count === 1 ? 'Liquid' : 'Liquids'}`;
      } else context = 'Keine Daten';
      break;
  }
  const shown = (
    <>
      {value}
      {unit && <span className="stat__unit">{unit}</span>}
    </>
  );
  return (
    <div className={'stat ' + (alert ? 'stat--alert' : '')}>
      {label}
      {to ? (
        <a
          className="stat__value"
          href={to}
          aria-label={`${title}: ${value}${unit ? ' ' + unit : ''}, ${context}`}
          onClick={(e) => {
            e.preventDefault();
            go(to);
          }}
        >
          {shown}
        </a>
      ) : (
        <span className="stat__value">{shown}</span>
      )}
      {context && <span className="stat__context">{context}</span>}
    </div>
  );
}

function LiquidRow({
  l,
  list,
  tags,
  onOpen,
  end,
  children,
}: {
  l: Liquid;
  list: Liquid[];
  tags?: Tag[];
  onOpen: Open;
  end?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="wrow">
      <LiquidImage liquid={l} tags={tags} size="sm" />
      <button type="button" className="wrow__main" data-open={l.id} onClick={() => onOpen(l, list)}>
        <span className="wrow__name" title={l.name}>
          {l.name}
        </span>
        {children}
      </button>
      {end && <span className="wrow__end">{end}</span>}
    </li>
  );
}

/** Recently added as a shelf of bottles: the same image slot as everywhere else. */
function Shelf({ items, tags, onOpen }: { items: Liquid[]; tags?: Tag[]; onOpen: Open }) {
  const { fields, preferences } = useApp();
  const sub = useSubtitle();
  const rating = fields.find((f) => f.id === preferences.roles.rating && !f.archived);
  return (
    <ul className="shelf-row">
      {items.map((l) => {
        const stars = rating && l.values[rating.id]?.value;
        return (
          <li key={l.id} className="shelf-item">
            <button type="button" className="shelf-item__open" data-open={l.id} onClick={() => onOpen(l, items)}>
              <LiquidImage liquid={l} tags={tags} />
              <span className="shelf-item__name label-type" title={l.name}>
                {l.name}
              </span>
              {sub.has && <span className="shelf-item__sub">{sub.of(l) || '—'}</span>}
            </button>
            {rating && (
              <Stars value={typeof stars === 'number' ? stars : null} max={rating.config.stars || 5} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function WidgetBody({
  w,
  result,
  field,
  tags,
  onOpen,
  go,
}: {
  w: Widget;
  result: WidgetResult;
  field?: Field;
  tags?: Tag[];
  onOpen: Open;
  go: Go;
}) {
  const { preferences } = useApp();
  const canEdit = useCanEdit();
  const sub = useSubtitle();
  const none = <p className="widget__none">Keine Daten für dieses Widget.</p>;
  if (result.error) return <WidgetProblem message={result.error} canEdit={canEdit} />;
  const items = result.items ?? [];
  const rows = (end: (l: Liquid) => ReactNode, withSub = true) =>
    items.length ? (
      <ul className="wlist">
        {items.map((l) => (
          <LiquidRow key={l.id} l={l} list={items} tags={tags} onOpen={onOpen} end={end(l)}>
            {withSub && sub.has && <span className="wrow__sub">{sub.of(l) || '—'}</span>}
          </LiquidRow>
        ))}
      </ul>
    ) : (
      none
    );
  const valueOf = (l: Liquid) => (field ? l.values[field.id]?.value : undefined);
  switch (w.type) {
    case 'recent':
      return items.length ? <Shelf items={items} tags={tags} onOpen={onOpen} /> : none;
    case 'expiring':
      if (!preferences.shelfLifeMonths && !items.length)
        return <p className="widget__none">Keine Haltedauer festgelegt.</p>;
      return items.length ? (
        <ul className="wlist">
          {items.map((l) => (
            <LiquidRow key={l.id} l={l} list={items} tags={tags} onOpen={onOpen}>
              <ShelfMeter liquid={l} />
            </LiquidRow>
          ))}
        </ul>
      ) : (
        none
      );
    case 'dates':
      return rows((l) => {
        const v = valueOf(l);
        if (typeof v !== 'string') return null;
        return (
          <span className="wrow__date">
            <time className="num" dateTime={v}>
              {formatDate(v)}
            </time>
            <span className="muted">{relativeDays(v)}</span>
          </span>
        );
      });
    case 'top':
    case 'low':
      return rows((l) =>
        field?.type === 'rating' ? (
          <Stars value={Number(valueOf(l)) || null} max={field.config.stars || 5} />
        ) : field ? (
          <span className="num">
            <FieldValue field={field} value={valueOf(l)} tags={tags} />
          </span>
        ) : null,
      );
    case 'tags':
      return result.tags?.length ? <TagBars widget={w} result={result} go={go} /> : none;
    case 'donut':
      return result.segments?.some((s) => s.count > 0) ? (
        <DonutWidget widget={w} result={result} field={field} go={go} />
      ) : (
        none
      );
    case 'ratings':
      return result.count ? <RatingColumns result={result} /> : none;
    case 'timeline':
      return result.count ? (
        <TimelineColumns result={result} field={field} purchase={!!field && field.id === preferences.roles.purchase} />
      ) : (
        <p className="widget__none">Keine Daten in den letzten 12 Monaten.</p>
      );
    case 'shelfStatus':
      if (!preferences.shelfLifeMonths && !result.count)
        return <p className="widget__none">Keine Haltedauer festgelegt.</p>;
      return result.count ? <ShelfStack result={result} /> : none;
    default:
      return none;
  }
}

/** Line under a widget's title, where the setting changes what the list means. */
export function widgetSubtitle(w: Widget, result?: WidgetResult, field?: Field) {
  if (w.type !== 'low' || !w.threshold) return undefined;
  const limit = `${formatNumber(w.threshold)}${field?.config.unit ? ' ' + field.config.unit : ''}`;
  const n = result?.count;
  const what = w.inclusive ? `höchstens ${limit}` : `unter ${limit}`;
  return n === undefined ? what[0].toUpperCase() + what.slice(1) : `${n} ${n === 1 ? 'Liquid' : 'Liquids'} ${w.inclusive ? 'mit ' : ''}${what}`;
}
