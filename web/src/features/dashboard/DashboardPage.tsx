/*
 * Übersicht: key figures as a band, lists and charts in rows of equal height, and the
 * customise mode ("Anpassen", administrator only) that edits a draft of the whole layout.
 */
import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from 'react';
import { api, APIError } from '../../app/api';
import { useAction, useApp, useCanEdit, useDirty, useLoad } from '../../app/state';
import type { Layout, Liquid, Widget, WidgetResult } from '../../app/types';
import { ErrorMessage } from '../../components/ui';
import { Button } from '../../ui/controls';
import { Empty, PageHeader, Skeleton } from '../../ui/display';
import { focusLater, neighbour, openSel } from '../../ui/focus';
import { Icon } from '../../ui/icons';
import { Confirm, Menu, useToast } from '../../ui/overlays';
import { LiquidDetail } from '../liquids/LiquidDetail';
import { LiquidEditor } from '../liquids/LiquidEditor';
import { useTags } from '../liquids/data';
import { WidgetEditor } from './WidgetEditor';
import { MAX_WIDGETS, bands, isStat, move, ownFilter, titleOf } from './widgetData';
import {
  StatWidget,
  WidgetBody,
  WidgetLink,
  WidgetSkeleton,
  widgetSubtitle,
  type Open,
} from './widgets';

const TOTAL = 'overview-total';
interface Results {
  /** The widgets and settings these results answer; older ones still show while new load. */
  key: string;
  items: WidgetResult[];
  /** All liquids, or undefined when unknown. */
  total?: number;
  /** Liquids each filtered favourites widget counts from, by widget id. */
  all: Record<string, number | undefined>;
}

/** Shows a skeleton only when loading takes longer than 300 ms. */
function useLate(active: boolean, ms = 300) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!active) return setLate(false);
    const t = setTimeout(() => setLate(true), ms);
    return () => clearTimeout(t);
  }, [active, ms]);
  return late;
}

