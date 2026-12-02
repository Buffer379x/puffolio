import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { api, APIError, download } from '../../app/api';
import { useAction, useApp, useCanEdit, useLoad } from '../../app/state';
import type { Field, Filter, Liquid, Page, SavedView } from '../../app/types';
import { paletteColor } from '../../components/PalettePicker';
import { ErrorMessage } from '../../components/ui';
import { Button, IconButton, SearchField, Segmented } from '../../ui/controls';
import { Empty, EmptyBottle, PageHeader, Pagination } from '../../ui/display';
import { focusLater, neighbour, openSel } from '../../ui/focus';
import { Icon } from '../../ui/icons';
import { Confirm, Menu, useToast, type MenuItem } from '../../ui/overlays';
import { saveBlob } from '../fields/values';
import { BulkTagDialog } from './BulkTagDialog';
import { cardLayout, shelfEnabled, shownFields } from './cardLayout';
import { useTags } from './data';
import { FieldsDialog } from './FieldsDialog';
import { ActiveChip, FilterChips } from './FilterChips';
import { FilterDrawer } from './FilterDrawer';
import {
  countConditions,
  facetCount,
  facetFields,
  joinFacets,
  splitFacets,
  withoutUnknownTags,
  type Facets,
} from './filters';
import { formatDecimal } from '../fields/values';
import { CardSkeleton, LiquidCard } from './LiquidCard';
import { LiquidDetail } from './LiquidDetail';
import { LiquidEditor } from './LiquidEditor';
import { LiquidRows } from './LiquidRows';
import { LiquidTable, sortableTypes } from './LiquidTable';
import { SavedViews } from './SavedViews';
import {
  extraParams,
  readView,
  storeCompact,
  storedCompact,
  viewOf,
  withoutParams,
  writeView,
  type ViewState,
} from './viewState';

/** Sorting by a name reads A to Z; sorting by anything measured leads with the highest. */
const defaultDirection = (sort: string, fields: Field[]) =>
  sort === 'name' ||
  sort === 'shelf' ||
  fields.find((f) => 'field:' + f.id === sort)?.type === 'text'
    ? 'asc'
    : 'desc';

/** A media query that also works where the browser API is missing (tests). */
function useMediaQuery(query: string) {
  const get = () => typeof matchMedia === 'function' && !!matchMedia(query)?.matches;
  const [match, setMatch] = useState(get);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const m = matchMedia(query);
    const on = () => setMatch(!!m?.matches);
    on();
    m?.addEventListener?.('change', on);
    return () => m?.removeEventListener?.('change', on);
  }, [query]);
  return match;
}

/** The width of an element as it changes (sidebar, icon rail, window). 0 until measured. */
function useWidth(ref: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return width;
}

const withParam = (query: string, key: string, value: string) => {
  const p = new URLSearchParams(query);
  p.set(key, value);
  return '?' + p.toString();
};

