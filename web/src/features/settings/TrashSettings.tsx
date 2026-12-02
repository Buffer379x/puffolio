import { useEffect, useState } from 'react';
import { api } from '../../app/api';
import { useApp, useAction, useLoad } from '../../app/state';
import type { Liquid, Page } from '../../app/types';
import { ErrorMessage } from '../../components/ui';
import { Button, IconButton } from '../../ui/controls';
import { Empty, LiquidImage, Pagination, Skeleton } from '../../ui/display';
import { focusLater, neighbour } from '../../ui/focus';
import { Icon } from '../../ui/icons';
import { Confirm, Menu, useToast } from '../../ui/overlays';
import { useMediaQuery } from './useMediaQuery';

const PAGE_SIZE = 24;
/** The server removes trashed liquids for good after this many days. */
export const RETENTION_DAYS = 30;
const DAY = 86_400_000;

export function trashAge(deletedAt: string | undefined, now = Date.now()) {
  const days = deletedAt ? Math.max(0, Math.floor((now - Date.parse(deletedAt)) / DAY)) : 0;
  const left = Math.max(0, RETENTION_DAYS - days);
  const ago = new Intl.RelativeTimeFormat('de-DE', { numeric: 'auto' }).format(-days, 'day');
  return {
    ago,
    left: left ? (left === 1 ? 'noch 1 Tag' : `noch ${left} Tage`) : 'wird heute endgültig gelöscht',
  };
}

const rowSel = (id: string) => `[data-trash="${CSS.escape(id)}"] [data-focus]`;
const plural = (n: number) => `${n} ${n === 1 ? 'Liquid' : 'Liquids'}`;