export function DashboardPage() {
  const { fields, preferences, navigate } = useApp();
  const canEdit = useCanEdit();
  const toast = useToast();
  const tags = useTags();
  const layout = useLoad((s) => api<Layout>('/dashboard', 'GET', undefined, s), []);
  const [draft, setDraft] = useState<Layout>();
  const [editing, setEditing] = useState<Widget | 'new'>();
  const [discard, setDiscard] = useState(false);
  const [detail, setDetail] = useState<{ liquid: Liquid; list: Liquid[] }>();
  const [adding, setAdding] = useState(false);
  const [editLiquid, setEditLiquid] = useState<{ liquid: Liquid; duplicate?: boolean }>();
  const [said, setSaid] = useState('');
  const a = useAction();
  const widgets = draft?.widgets ?? layout.data?.widgets ?? [];
  // The order does not change what a widget shows, so reordering does not query again.
  const content = JSON.stringify([...widgets].sort((x, y) => (x.id < y.id ? -1 : 1)));
  const queryKey = content + '|' + preferences.shelfLifeMonths;
  const query = useLoad<Results>(
    async (s) => {
      // Totals the widgets do not carry: the whole collection, and the base of each
      // filtered "Favoriten" ("von 8 markiert"). One extra query, no API change.
      const extra = [
        { id: TOTAL, type: 'count', title: '', size: 'small' },
        ...widgets
          .filter((w) => w.type === 'favorites' && ownFilter(w.filters))
          .map((w) => ({ id: 'all-' + w.id, type: 'count', title: '', size: 'small', filters: w.filters })),
      ].slice(0, MAX_WIDGETS);
      const [main, more] = await Promise.all([
        widgets.length
          ? api<{ items: WidgetResult[] }>('/dashboard/query', 'POST', { widgets }, s)
          : Promise.resolve({ items: [] as WidgetResult[] }),
        api<{ items: WidgetResult[] }>('/dashboard/query', 'POST', { widgets: extra }, s).catch((e) => {
          if (e?.name === 'AbortError') throw e;
          return undefined;
        }),
      ]);
      const count = (id: string) => more?.items?.find((r) => r.id === id && !r.error)?.count;
      return {
        key: queryKey,
        items: main.items ?? [],
        total: count(TOTAL),
        all: Object.fromEntries(widgets.map((w) => [w.id, ownFilter(w.filters) ? count('all-' + w.id) : count(TOTAL)])),
      };
    },
    [content, preferences.shelfLifeMonths],
  );
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(layout.data);
  useDirty(dirty);
  const late = useLate((layout.loading && !layout.data) || (query.loading && !query.data));

  const startEdit = () => {
    if (!layout.data) return;
    setDraft(structuredClone(layout.data));
    focusLater(['.overview__hint']);
  };
  const stopEdit = () => {
    setDraft(undefined);
    setDiscard(false);
    a.setError(undefined);
    focusLater(['[data-customize]']);
  };
  const setWidgets = (next: Widget[]) => draft && setDraft({ ...draft, widgets: next });
  const announce = (text: string) => setSaid(text);
  const reorder = (from: number, to: number) => {
    if (!draft || to < 0 || to >= draft.widgets.length || from === to) return;
    const w = draft.widgets[from];
    setWidgets(move(draft.widgets, from, to));
    announce(`„${titleOf(w)}“ an Position ${to + 1} von ${draft.widgets.length}`);
  };
  const remove = (w: Widget) => {
    if (!draft) return;
    const next = neighbour(draft.widgets, [w.id]);
    setWidgets(draft.widgets.filter((x) => x.id !== w.id));
    announce(`„${titleOf(w)}“ entfernt`);
    focusLater([next && `[data-widget-menu="${CSS.escape(next)}"]`, '.widget-add']);
  };
  const save = () =>
    void a.run(async () => {
      const saved = await api<Layout>('/dashboard', 'PUT', draft);
      layout.setData(saved);
      setDraft(undefined);
      toast('Übersicht gespeichert');
      focusLater(['[data-customize]']);
    });
  const open: Open = (liquid, list) => setDetail({ liquid, list });
  const go = (url: string) => navigate(url);
  const results = query.data;
  // Until the query for exactly these widgets has answered, a widget without a result is
  // loading, not empty: the query starts in an effect, one render after the layout arrives.
  const pending = query.loading || results?.key !== queryKey;
  const empty = results?.total === 0 && !draft;
  const loadError = layout.error || (query.error && !results ? query.error : undefined);

  const frame = (w: Widget, i: number) => {
    const result = results?.items.find((r) => r.id === w.id);
    const field = fields.find((f) => f.id === w.fieldId);
    const stat = isStat(w.type);
    const title = titleOf(w);
    const subtitle = widgetSubtitle(w, result, field);
    return (
      <WidgetFrame
        key={w.id}
        widget={w}
        editing={!!draft}
        index={i}
        count={widgets.length}
        onMove={(to) => reorder(i, to)}
        onDrop={(from) => reorder(from, i)}
        onEdit={() => setEditing(w)}
        onRemove={() => remove(w)}
      >
        {stat ? (
          <StatWidget
            w={w}
            result={result}
            field={field}
            all={results?.all[w.id]}
            loading={pending}
            late={late}
            go={go}
          />
        ) : (
          <>
            <header className="widget__head">
              <div className="widget__heading">
                <h2 className="widget__title" id={'wt-' + w.id}>
                  {title}
                </h2>
                {subtitle && <p className="widget__subtitle">{subtitle}</p>}
              </div>
              <WidgetLink w={w} field={field} go={go} />
            </header>
            <div className="widget__body">
              {result ? (
                <WidgetBody w={w} result={result} field={field} tags={tags.data} onOpen={open} go={go} />
              ) : pending ? (
                late && <WidgetSkeleton />
              ) : (
                <p className="widget__none">Keine Daten für dieses Widget.</p>
              )}
            </div>
          </>
        )}
      </WidgetFrame>
    );
  };

  return (
    <div className="overview">
      <PageHeader
        title="Übersicht"
        actions={
          canEdit &&
          (draft ? (
            <>
              <span className="muted num hide-phone">
                {draft.widgets.length} von {MAX_WIDGETS} Widgets
              </span>
              <Button onClick={() => (dirty ? setDiscard(true) : stopEdit())}>Abbrechen</Button>
              <Button variant="primary" loading={a.busy} disabled={a.busy} onClick={save}>
                Speichern
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" icon="sliders" disabled={!layout.data} onClick={startEdit} data-customize="">
                Anpassen
              </Button>
              {!empty && (
                <Button variant="primary" icon="plus" className="hide-compact" onClick={() => setAdding(true)}>
                  Liquid hinzufügen
                </Button>
              )}
            </>
          ))
        }
      />
      {draft && (
        <p className="overview__hint" tabIndex={-1}>
          <Icon name="info" size="sm" />
          <span>
            <span className="overview__hint-fine">Widgets ziehen, um sie zu ordnen. </span>
            <span className="overview__hint-coarse">Widgets über ihr Menü ordnen. </span>
            Änderungen gelten erst nach „Speichern“.
          </span>
        </p>
      )}
      {draft && <ErrorMessage error={a.error} />}
      {draft && (
        <p className="visually-hidden" role="status">
          {said}
        </p>
      )}
      {loadError ? (
        <div className="panel">
          <Empty
            title="Übersicht konnte nicht geladen werden"
            icon="error"
            actions={
              <Button icon="refresh" onClick={() => (layout.error ? layout.reload() : query.reload())}>
                Erneut versuchen
              </Button>
            }
          >
            {loadError instanceof APIError
              ? `${loadError.message.replace(/\.$/, '')}. Später erneut versuchen.`
              : 'Der Server antwortet nicht. Verbindung prüfen und erneut versuchen.'}
          </Empty>
        </div>
      ) : !layout.data ? (
        <div className="widgets" aria-busy="true">
          <p className="visually-hidden" role="status">
            Übersicht wird geladen
          </p>
          {late && (
            <>
              <div className="stat-band" style={{ '--stats': 4 } as CSSProperties} aria-hidden="true">
                {[0, 1, 2, 3].map((k) => (
                  <div className="stat" key={k}>
                    <Skeleton h={12} w="50%" />
                    <Skeleton h={30} w={56} className="overview__value-skeleton" />
                  </div>
                ))}
              </div>
              {['wide', 'medium'].map((size) => (
                <div key={size} className={`widget widget--${size} widget--loading`} aria-hidden="true">
                  <div className="widget__body">
                    <WidgetSkeleton />
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      ) : empty ? (
        <div className="panel">
          <Empty
            title={canEdit ? 'Willkommen bei Puffolio' : 'Noch keine Liquids'}
            icon="collection"
            actions={
              canEdit && (
                <>
                  <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
                    Erstes Liquid hinzufügen
                  </Button>
                  <Button icon="fields" onClick={() => navigate('/settings?section=fields')}>
                    Felder ansehen
                  </Button>
                </>
              )
            }
          >
            {canEdit
              ? 'Die Übersicht füllt sich, sobald die Sammlung Liquids enthält. Die Starter-Felder sind schon eingerichtet.'
              : 'Sobald Liquids angelegt sind, erscheinen hier Kennzahlen und Listen.'}
          </Empty>
        </div>
      ) : !widgets.length && !draft ? (
        <div className="panel">
          <Empty
            title="Noch keine Widgets"
            icon="overview"
            actions={
              canEdit && (
                <Button
                  icon="plus"
                  onClick={() => {
                    startEdit();
                    setEditing('new');
                  }}
                >
                  Widget hinzufügen
                </Button>
              )
            }
          >
            {canEdit
              ? 'Kennzahlen, Listen und Diagramme lassen sich unter „Anpassen“ hinzufügen.'
              : 'Hier erscheinen Kennzahlen und Listen, sobald die Übersicht eingerichtet ist.'}
          </Empty>
        </div>
      ) : (
        <div
          className={'widgets ' + (draft ? 'widgets--editing' : '')}
          aria-busy={pending || undefined}
        >
          {!!query.error && results && (
            <div className="widgets__notice">
              <ErrorMessage error={query.error} />
              <Button size="sm" icon="refresh" onClick={query.reload}>
                Erneut versuchen
              </Button>
            </div>
          )}
          {/* One flat keyed list, so a widget that moves keeps its element (and focus). */}
          {bands(widgets, !!draft).flatMap((group) =>
            group.band ? (
              <section
                key={'band-' + group.items[0].w.id}
                className={'stat-band ' + (group.items.length === 1 ? 'stat-band--single' : '')}
                style={{ '--stats': group.items.length } as CSSProperties}
                aria-label="Kennzahlen"
              >
                {group.items.map(({ w }) => (
                  <StatWidget
                    key={w.id}
                    w={w}
                    result={results?.items.find((r) => r.id === w.id)}
                    field={fields.find((f) => f.id === w.fieldId)}
                    all={results?.all[w.id]}
                    loading={pending}
                    late={late}
                    go={go}
                  />
                ))}
              </section>
            ) : (
              group.items.map(({ w, i }) => frame(w, i))
            ),
          )}
          {draft && (
            <button
              type="button"
              className="widget-add"
              disabled={draft.widgets.length >= MAX_WIDGETS}
              onClick={() => setEditing('new')}
            >
              <Icon name="plus" />
              Widget hinzufügen
              {draft.widgets.length >= MAX_WIDGETS && (
                <span className="widget-add__note">Höchstens {MAX_WIDGETS} Widgets</span>
              )}
            </button>
          )}
        </div>
      )}
      {editing && (
        <WidgetEditor
          widget={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(undefined)}
          onApply={(w) => {
            setDraft((d) =>
              d
                ? {
                    ...d,
                    widgets: editing === 'new' ? [...d.widgets, w] : d.widgets.map((x) => (x.id === w.id ? w : x)),
                  }
                : d,
            );
            announce(editing === 'new' ? `„${titleOf(w)}“ hinzugefügt` : `„${titleOf(w)}“ geändert`);
            setEditing(undefined);
          }}
        />
      )}
      {discard && (
        <Confirm
          title="Änderungen an der Übersicht verwerfen?"
          action="Verwerfen"
          danger
          onCancel={() => setDiscard(false)}
          onConfirm={stopEdit}
        >
          Die Übersicht bleibt, wie sie vorher war.
        </Confirm>
      )}
      {detail && (
        <LiquidDetail
          key={detail.liquid.id}
          liquid={detail.liquid}
          tags={tags.data || []}
          siblings={detail.list}
          onNavigate={(liquid) => setDetail({ liquid, list: detail.list })}
          returnFocus={openSel(detail.liquid.id)}
          onClose={() => setDetail(undefined)}
          onEdit={() => {
            setEditLiquid({ liquid: detail.liquid });
            setDetail(undefined);
          }}
          onDuplicate={() => {
            setEditLiquid({ liquid: detail.liquid, duplicate: true });
            setDetail(undefined);
          }}
          onChange={query.reload}
          onTrashed={(l) =>
            toast({
              message: `„${l.name}“ im Papierkorb`,
              action: {
                label: 'Rückgängig',
                run: () =>
                  void a.run(async () => {
                    await api('/liquids/' + l.id + '/restore', 'POST', { version: l.version });
                    query.reload();
                    focusLater([openSel(l.id)]);
                  }),
              },
            })
          }
        />
      )}
      {(adding || editLiquid) && (
        <LiquidEditor
          {...editLiquid}
          onClose={() => {
            setAdding(false);
            setEditLiquid(undefined);
          }}
          onSaved={(l) => {
            toast(adding || editLiquid?.duplicate ? `„${l.name}“ angelegt` : 'Änderungen gespeichert');
            setAdding(false);
            setEditLiquid(undefined);
            query.reload();
          }}
        />
      )}
    </div>
  );
}

let dragFrom = -1;

/** One widget; in the customise mode with a floating toolbar to drag and a menu to order. */
function WidgetFrame({
  widget: w,
  editing,
  index,
  count,
  onMove,
  onDrop,
  onEdit,
  onRemove,
  children,
}: {
  widget: Widget;
  editing: boolean;
  index: number;
  count: number;
  onMove: (to: number) => void;
  onDrop: (from: number) => void;
  onEdit: () => void;
  onRemove: () => void;
  children: ReactNode;
}) {
  const stat = isStat(w.type);
  const title = titleOf(w);
  const [over, setOver] = useState(false);
  const [dragging, setDragging] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const drag = editing
    ? {
        draggable: true,
        onDragStart: (e: DragEvent) => {
          dragFrom = index;
          setDragging(true);
          e.dataTransfer.effectAllowed = 'move';
          // Firefox starts a drag only with data.
          e.dataTransfer.setData('text/plain', w.id);
        },
        onDragEnd: () => {
          dragFrom = -1;
          setDragging(false);
        },
        onDragOver: (e: DragEvent) => {
          if (dragFrom < 0) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (!over && dragFrom !== index) setOver(true);
        },
        onDragLeave: (e: DragEvent) => {
          if (!ref.current?.contains(e.relatedTarget as Node)) setOver(false);
        },
        onDrop: (e: DragEvent) => {
          e.preventDefault();
          setOver(false);
          if (dragFrom >= 0) onDrop(dragFrom);
          dragFrom = -1;
        },
      }
    : {};
  return (
    <section
      ref={ref}
      className={[
        'widget',
        'widget--' + w.size,
        stat && 'widget--stat',
        dragging && 'widget--dragging',
        over && 'widget--over',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={stat ? title : undefined}
      aria-labelledby={stat ? undefined : 'wt-' + w.id}
      {...drag}
    >
      {editing && (
        <div className="widget__edit">
          <span className="drag-handle" aria-hidden="true" data-tip="Ziehen zum Ordnen">
            <Icon name="grip" size="sm" />
          </span>
          <Menu
            label={`${title} anpassen`}
            items={[
              { label: 'Bearbeiten', icon: 'edit', onSelect: onEdit },
              { label: 'Nach vorne', icon: 'chevronLeft', disabled: index === 0, onSelect: () => onMove(index - 1) },
              {
                label: 'Nach hinten',
                icon: 'chevronRight',
                disabled: index === count - 1,
                onSelect: () => onMove(index + 1),
              },
              { separator: true, label: '' },
              { label: 'Entfernen', icon: 'trash', danger: true, onSelect: onRemove },
            ]}
            trigger={(p) => (
              <button
                {...p}
                type="button"
                className="btn btn--ghost btn--icon btn--sm"
                aria-label={`${title} anpassen`}
                data-tip={`${title} anpassen`}
                data-widget-menu={w.id}
              >
                <Icon name="more" size="sm" />
              </button>
            )}
          />
        </div>
      )}
      {children}
    </section>
  );
}
