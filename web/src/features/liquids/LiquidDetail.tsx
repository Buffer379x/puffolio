import { useEffect, useRef, useState } from 'react';
import { api, APIError, download } from '../../app/api';
import { useApp, useCanEdit } from '../../app/state';
import type { Field, Liquid, Scalar, Tag } from '../../app/types';
import { FieldValue } from '../../components/FieldValue';
import { Button, IconButton, Select } from '../../ui/controls';
import { Badge, LiquidImage, Notice, RatingInput, ShelfMeter, Stars, TagList } from '../../ui/display';
import { Icon } from '../../ui/icons';
import { Dialog, Menu, useToast } from '../../ui/overlays';
import { formatDate, saveBlob } from '../fields/values';

const valueOf = (l: Liquid, id: string): Scalar => l.values[id]?.value ?? null;
const filled = (v: Scalar) =>
  v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length);
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Anfrage fehlgeschlagen.');
const isConflict = (e: unknown) => e instanceof APIError && e.status === 409;

/** "heute", "vor 3 Tagen", "vor 2 Monaten": the calendar day in the collection's time zone. */
function added(iso: string, timeZone?: string) {
  const at = new Date(iso);
  if (!iso || Number.isNaN(at.getTime())) return null;
  const day = (d: Date) => {
    try {
      const parts = new Intl.DateTimeFormat('en', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(d);
      const part = (type: string) => parts.find((p) => p.type === type)?.value;
      return `${part('year')}-${part('month')}-${part('day')}`;
    } catch {
      return d.toISOString().slice(0, 10);
    }
  };
  const on = day(at);
  const days = Math.round((Date.parse(on) - Date.parse(day(new Date()))) / 86400000);
  const rtf = new Intl.RelativeTimeFormat('de-DE', { numeric: 'auto' });
  const abs = Math.abs(days);
  const relative =
    abs < 31
      ? rtf.format(days, 'day')
      : abs < 365
        ? rtf.format(Math.round(days / 30.4), 'month')
        : rtf.format(Math.round(days / 365.25), 'year');
  return `Hinzugefügt ${relative}, am ${formatDate(on)}`;
}

type Problem = { id: string; title: string; error: unknown };

/**
 * Detail as a side panel over the list, which keeps its place. Arrow keys (or the buttons)
 * step through `siblings`. Rating, status and favorite change right here: each change sends
 * only that value with the version, like the form, and a conflict shows in the panel
 * instead of overwriting. Visitors read the same panel without anything that changes data.
 */
export function LiquidDetail({
  liquid: initial,
  tags,
  onClose,
  onEdit,
  onDuplicate,
  onChange,
  onTrashed,
  siblings,
  onNavigate,
  returnFocus,
}: {
  liquid: Liquid;
  tags: Tag[];
  onClose: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onChange: (liquid?: Liquid) => void;
  onTrashed?: (liquid: Liquid) => void;
  /** The visible list in its order, for "Vorheriges"/"Nächstes" and the arrow keys. */
  siblings?: Liquid[];
  /** Show another liquid of `siblings` in the same panel. */
  onNavigate?: (liquid: Liquid) => void;
  /** Selector that gets focus on close when the opener is gone (focus.ts openSel). */
  returnFocus?: string;
}) {
  const { fields, preferences } = useApp();
  const canEdit = useCanEdit();
  const toast = useToast();
  const [local, setLocal] = useState(initial);
  const [problem, setProblem] = useState<Problem>();
  const [zoom, setZoom] = useState(false);
  const [announce, setAnnounce] = useState('');
  // Callers step by passing another liquid to the mounted panel (no remount): a new id, or a
  // newer version of this one, starts over with that record, without old errors or the photo.
  const [source, setSource] = useState({ id: initial.id, version: initial.version });
  if (source.id !== initial.id || source.version !== initial.version) {
    setSource({ id: initial.id, version: initial.version });
    if (local.id !== initial.id || local.version < initial.version) setLocal(initial);
    setProblem(undefined);
    setZoom(false);
  }
  // The panel's own copy wins while it is at least as new as what the caller passes.
  const liquid = local.id === initial.id && local.version >= initial.version ? local : initial;
  const body = useRef<HTMLDivElement>(null);
  const mounted = useRef(true);
  const shown = useRef(liquid.id);
  shown.current = liquid.id;
  /** The newest record the server confirmed, per liquid: its version goes with every change. */
  const confirmed = useRef(new Map<string, Liquid>());
  const pending = useRef(new Map<string, number>());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const busy = useRef(false);
  const remember = (l: Liquid) => {
    const known = confirmed.current.get(l.id);
    if (!known || known.version < l.version) confirmed.current.set(l.id, l);
  };
  remember(initial);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const list = siblings ?? [];
  const index = list.findIndex((l) => l.id === liquid.id);
  const prev = index > 0 ? list[index - 1] : undefined;
  const next = index >= 0 && index < list.length - 1 ? list[index + 1] : undefined;
  const stepping = !!onNavigate && list.length > 1 && index >= 0;

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setAnnounce(index >= 0 ? `${liquid.name}, ${index + 1} von ${list.length}` : liquid.name);
    // Only a different liquid is news; its position is read with it.
  }, [liquid.id]);

  useEffect(() => {
    if (!stepping) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      // Only while this panel is the top dialog (not under the photo, a menu or a question).
      const own = body.current?.closest('dialog');
      if (!own || Array.from(document.querySelectorAll('dialog[open]')).at(-1) !== own) return;
      // Arrows belong to the control that has focus: fields, the rating, menus, sliders,
      // and anything outside this panel (another layer such as the quick search).
      const target = e.target as Element | null;
      if (target && target !== document.body && !own.contains(target)) return;
      if (
        target?.closest?.(
          'input, select, textarea, [contenteditable], [role="menu"], [role="radiogroup"], [role="radio"], [role="slider"]',
        )
      )
        return;
      const to = e.key === 'ArrowRight' ? next : prev;
      if (!to) return;
      e.preventDefault();
      onNavigate!(to);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [stepping, prev, next, onNavigate]);

  const report = (id: string, title: string, error: unknown) => {
    if (mounted.current && shown.current === id) setProblem({ id, title, error });
    else toast({ message: `${title}. ${errorText(error)}`, tone: 'error' });
  };

  /**
   * One quick change: shown at once, sent in order with the newest confirmed version, and
   * put back if the server refuses it.
   */
  const patch = (
    id: string,
    body: { favorite?: boolean; values?: Liquid['values'] },
    done?: (next: Liquid) => void,
  ) => {
    setProblem(undefined);
    setLocal((cur) => {
      const base =
        cur.id === id && cur.version >= liquid.version ? cur : liquid.id === id ? liquid : undefined;
      if (!base) return cur;
      return {
        ...base,
        ...(body.favorite === undefined ? {} : { favorite: body.favorite }),
        values: { ...base.values, ...body.values },
      };
    });
    pending.current.set(id, (pending.current.get(id) ?? 0) + 1);
    const settle = () => {
      const left = (pending.current.get(id) ?? 1) - 1;
      pending.current.set(id, left);
      return left;
    };
    const task = queue.current.then(async () => {
      const base = confirmed.current.get(id);
      if (!base) return;
      let saved: Liquid;
      try {
        saved = await api<Liquid>('/liquids/' + id, 'PATCH', { ...body, version: base.version });
      } catch (e) {
        settle();
        const back = confirmed.current.get(id)!;
        setLocal((cur) => (cur.id === id ? back : cur));
        report(id, 'Nicht gespeichert', e);
        return;
      }
      remember(saved);
      const left = settle();
      // Later changes are still on their way: keep showing them, with the new version.
      setLocal((cur) =>
        cur.id !== id ? cur : left > 0 ? { ...cur, version: saved.version } : saved,
      );
      onChange(saved);
      done?.(saved);
    });
    // The queue goes on whatever a caller's callback does.
    queue.current = task.catch((e) => report(id, 'Nicht gespeichert', e));
  };

  const setValue = (field: Field, value: Scalar, say: (v: Scalar) => string) => {
    const id = liquid.id;
    const before = valueOf(liquid, field.id);
    const send = (v: Scalar) => ({ [field.id]: v === null ? null : { type: field.type, value: v } });
    patch(id, { values: send(value) }, () =>
      toast({
        message: say(value),
        action: { label: 'Rückgängig', run: () => patch(id, { values: send(before) }) },
      }),
    );
  };

  const reload = async (id: string) => {
    try {
      const fresh = await api<Liquid>('/liquids/' + id);
      confirmed.current.set(id, fresh);
      setLocal(fresh);
      setProblem(undefined);
      onChange(fresh);
    } catch (e) {
      report(id, 'Nicht geladen', e);
    }
  };

  /** Trash and export run once at a time, after any quick change still on its way. */
  const once = (title: string, fn: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setProblem(undefined);
    const id = liquid.id;
    queue.current = queue.current
      .then(fn)
      .catch((e) => report(id, title, e))
      .finally(() => {
        busy.current = false;
      });
  };

  const trash = () =>
    once('Nicht in den Papierkorb gelegt', async () => {
      const id = liquid.id;
      const trashed = await api<Liquid>('/liquids/' + id, 'DELETE', {
        version: (confirmed.current.get(id) ?? liquid).version,
      });
      onChange();
      onClose();
      if (onTrashed) return onTrashed(trashed);
      toast({
        message: `„${trashed.name}“ im Papierkorb`,
        action: {
          label: 'Rückgängig',
          run: () =>
            void api('/liquids/' + id + '/restore', 'POST', { version: trashed.version }).then(
              () => onChange(),
              (e) => toast({ message: `Nicht wiederhergestellt. ${errorText(e)}`, tone: 'error' }),
            ),
        },
      });
    });

  const exportZip = () =>
    once('Export fehlgeschlagen', async () => {
      const blob = await download('/exports', { ids: [liquid.id] });
      const slug = liquid.name
        .toLocaleLowerCase('de')
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-|-$/g, '');
      saveBlob(blob, `puffolio-${slug || 'liquid'}.zip`);
      toast(`„${liquid.name}“ exportiert`);
    });

  const live = (f: Field | undefined) => (f && !f.archived && f.visibility.detail ? f : undefined);
  const roles = preferences.roles;
  const status = live(fields.find((f) => f.id === roles.status && f.type === 'select'));
  const rating = live(fields.find((f) => f.id === roles.rating && f.type === 'rating'));
  const maker = fields.find((f) => f.type === 'text' && !f.archived && f.visibility.detail);
  const tagFields = fields.filter((f) => f.type === 'tags' && !f.archived && f.visibility.detail);
  const notes = fields.filter((f) => f.type === 'longtext' && !f.archived && f.visibility.detail);
  const imageRole = fields.find((f) => f.id === roles.image && !f.archived);
  const handled = new Set(
    [status, rating, maker, imageRole, ...tagFields, ...notes].map((f) => f?.id),
  );
  const facts = fields.filter((f) => !f.archived && f.visibility.detail && !handled.has(f.id));
  const factsFilled = facts.filter((f) => filled(valueOf(liquid, f.id)));
  const empty = [maker, ...facts, ...tagFields, ...notes].filter(
    (f): f is Field => !!f && !filled(valueOf(liquid, f.id)),
  );

  const photo = imageRole ? valueOf(liquid, imageRole.id) : null;
  const hasPhoto = typeof photo === 'string' && !!photo;
  const makerText = maker ? valueOf(liquid, maker.id) : null;
  const ratingValue = rating ? valueOf(liquid, rating.id) : null;
  const stars = rating?.config.stars || 5;
  const statusValue = status ? valueOf(liquid, status.id) : null;
  const statusOption = status?.config.options?.find((o) => o.id === statusValue);
  const shelf = liquid.shelfLife;
  const meta = added(liquid.createdAt, preferences.timezone);

  return (
    <Dialog
      kind="drawer"
      returnFocus={returnFocus}
      initialFocus=".dialog__head > .btn:last-child"
      className="liquid-detail"
      title={<span className="label-type detail__title">{liquid.name}</span>}
      onClose={onClose}
      headerExtra={
        stepping ? (
          <span className="detail__stepper">
            <IconButton
              icon="chevronLeft"
              label="Vorheriges Liquid"
              aria-disabled={!prev || undefined}
              onClick={() => prev && onNavigate!(prev)}
            />
            <span className="muted num detail__pos">
              <span aria-hidden="true">
                {index + 1}/{list.length}
              </span>
              <span className="visually-hidden">
                {index + 1} von {list.length}
              </span>
            </span>
            <IconButton
              icon="chevronRight"
              label="Nächstes Liquid"
              aria-disabled={!next || undefined}
              onClick={() => next && onNavigate!(next)}
            />
          </span>
        ) : undefined
      }
      footerStart={
        canEdit ? (
          <Menu
            label="Weitere Aktionen"
            align="start"
            items={[
              { label: 'Duplizieren', icon: 'copy', onSelect: onDuplicate },
              { label: 'Als ZIP exportieren', icon: 'download', onSelect: exportZip },
              { separator: true, label: '' },
              { label: 'In Papierkorb', icon: 'trash', danger: true, onSelect: trash },
            ]}
            trigger={(p) => (
              <button
                {...p}
                type="button"
                className="btn btn--ghost"
                aria-label="Weitere Aktionen"
              >
                <Icon name="more" />
                <span className="hide-phone">Weitere Aktionen</span>
              </button>
            )}
          />
        ) : undefined
      }
      footer={
        canEdit ? (
          <Button variant="primary" icon="edit" onClick={onEdit}>
            Bearbeiten
          </Button>
        ) : undefined
      }
    >
      <div className="detail" ref={body}>
        <span className="visually-hidden" aria-live="polite">
          {announce}
        </span>
        {problem && problem.id === liquid.id ? (
          <Notice
            tone="danger"
            title={problem.title}
            actions={
              isConflict(problem.error) ? (
                <Button size="sm" icon="refresh" onClick={() => void reload(problem.id)}>
                  Aktuellen Stand laden
                </Button>
              ) : undefined
            }
          >
            {isConflict(problem.error)
              ? 'Das Liquid wurde inzwischen an anderer Stelle geändert. Nichts wurde überschrieben; erst den aktuellen Stand laden, dann erneut ändern.'
              : `${errorText(problem.error)} Erneut versuchen.`}
          </Notice>
        ) : null}

        {/* A drawn stand-in bottle carries no information, so on phones it stays small. */}
        <div
          className={
            'detail__hero ' +
            (!preferences.images
              ? 'detail__hero--plain'
              : hasPhoto
                ? ''
                : 'detail__hero--drawn')
          }
        >
          {preferences.images &&
            (hasPhoto ? (
              <button
                type="button"
                className="detail__image"
                aria-label={`Foto von ${liquid.name} vergrößern`}
                onClick={() => setZoom(true)}
              >
                <LiquidImage liquid={liquid} tags={tags} size="detail" />
              </button>
            ) : (
              <div className="detail__image detail__image--drawn">
                <LiquidImage liquid={liquid} tags={tags} />
              </div>
            ))}
          <div className={'detail__summary ' + (canEdit ? 'detail__summary--edit' : '')}>
            {maker && filled(makerText) && <p className="detail__maker">{String(makerText)}</p>}
            {rating &&
              (canEdit ? (
                <RatingInput
                  key={liquid.id}
                  label={rating.label}
                  max={stars}
                  value={typeof ratingValue === 'number' ? ratingValue : null}
                  onChange={(v) =>
                    setValue(rating, v, (x) =>
                      x ? `${rating.label}: ${x} von ${stars}` : `${rating.label} entfernt`,
                    )
                  }
                />
              ) : (
                <Stars
                  value={typeof ratingValue === 'number' ? ratingValue : null}
                  max={stars}
                  size="lg"
                />
              ))}
            {!canEdit && (liquid.favorite || statusOption) && (
              <div className="detail__badges">
                {liquid.favorite && (
                  <Badge tone="favorite" icon="heartFilled">
                    Favorit
                  </Badge>
                )}
                {statusOption && <Badge>{statusOption.label}</Badge>}
              </div>
            )}
            {canEdit && (
              <div className="detail__quick">
                {status && (
                  <label className="detail__quick-field">
                    <span className="field__label">{status.label}</span>
                    <Select
                      size="sm"
                      value={String(statusValue ?? '')}
                      onChange={(e) => {
                        const v = e.target.value || null;
                        setValue(status, v, (x) => {
                          const o = status.config.options?.find((o) => o.id === x);
                          return `${status.label}: ${o?.label ?? 'Keine Angabe'}`;
                        });
                      }}
                    >
                      <option value="">Keine Angabe</option>
                      {status.config.options
                        ?.filter((o) => !o.archived || o.id === statusValue)
                        .map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                            {o.archived ? ' (archiviert)' : ''}
                          </option>
                        ))}
                    </Select>
                  </label>
                )}
                <Button
                  size="sm"
                  className="fav-toggle"
                  variant={liquid.favorite ? 'secondary' : 'outline'}
                  icon={liquid.favorite ? 'heartFilled' : 'heart'}
                  aria-pressed={liquid.favorite}
                  onClick={() => {
                    const on = !liquid.favorite;
                    patch(liquid.id, { favorite: on }, () =>
                      toast(on ? 'Als Favorit markiert' : 'Favorit entfernt'),
                    );
                  }}
                >
                  {liquid.favorite ? 'Favorit' : 'Als Favorit'}
                </Button>
              </div>
            )}
          </div>
        </div>

        {shelf && (
          <section className="detail__section" aria-labelledby="detail-shelf">
            <h3 id="detail-shelf" className="detail__label">
              Haltbarkeit
            </h3>
            <ShelfMeter liquid={liquid} size="lg" showUntil />
          </section>
        )}

        {tagFields.map((f) => {
          const ids = valueOf(liquid, f.id);
          if (!Array.isArray(ids) || !ids.length) return null;
          return (
            <section key={f.id} className="detail__section" aria-labelledby={'detail-' + f.id}>
              <h3 id={'detail-' + f.id} className="detail__label">
                {f.label}
              </h3>
              <TagList ids={ids} tags={tags} />
            </section>
          );
        })}

        {factsFilled.length > 0 && (
          <dl className="facts detail__section">
            {factsFilled.map((f) => (
              <div
                key={f.id}
                className={'facts__item ' + (f.type === 'image' ? 'facts__item--wide' : '')}
              >
                <dt>{f.label}</dt>
                <dd>
                  <FieldValue field={f} value={valueOf(liquid, f.id)} tags={tags} />
                </dd>
              </div>
            ))}
          </dl>
        )}

        {notes.map((n) => {
          const text = valueOf(liquid, n.id);
          if (!filled(text)) return null;
          return (
            <section key={n.id} className="detail__section" aria-labelledby={'detail-' + n.id}>
              <h3 id={'detail-' + n.id} className="detail__label">
                {n.label}
              </h3>
              <p className="detail__notes">{String(text)}</p>
            </section>
          );
        })}

        {(meta || (canEdit && empty.length > 0)) && (
          <p className="detail__meta">
            {meta}
            {canEdit && empty.length > 0 && (
              <>
                {meta && <br />}
                Nicht ausgefüllt: {empty.map((f) => f.label).join(', ')}
              </>
            )}
          </p>
        )}
      </div>
      {zoom && hasPhoto && (
        <Dialog title={liquid.name} size="lg" className="lightbox" onClose={() => setZoom(false)}>
          <LiquidImage liquid={liquid} tags={tags} size="detail" />
        </Dialog>
      )}
    </Dialog>
  );
}