/** Trashed liquids: restore one or a selection, or delete one for good. */
export function TrashSettings({ onChange }: { onChange: () => void }) {
  const { fields } = useApp();
  const toast = useToast();
  const rows = useMediaQuery('(max-width: 719px)');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [purge, setPurge] = useState<Liquid>();
  const a = useAction();
  const purging = useAction();
  const trash = useLoad(
    (s) =>
      api<Page<Liquid>>(
        `/liquids?trash=true&page=${page}&pageSize=${PAGE_SIZE}`,
        'GET',
        undefined,
        s,
      ),
    [page],
  );
  const items = trash.data?.items ?? [];
  const total = trash.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // The last entry of a later page went: show the page before.
  useEffect(() => {
    if (trash.data && !trash.data.items.length && page > 1) setPage(page - 1);
  }, [trash.data]);
  const sub = fields.find((f) => f.type === 'text' && !f.archived);
  const subtitle = (l: Liquid) => {
    const v = sub && l.values[sub.id]?.value;
    return typeof v === 'string' ? v : '';
  };
  const gone = (removed: string[]) => {
    const next = neighbour(items, removed);
    setSelected((s) => s.filter((id) => !removed.includes(id)));
    trash.reload();
    onChange();
    focusLater([next && rowSel(next), '.trash-settings h2, main h1[tabindex]']);
  };
  const restore = (l: Liquid) =>
    void a.run(async () => {
      await api('/liquids/' + l.id + '/restore', 'POST', { version: l.version });
      toast(`„${l.name}“ wiederhergestellt`);
      gone([l.id]);
    });
  const restoreSelected = () =>
    void a.run(async () => {
      const ids = selected;
      await api('/liquids/bulk', 'POST', { ids, action: 'restore' });
      toast(`${plural(ids.length)} wiederhergestellt`);
      gone(ids);
    });
  const select = (id: string, on: boolean) =>
    setSelected((s) => (on ? [...s, id] : s.filter((x) => x !== id)));
  const allOnPage = items.length > 0 && items.every((l) => selected.includes(l.id));
  const someOnPage = items.some((l) => selected.includes(l.id));

  if (trash.loading && !trash.data)
    return (
      <div className="stack-3" aria-busy="true">
        <p className="visually-hidden" role="status">
          Papierkorb wird geladen
        </p>
        <Skeleton h={36} w="40%" />
        <Skeleton h={160} r="var(--radius-lg)" />
      </div>
    );
  if (trash.error) return <ErrorMessage error={trash.error} />;
  if (!total)
    return (
      <div className="panel">
        <Empty title="Der Papierkorb ist leer" icon="trash">
          Gelöschte Liquids bleiben hier {RETENTION_DAYS} Tage und lassen sich wiederherstellen.
        </Empty>
      </div>
    );
  return (
    <div className="stack-3 trash-settings">
      <div className="section-bar">
        <span className="muted" role="status">
          {selected.length
            ? `${selected.length} ausgewählt`
            : `${plural(total)}, nach ${RETENTION_DAYS} Tagen endgültig gelöscht`}
        </span>
        <Button
          icon="restore"
          disabled={!selected.length}
          loading={a.busy && !!selected.length}
          onClick={() => {
            if (!a.busy) restoreSelected();
          }}
        >
          Auswahl wiederherstellen
        </Button>
      </div>
      <ErrorMessage error={a.error} />
      {rows ? (
        <ul className="trash-rows" aria-label="Papierkorb">
          {items.map((l) => {
            const age = trashAge(l.deletedAt);
            return (
              <li key={l.id} className={'trash-row' + (selected.includes(l.id) ? ' is-selected' : '')} data-trash={l.id}>
                <label className="check trash-row__check">
                  <input
                    type="checkbox"
                    aria-label={`${l.name} auswählen`}
                    checked={selected.includes(l.id)}
                    onChange={(e) => select(l.id, e.target.checked)}
                  />
                </label>
                <LiquidImage liquid={l} size="thumb" />
                <span className="trash-row__text">
                  <span className="trash-row__name">{l.name}</span>
                  <span className="trash-row__sub">
                    Gelöscht {age.ago}, {age.left}
                  </span>
                </span>
                <Menu
                  label={`Aktionen für ${l.name}`}
                  items={[
                    { label: 'Wiederherstellen', icon: 'restore', onSelect: () => restore(l) },
                    { separator: true, label: '' },
                    { label: 'Endgültig löschen', icon: 'trash', danger: true, onSelect: () => setPurge(l) },
                  ]}
                  trigger={(p) => (
                    <button
                      {...p}
                      type="button"
                      data-focus
                      className="btn btn--ghost btn--icon"
                      aria-label={`Aktionen für ${l.name}`}
                    >
                      <Icon name="more" />
                    </button>
                  )}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="table-wrap">
          <table className="table trash-table">
            <caption className="visually-hidden">Papierkorb</caption>
            <thead>
              <tr>
                <th className="table__check" scope="col">
                  <label className="check">
                    <input
                      type="checkbox"
                      aria-label="Alle auswählen"
                      checked={allOnPage}
                      ref={(el) => {
                        if (el) el.indeterminate = someOnPage && !allOnPage;
                      }}
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? [...new Set([...selected, ...items.map((l) => l.id)])]
                            : selected.filter((id) => !items.some((l) => l.id === id)),
                        )
                      }
                    />
                  </label>
                </th>
                <th scope="col">Liquid</th>
                <th scope="col">Gelöscht</th>
                <th scope="col" className="table__actions">
                  <span className="visually-hidden">Aktionen</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((l) => {
                const age = trashAge(l.deletedAt);
                return (
                  <tr key={l.id} data-trash={l.id} className={selected.includes(l.id) ? 'is-selected' : undefined}>
                    <td className="table__check">
                      <label className="check">
                        <input
                          type="checkbox"
                          aria-label={`${l.name} auswählen`}
                          checked={selected.includes(l.id)}
                          onChange={(e) => select(l.id, e.target.checked)}
                        />
                      </label>
                    </td>
                    <th scope="row">
                      <span className="trash-liquid">
                        <LiquidImage liquid={l} size="sm" />
                        <span className="trash-liquid__text">
                          <span className="trash-liquid__name" id={'trash-name-' + l.id}>
                            {l.name}
                          </span>
                          {subtitle(l) && <span className="trash-liquid__sub">{subtitle(l)}</span>}
                        </span>
                      </span>
                    </th>
                    <td>
                      <span className="trash-liquid__text">
                        <span>{age.ago}</span>
                        <span className="trash-liquid__sub">{age.left}</span>
                      </span>
                    </td>
                    <td className="table__actions">
                      <span className="trash-actions">
                        <Button
                          size="sm"
                          variant="ghost"
                          icon="restore"
                          data-focus
                          aria-describedby={'trash-name-' + l.id}
                          onClick={() => {
                            if (!a.busy) restore(l);
                          }}
                        >
                          Wiederherstellen
                        </Button>
                        <IconButton
                          size="sm"
                          icon="trash"
                          label={`${l.name} endgültig löschen`}
                          onClick={() => setPurge(l)}
                        />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {total > PAGE_SIZE && (
        <Pagination
          page={page}
          pages={pages}
          total={total}
          pageSize={PAGE_SIZE}
          onPage={(p) => {
            setPage(p);
            setSelected([]);
          }}
        />
      )}
      {purge && (
        <Confirm
          title={`„${purge.name}“ endgültig löschen?`}
          action="Endgültig löschen"
          danger
          busy={purging.busy}
          onCancel={() => {
            setPurge(undefined);
            purging.setError(undefined);
          }}
          onConfirm={() => {
            if (purging.busy) return;
            void purging.run(async () => {
              await api('/liquids/' + purge.id + '?permanent=true', 'DELETE', {
                version: purge.version,
                confirm: true,
              });
              setPurge(undefined);
              toast(`„${purge.name}“ endgültig gelöscht`);
              gone([purge.id]);
            });
          }}
        >
          <div className="stack-3">
            <p>Das Liquid und sein Foto werden entfernt. Das lässt sich nicht rückgängig machen.</p>
            <ErrorMessage error={purging.error} />
          </div>
        </Confirm>
      )}
    </div>
  );
}