export function LiquidsPage({ query }: { query: string }) {
  const { fields, preferences, savePreferences, navigate } = useApp();
  const toast = useToast();
  const canEdit = useCanEdit();
  const params = new URLSearchParams(query);
  const q = readView(query);
  // Without a view in the address the saved display opens: the grid unless someone chose the
  // list (the administrator's choice is saved on the server, a visitor's in this browser).
  if (!params.has('view')) q.view = preferences.view;
  const openId = params.get('liquid');
  const wantsNew = canEdit && params.get('new') === '1';
  const [search, setSearch] = useState(q.search);
  const [editing, setEditing] = useState<{ liquid?: Liquid; duplicate?: boolean }>();
  const [filterOpen, setFilterOpen] = useState(false);
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [selectMode, setSelectMode] = useState(false);
  const [bulk, setBulk] = useState<'trash' | 'tag'>();
  const [compact, setCompact] = useState(storedCompact);
  const a = useAction();
  const tags = useTags();
  const tagList = tags.data || [];
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box);
  const phone = useMediaQuery('(max-width: 719px)');
  const coarse = useMediaQuery('(pointer: coarse)');
  // Rows instead of the table when the table would not fit its container (tablets, icon
  // rail): the administrator's table needs about 800 px with check boxes and actions.
  const asRows = phone || (width > 0 && width < (canEdit ? 800 : 700));

  const views = useLoad(
    (s) =>
      canEdit
        ? api<{ items: SavedView[] }>('/saved-views', 'GET', undefined, s)
        : Promise.resolve({ items: [] as SavedView[] }),
    [canEdit],
  );
  // The display is not part of the request, so switching it keeps the page as it is.
  const request = writeView({ ...q, view: 'grid' });
  const requestRef = useRef(request);
  requestRef.current = request;
  const list = useLoad(
    (s) => api<Page<Liquid>>('/liquids' + request, 'GET', undefined, s),
    [request],
  );
  const narrowed = !!(q.search || q.filters || q.favorite);
  const listOk = !!list.data && !list.error;
  // "2 von 8 Liquids": the size of the whole collection while a search or filter narrows it.
  const whole = useLoad(
    (s) =>
      narrowed && listOk
        ? api<Page<Liquid>>('/liquids?page=1&pageSize=1', 'GET', undefined, s)
        : Promise.resolve(undefined),
    [narrowed, listOk, list.data],
  );
  const items = list.data?.items || [];
  const total = list.data?.total ?? 0;

  const urlFor = (s: ViewState, keep = true) => {
    const p = new URLSearchParams(writeView(s));
    if (keep) for (const [k, v] of extraParams(query)) p.set(k, v);
    return '/liquids?' + p.toString();
  };
  const update = (patch: Partial<ViewState>, options?: { replace?: boolean }) =>
    navigate(urlFor({ ...q, ...patch }), options);

  useEffect(() => setSearch(q.search), [q.search]);
  useEffect(() => {
    if (search === q.search) return;
    const timer = setTimeout(() => update({ search, page: 1 }), 250);
    return () => clearTimeout(timer);
  }, [search, q.search, request]);
  // Replaces the address, so going back does not land on the stale link again.
  useEffect(() => {
    if (tags.loading || tags.error || !tags.data) return;
    const clean = withoutUnknownTags(q.filters, tags.data, fields);
    if (clean === q.filters) return;
    update({ filters: clean, page: 1 }, { replace: true });
    toast('Gelöschter Tag aus dem Filter entfernt');
  }, [tags.loading, tags.data, tags.error, request]);
  useEffect(() => setSelected([]), [request]);
  // A page that emptied (the last liquids went to the trash) steps back to the last one.
  useEffect(() => {
    if (!list.data || list.loading || list.error) return;
    const pages = Math.max(1, Math.ceil(list.data.total / q.pageSize));
    if (q.page > pages) update({ page: pages }, { replace: true });
  }, [list.data]);

  /** Loads the current page again and resolves when it shows, for focus after a change. */
  const refresh = async () => {
    const r = requestRef.current;
    try {
      const page = await api<Page<Liquid>>('/liquids' + r);
      if (requestRef.current === r) list.setData(page);
    } catch {
      list.reload();
    }
  };
  const replaceItem = (next: Liquid) => {
    if (list.data)
      list.setData({
        ...list.data,
        items: list.data.items.map((l) => (l.id === next.id ? next : l)),
      });
  };

  // The open detail: from the page, else fetched by its id (a link, the quick search).
  const fromPage = openId ? items.find((l) => l.id === openId) : undefined;
  const [fetched, setFetched] = useState<Liquid>();
  const lastOpen = useRef<Liquid>(undefined);
  const closeDetail = () => navigate('/liquids' + withoutParams(query, ['liquid']), { replace: true });
  useEffect(() => {
    if (!openId || fromPage || fetched?.id === openId || (!list.data && list.loading)) return;
    const c = new AbortController();
    api<Liquid>('/liquids/' + encodeURIComponent(openId), 'GET', undefined, c.signal)
      .then((l) => {
        if (l.deletedAt) throw new Error('trashed');
        setFetched(l);
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return;
        toast({
          message: 'Dieses Liquid gibt es nicht mehr. Es liegt vielleicht im Papierkorb.',
          tone: 'error',
        });
        closeDetail();
      });
    return () => c.abort();
  }, [openId, !!fromPage, !list.data && list.loading]);
  const found =
    fromPage ?? (fetched?.id === openId ? fetched : undefined) ?? (lastOpen.current?.id === openId ? lastOpen.current : undefined);
  if (openId && found) lastOpen.current = found;
  const open = openId ? found : undefined;
  const openLiquid = (l: Liquid) => navigate('/liquids' + withParam(query, 'liquid', l.id));

  const closeEditor = () => {
    setEditing(undefined);
    if (params.has('new')) navigate('/liquids' + withoutParams(query, ['new']), { replace: true });
  };
  const editor = editing ?? (wantsNew ? {} : undefined);

  const favorite = (l: Liquid) =>
    void a.run(async () => {
      replaceItem({ ...l, favorite: !l.favorite });
      try {
        replaceItem(
          await api<Liquid>('/liquids/' + l.id, 'PATCH', {
            version: l.version,
            favorite: !l.favorite,
          }),
        );
      } catch (e) {
        replaceItem(l);
        throw e;
      }
      if (q.favorite) await refresh();
    });
  const restore = (ids: string[]) =>
    void a.run(async () => {
      await api('/liquids/bulk', 'POST', { ids, action: 'restore' });
      await refresh();
      focusLater([openSel(ids[0])]);
    });
  const trashed = (ids: string[], names: string[], next: string | undefined) => {
    focusLater([next && openSel(next)]);
    toast({
      message: ids.length === 1 ? `„${names[0]}“ im Papierkorb` : `${ids.length} Liquids im Papierkorb`,
      action: { label: 'Rückgängig', run: () => restore(ids) },
    });
  };
  const trashOne = (l: Liquid) =>
    void a.run(async () => {
      const next = neighbour(items, [l.id]);
      await api<Liquid>('/liquids/' + l.id, 'DELETE', { version: l.version });
      setSelected((s) => s.filter((x) => x !== l.id));
      await refresh();
      trashed([l.id], [l.name], next);
    });
  const trashSelected = () =>
    void a.run(async () => {
      const ids = selected;
      const next = neighbour(items, ids);
      const names = items.filter((l) => ids.includes(l.id)).map((l) => l.name);
      await api('/liquids/bulk', 'POST', { ids, action: 'trash' });
      setBulk(undefined);
      setSelected([]);
      setSelectMode(false);
      await refresh();
      trashed(ids, names, next);
    });
  const exportIds = (ids: string[], name: string) =>
    void a.run(async () => {
      saveBlob(await download('/exports', { ids }), name);
      toast(ids.length === 1 ? 'Export mit 1 Liquid erstellt' : `Export mit ${ids.length} Liquids erstellt`);
    });
  const actionsFor = (l: Liquid): MenuItem[] => [
    { label: 'Bearbeiten', icon: 'edit', onSelect: () => setEditing({ liquid: l }) },
    { label: 'Duplizieren', icon: 'copy', onSelect: () => setEditing({ liquid: l, duplicate: true }) },
    { label: 'Exportieren', icon: 'download', onSelect: () => exportIds([l.id], 'puffolio-liquid.zip') },
    { separator: true, label: '' },
    { label: 'In Papierkorb', icon: 'trash', danger: true, onSelect: () => trashOne(l) },
  ];
  const toggleSelected = (id: string, on: boolean) =>
    setSelected((s) => (on ? (s.includes(id) ? s : [...s, id]) : s.filter((x) => x !== id)));

  // Filters: the facets of the drawer and chips, and the own conditions beside them.
  const ff = useMemo(() => facetFields(fields), [fields]);
  const { facets, custom } = splitFacets(q.filters, ff);
  const setFilters = (next: Filter | undefined) => update({ filters: next, page: 1 });
  const setFacets = (patch: Partial<Facets>) => setFilters(joinFacets(custom, { ...facets, ...patch }, ff));
  const filterCount = (q.favorite ? 1 : 0) + facetCount(facets) + countConditions(custom);
  const reset = () => {
    setSearch('');
    update({ favorite: false, filters: undefined, search: '', page: 1 });
  };
  const setView = (view: 'grid' | 'list') => {
    update({ view });
    void a.run(() => savePreferences({ view }));
  };

  // What the views show.
  const layout = cardLayout(fields, preferences);
  const shelfOn = shelfEnabled(preferences);
  const listShown = shownFields(fields, preferences, 'list');
  const imageRole = fields.find((f) => f.id === preferences.roles.image && !f.archived);
  const showImage = preferences.images && (!imageRole || listShown.includes(imageRole));
  const listFields = listShown.filter((f) => f !== imageRole);
  const subtitle = listFields.find((f) => f.type === 'text');
  const columns = listFields.filter((f) => f !== subtitle);
  const sorts = [
    { key: 'createdAt', label: 'Zuletzt hinzugefügt' },
    { key: 'updatedAt', label: 'Zuletzt geändert' },
    { key: 'name', label: 'Name' },
    { key: 'favorite', label: 'Favoriten zuerst' },
    ...(shelfOn ? [{ key: 'shelf', label: 'Haltbarkeit' }] : []),
    ...fields
      .filter((f) => !f.archived && sortableTypes.includes(f.type))
      .map((f) => ({ key: 'field:' + f.id, label: f.label })),
  ];
  const sort = sorts.find((s) => s.key === q.sort) ?? { key: q.sort, label: 'Feld nicht verfügbar' };
  const sortBy = (key: string) =>
    update(
      q.sort === key
        ? { direction: q.direction === 'asc' ? 'desc' : 'asc', page: 1 }
        : { sort: key, direction: defaultDirection(key, fields), page: 1 },
    );
  const searchable = fields.filter(
    (f) => !f.archived && f.config.searchable && (f.type === 'text' || f.type === 'longtext'),
  );
  const placeholder = ['Name', ...searchable.slice(0, 2).map((f) => f.label)].join(', ');

  const failed = !!list.error;
  const emptyCollection = listOk && !narrowed && total === 0;
  const showToolbar = !emptyCollection && (!failed || narrowed);
  const selecting = selectMode || selected.length > 0;
  const savedViews = views.data?.items || [];
  const primaryTags = ff.tags ? tagList.filter((t) => t.fieldId === ff.tags!.id) : [];
  const wholeTotal = narrowed ? whole.data?.total : total;
  const meta = failed || !list.data ? undefined : narrowed && wholeTotal !== undefined ? (
    <>
      <span className="num">{total}</span> von <span className="num">{wholeTotal}</span>{' '}
      {wholeTotal === 1 ? 'Liquid' : 'Liquids'}
    </>
  ) : (
    <>
      <span className="num">{total}</span> {total === 1 ? 'Liquid' : 'Liquids'}
    </>
  );
  const pages = Math.max(1, Math.ceil(total / q.pageSize));
  const rangeText = (fieldId: string) => {
    const f = ff.numbers.find((x) => x.id === fieldId)!;
    const { min, max } = facets.ranges[fieldId];
    const unit = f.config.unit ? ' ' + f.config.unit : '';
    const n = (v: string) => formatDecimal(v);
    return min !== undefined && max !== undefined
      ? `${f.label} ${n(min)}–${n(max)}${unit}`
      : min !== undefined
        ? `${f.label} ab ${n(min)}${unit}`
        : `${f.label} bis ${n(max!)}${unit}`;
  };

  let body;
  if (failed) {
    const e = list.error;
    body = (
      <div className="panel" role="alert">
        <Empty
          title="Sammlung konnte nicht geladen werden"
          icon="error"
          actions={
            <Button icon="refresh" onClick={list.reload}>
              Erneut versuchen
            </Button>
          }
        >
          {e instanceof APIError && e.status < 500 ? (
            <>
              <span>{e.message}</span>
              {narrowed ? ' Filter prüfen oder zurücksetzen.' : ''}
            </>
          ) : (
            'Der Server antwortet nicht. Verbindung prüfen und erneut versuchen.'
          )}
        </Empty>
      </div>
    );
  } else if (!list.data) {
    body = (
      <div className="liquid-grid" aria-busy="true">
        <span className="visually-hidden" role="status">
          Sammlung wird geladen
        </span>
        {Array.from({ length: 10 }, (_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
    );
  } else if (emptyCollection) {
    body = (
      <div className="panel">
        {canEdit ? (
          <Empty
            title="Noch keine Liquids"
            art={<EmptyBottle />}
            actions={
              <>
                <Button variant="primary" icon="plus" onClick={() => setEditing({})}>
                  Liquid hinzufügen
                </Button>
                <Button icon="upload" onClick={() => navigate('/settings?section=data')}>
                  Sammlung importieren
                </Button>
              </>
            }
          >
            Lege dein erstes Liquid mit Foto, Geschmack und Kaufdatum an. Alles Weitere lässt sich
            später ergänzen.
          </Empty>
        ) : (
          <Empty title="Noch keine Liquids">In dieser Sammlung gibt es noch nichts zu sehen.</Empty>
        )}
      </div>
    );
  } else if (!items.length) {
    body = (
      <div className="panel">
        <Empty
          title={q.search ? `Nichts gefunden für „${q.search}“` : 'Kein Liquid passt zu diesen Filtern'}
          icon="search"
          actions={total ? undefined : <Button onClick={reset}>Alles zurücksetzen</Button>}
        >
          {total ? 'Diese Seite ist leer.' : 'Suche kürzen oder einen Filter entfernen.'}
        </Empty>
      </div>
    );
  } else if (q.view === 'grid') {
    body = (
      <div className="liquid-grid">
        {items.map((l) => (
          <LiquidCard
            key={l.id}
            liquid={l}
            layout={layout}
            tags={tagList}
            onOpen={() => openLiquid(l)}
            onFavorite={canEdit ? () => favorite(l) : undefined}
            actions={canEdit ? actionsFor(l) : undefined}
            selected={selected.includes(l.id)}
            selecting={selecting}
            onSelect={
              canEdit && (!coarse || selecting) ? (on) => toggleSelected(l.id, on) : undefined
            }
          />
        ))}
      </div>
    );
  } else if (asRows) {
    body = (
      <LiquidRows
        items={items}
        shown={listFields}
        showImage={showImage}
        tags={tagList}
        onOpen={openLiquid}
        selected={selected}
        selecting={selectMode}
        onSelect={canEdit ? toggleSelected : undefined}
      />
    );
  } else {
    body = (
      <LiquidTable
        items={items}
        subtitle={subtitle}
        columns={columns}
        showImage={showImage}
        showShelf={shelfOn}
        tags={tagList}
        sort={q.sort}
        direction={q.direction}
        selected={selected}
        onSelect={canEdit ? toggleSelected : undefined}
        onSelectAll={(on) => setSelected(on ? items.map((l) => l.id) : [])}
        onSort={sortBy}
        onOpen={openLiquid}
        onFavorite={canEdit ? favorite : undefined}
        actionsFor={canEdit ? actionsFor : undefined}
        compact={compact}
      />
    );
  }

  return (
    <div className="collection" data-view={q.view} ref={box}>
      <PageHeader
        title="Sammlung"
        meta={meta}
        actions={
          canEdit && (
            <Button variant="primary" icon="plus" className="hide-compact" onClick={() => setEditing({})}>
              Liquid hinzufügen
            </Button>
          )
        }
      />
      {canEdit && !emptyCollection && !failed && (savedViews.length > 0 || narrowed) && (
        <SavedViews
          views={savedViews}
          state={q}
          narrowed={narrowed}
          href={(v) =>
            urlFor(v ? { ...q, ...viewOf(v), page: 1 } : { ...q, search: '', favorite: false, filters: undefined, page: 1 }, false)
          }
          onApply={(v) => {
            setSearch(v?.search || '');
            navigate(
              urlFor(
                v
                  ? { ...q, ...viewOf(v), page: 1 }
                  : { ...q, search: '', favorite: false, filters: undefined, page: 1 },
                false,
              ),
              { replace: true },
            );
          }}
          onChanged={views.reload}
        />
      )}
      {showToolbar && (
        <>
          <div className="toolbar">
            <div className="toolbar__search">
              <SearchField
                value={search}
                onChange={setSearch}
                label="Sammlung durchsuchen"
                placeholder={placeholder}
              />
            </div>
            <Button
              icon="filter"
              count={filterCount || undefined}
              aria-label={filterCount ? `Filter, ${filterCount} aktiv` : 'Filter'}
              onClick={() => setFilterOpen(true)}
            >
              <span className="hide-phone">Filter</span>
            </Button>
            <div className="toolbar__end">
              <span className="sort-anchor">
                <Menu
                  label="Sortierung"
                  items={[
                    { label: 'Sortieren nach', heading: true },
                    ...sorts.map((s) => ({
                      label: s.label,
                      checked: s.key === q.sort,
                      onSelect: () =>
                        update({ sort: s.key, direction: defaultDirection(s.key, fields), page: 1 }),
                    })),
                    ...(sorts.some((s) => s.key === q.sort)
                      ? []
                      : [{ label: sort.label, checked: true, onSelect: () => undefined }]),
                    { separator: true, label: '' },
                    {
                      label: 'Aufsteigend',
                      icon: 'sortAsc',
                      checked: q.direction === 'asc',
                      onSelect: () => update({ direction: 'asc', page: 1 }),
                    },
                    {
                      label: 'Absteigend',
                      icon: 'sortDesc',
                      checked: q.direction === 'desc',
                      onSelect: () => update({ direction: 'desc', page: 1 }),
                    },
                  ]}
                  trigger={(p) => (
                    <button
                      {...p}
                      type="button"
                      className="btn btn--ghost sort-btn"
                      aria-label={`Sortierung: ${sort.label}, ${q.direction === 'asc' ? 'aufsteigend' : 'absteigend'}`}
                    >
                      <Icon name={q.direction === 'asc' ? 'sortAsc' : 'sortDesc'} size="sm" />
                      <span className="hide-phone sort-btn__label">{sort.label}</span>
                    </button>
                  )}
                />
              </span>
              <Segmented
                label="Darstellung"
                value={q.view}
                onChange={setView}
                options={[
                  { value: 'grid', label: 'Kacheln', icon: 'grid' },
                  { value: 'list', label: 'Liste', icon: 'list' },
                ]}
              />
              <Menu
                label="Anzeige"
                items={[
                  { label: 'Darstellung', heading: true },
                  { label: 'Kacheln', icon: 'grid', checked: q.view === 'grid', onSelect: () => setView('grid') },
                  { label: 'Liste', icon: 'list', checked: q.view === 'list', onSelect: () => setView('list') },
                  { separator: true, label: '' },
                  { label: 'Anzeige', heading: true },
                  {
                    label: 'Bilder zeigen',
                    toggle: true,
                    checked: preferences.images,
                    onSelect: () => void a.run(() => savePreferences({ images: !preferences.images })),
                  },
                  ...(q.view === 'list' && !asRows
                    ? [
                        {
                          label: 'Kompakte Zeilen',
                          toggle: true,
                          checked: compact,
                          onSelect: () => {
                            storeCompact(!compact);
                            setCompact(!compact);
                          },
                        },
                      ]
                    : []),
                  { separator: true, label: '' },
                  {
                    label: q.view === 'list' ? 'Spalten wählen…' : 'Felder auf Kacheln wählen…',
                    icon: 'fields',
                    onSelect: () => setFieldsOpen(true),
                  },
                  ...(canEdit
                    ? [
                        {
                          label: 'Mehrere auswählen',
                          toggle: true,
                          checked: selecting,
                          onSelect: () => {
                            if (selecting) {
                              setSelectMode(false);
                              setSelected([]);
                            } else setSelectMode(true);
                          },
                        },
                      ]
                    : []),
                ]}
                trigger={(p) => (
                  <button
                    {...p}
                    type="button"
                    className="btn btn--ghost btn--icon"
                    aria-label="Anzeige"
                    data-tip="Anzeige"
                  >
                    <Icon name="sliders" />
                  </button>
                )}
              />
            </div>
          </div>
          <div className="chips" role="group" aria-label="Schnellfilter">
            <button
              type="button"
              className="chip"
              aria-pressed={q.favorite}
              onClick={() => update({ favorite: !q.favorite, page: 1 })}
            >
              <Icon name={q.favorite ? 'heartFilled' : 'heart'} size="sm" className={q.favorite ? 'is-fav' : ''} />
              Favoriten
            </button>
            {primaryTags.map((t) => {
              const on = facets.tags.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  className="chip"
                  aria-pressed={on}
                  onClick={() =>
                    setFacets({ tags: on ? facets.tags.filter((x) => x !== t.id) : [...facets.tags, t.id] })
                  }
                >
                  {on ? (
                    <Icon name="check" size="sm" className="chip__check" />
                  ) : (
                    <span
                      className="chip__dot"
                      style={{ '--chip-color': paletteColor(t.paletteId) } as CSSProperties}
                    />
                  )}
                  {t.name}
                </button>
              );
            })}
            {ff.selects.flatMap((f) =>
              (facets.options[f.id] || []).map((id) => (
                <ActiveChip
                  key={f.id + id}
                  label={`${f.label}: ${f.config.options?.find((o) => o.id === id)?.label || 'Option nicht verfügbar'}`}
                  onRemove={() =>
                    setFacets({
                      options: { ...facets.options, [f.id]: facets.options[f.id].filter((x) => x !== id) },
                    })
                  }
                />
              )),
            )}
            {ff.ratings
              .filter((f) => facets.ratings[f.id])
              .map((f) => (
                <ActiveChip
                  key={f.id}
                  label={`${f.label} ab ${facets.ratings[f.id]} ${facets.ratings[f.id] === 1 ? 'Stern' : 'Sternen'}`}
                  onRemove={() => setFacets({ ratings: { ...facets.ratings, [f.id]: 0 } })}
                />
              ))}
            {ff.numbers
              .filter((f) => facets.ranges[f.id])
              .map((f) => (
                <ActiveChip
                  key={f.id}
                  label={rangeText(f.id)}
                  onRemove={() => setFacets({ ranges: { ...facets.ranges, [f.id]: {} } })}
                />
              ))}
            {custom && (
              <FilterChips
                value={custom}
                fields={fields}
                tags={tagList}
                onChange={(next) => setFilters(joinFacets(next, facets, ff))}
              />
            )}
            {narrowed && (
              <Button variant="text" size="sm" className="chips__reset" onClick={reset}>
                Alles zurücksetzen
              </Button>
            )}
          </div>
        </>
      )}
      <ErrorMessage error={a.error || tags.error || views.error} />
      <div className="collection__body" aria-busy={(list.loading && !!list.data) || undefined}>
        {body}
      </div>
      {listOk && total > 24 && (
        <Pagination
          page={q.page}
          pages={pages}
          total={total}
          pageSize={q.pageSize}
          onPage={(p) => {
            update({ page: p });
            window.scrollTo?.({ top: 0 });
          }}
          onPageSize={(n) => update({ pageSize: n, page: 1 })}
        />
      )}
      {canEdit && selected.length > 0 && (
        <div className="bulk-bar" role="region" aria-label="Auswahl">
          <span className="bulk-bar__count">
            <span className="num">{selected.length}</span> ausgewählt
          </span>
          <Button
            size="sm"
            icon="tag"
            aria-label="Tags zuweisen"
            disabled={!ff.tags}
            onClick={() => setBulk('tag')}
          >
            <span className="hide-phone">Tags zuweisen</span>
          </Button>
          <Button
            size="sm"
            icon="download"
            aria-label="Exportieren"
            onClick={() => exportIds(selected, 'puffolio-auswahl.zip')}
          >
            <span className="hide-phone">Exportieren</span>
          </Button>
          <Button
            size="sm"
            variant="danger-ghost"
            icon="trash"
            aria-label="In Papierkorb"
            onClick={() => setBulk('trash')}
          >
            <span className="hide-phone">In Papierkorb</span>
          </Button>
          <IconButton
            size="sm"
            icon="close"
            label="Auswahl aufheben"
            onClick={() => {
              setSelected([]);
              setSelectMode(false);
            }}
          />
        </div>
      )}
      {filterOpen && (
        <FilterDrawer
          search={q.search}
          favorite={q.favorite}
          filters={q.filters}
          tags={tagList}
          onClose={() => setFilterOpen(false)}
          onApply={(next) => {
            setFilterOpen(false);
            update({ ...next, page: 1 });
          }}
        />
      )}
      {fieldsOpen && <FieldsDialog view={q.view} onClose={() => setFieldsOpen(false)} />}
      {bulk === 'trash' && (
        <Confirm
          title={
            selected.length === 1 ? '1 Liquid in den Papierkorb?' : `${selected.length} Liquids in den Papierkorb?`
          }
          action="In Papierkorb"
          danger
          busy={a.busy}
          onCancel={() => setBulk(undefined)}
          onConfirm={trashSelected}
        >
          <p>
            {selected.length === 1 ? 'Es bleibt' : 'Sie bleiben'} 30 Tage im Papierkorb und
            {selected.length === 1 ? ' lässt sich' : ' lassen sich'} dort wiederherstellen.
          </p>
          <ErrorMessage error={a.error} />
        </Confirm>
      )}
      {bulk === 'tag' && (
        <BulkTagDialog
          ids={selected}
          tags={tagList}
          onClose={() => setBulk(undefined)}
          onDone={() => {
            setBulk(undefined);
            setSelected([]);
            setSelectMode(false);
            void refresh();
          }}
        />
      )}
      {open && (
        <LiquidDetail
          liquid={open}
          tags={tagList}
          siblings={fromPage ? items : undefined}
          onNavigate={(l) => navigate('/liquids' + withParam(query, 'liquid', l.id), { replace: true })}
          returnFocus={openSel(open.id)}
          onClose={closeDetail}
          onEdit={() => {
            closeDetail();
            setEditing({ liquid: open });
          }}
          onDuplicate={() => {
            closeDetail();
            setEditing({ liquid: open, duplicate: true });
          }}
          onChange={(next) => {
            if (!next) return void refresh();
            replaceItem(next);
            if (fetched?.id === next.id) setFetched(next);
            if (lastOpen.current?.id === next.id) lastOpen.current = next;
          }}
          onTrashed={(t) => {
            const next = neighbour(items, [t.id]);
            setSelected((s) => s.filter((x) => x !== t.id));
            void refresh().then(() => trashed([t.id], [t.name], next));
          }}
        />
      )}
      {editor && (
        <LiquidEditor
          {...editor}
          onClose={() => {
            closeEditor();
            void refresh();
          }}
          onSaved={(saved) => {
            const created = !editor.liquid || !!editor.duplicate;
            closeEditor();
            void refresh().then(() => focusLater([openSel(saved.id)]));
            toast(created ? `„${saved.name}“ angelegt` : 'Änderungen gespeichert');
          }}
        />
      )}
    </div>
  );
}
