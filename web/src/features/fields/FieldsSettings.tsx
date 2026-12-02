import { useEffect, useState, type DragEvent } from 'react';
import { api, download } from '../../app/api';
import { useApp, useAction } from '../../app/state';
import type { Field } from '../../app/types';
import { ErrorMessage } from '../../components/ui';
import { Button } from '../../ui/controls';
import { Badge } from '../../ui/display';
import { focusLater, neighbour } from '../../ui/focus';
import { Icon } from '../../ui/icons';
import { Confirm, Menu, useToast } from '../../ui/overlays';
import { CardPreview } from './CardPreview';
import { FieldDialog, fieldIcons, fieldTypes, places } from './FieldDialog';
import { saveBlob } from './values';

export { fieldTypes } from './FieldDialog';

const rowSel = (id: string) => `[data-field="${CSS.escape(id)}"] .field-cell__name`;

/** The ids in their new order after `moved` is dropped before or after `target`. */
export function reorder(ids: string[], moved: string, target: string, after: boolean): string[] {
  if (moved === target) return ids;
  const rest = ids.filter((id) => id !== moved);
  const at = rest.indexOf(target) + (after ? 1 : 0);
  return [...rest.slice(0, at), moved, ...rest.slice(at)];
}

/**
 * The field matrix: where each field is available, its order, and the dialog with all its
 * options. The card preview beside it follows every tick, because each one saves at once.
 */
export function FieldsSettings() {
  const { fields, schemaVersion, refresh } = useApp();
  const toast = useToast();
  const [edit, setEdit] = useState<{ field?: Field }>();
  const [deletion, setDeletion] = useState<{ field: Field; values: number }>();
  const [saved, setSaved] = useState(0);
  const [drag, setDrag] = useState<{ id: string; over?: string; after?: boolean }>();
  const a = useAction();
  const removal = useAction();
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(0), 1800);
    return () => clearTimeout(t);
  }, [saved]);
  const flash = () => setSaved((n) => n + 1);
  const order = (ids: string[]) =>
    void a.run(async () => {
      await api('/fields/order', 'PUT', { ids, version: schemaVersion });
      await refresh();
      flash();
    });
  const move = (i: number, dir: number) => {
    const ids = fields.map((f) => f.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    order(ids);
  };
  const archive = (f: Field) =>
    void a.run(async () => {
      await api('/fields/' + f.id + '/archive', 'POST', {
        version: f.version,
        archived: !f.archived,
      });
      await refresh();
      toast(f.archived ? `„${f.label}“ ist wieder aktiv` : `„${f.label}“ archiviert, Werte bleiben erhalten`);
    });
  // The tick shows at once; it goes back if saving fails.
  const [ticking, setTicking] = useState<{ id: string; key: string; on: boolean }>();
  const toggle = (f: Field, key: (typeof places)[number][0], on: boolean) => {
    // Not disabled while saving: a disabled checkbox would drop the keyboard focus.
    if (a.busy) return;
    setTicking({ id: f.id, key, on });
    void a
      .run(async () => {
        await api('/fields/' + f.id, 'PATCH', {
          version: f.version,
          visibility: { ...f.visibility, [key]: on },
        });
        await refresh();
        flash();
      })
      .finally(() => setTicking(undefined));
  };
  const checked = (f: Field, key: (typeof places)[number][0]) =>
    ticking?.id === f.id && ticking.key === key ? ticking.on : f.visibility[key];
  const dragOver = (e: DragEvent<HTMLTableRowElement>, id: string) => {
    if (!drag) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const box = e.currentTarget.getBoundingClientRect();
    const after = e.clientY > box.top + box.height / 2;
    if (drag.over !== id || drag.after !== after) setDrag({ ...drag, over: id, after });
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    if (!drag?.over) return setDrag(undefined);
    const ids = fields.map((f) => f.id);
    const next = reorder(ids, drag.id, drag.over, !!drag.after);
    setDrag(undefined);
    if (next.join() !== ids.join()) order(next);
  };
  return (
    <div className="fields-page">
      <div className="fields-layout">
        <div className="stack-4 fields-layout__main">
          <div className="section-bar">
            <span className="section-bar__status" role="status">
              {saved > 0 && (
                <>
                  <Icon name="check" size="sm" /> Gespeichert
                </>
              )}
            </span>
            <Button variant="primary" icon="plus" onClick={() => setEdit({})}>
              Feld hinzufügen
            </Button>
          </div>
          <ErrorMessage error={a.error} />
          <div className="table-wrap fields-table-wrap" aria-label="Felder" role="region">
            <table className="table fields-table">
              <caption className="visually-hidden">Felder und wo sie erscheinen</caption>
              <thead>
                <tr>
                  <th scope="col" className="fields-table__grip">
                    <span className="visually-hidden">Reihenfolge</span>
                  </th>
                  <th scope="col">Feld</th>
                  {places.map(([key, label]) => (
                    <th key={key} scope="col" className="fields-table__place">
                      {label}
                    </th>
                  ))}
                  <th scope="col" className="table__actions">
                    <span className="visually-hidden">Aktionen</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {fields.map((f, i) => (
                  <tr
                    key={f.id}
                    data-field={f.id}
                    className={[
                      f.archived && 'is-archived',
                      drag?.id === f.id && 'is-dragging',
                      drag?.over === f.id && drag.id !== f.id && (drag.after ? 'drop-after' : 'drop-before'),
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    draggable={drag?.id === f.id}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', f.label);
                    }}
                    onDragOver={(e) => dragOver(e, f.id)}
                    onDrop={drop}
                    onDragEnd={() => setDrag(undefined)}
                  >
                    <td className="fields-table__grip">
                      <span
                        className="drag-handle"
                        aria-hidden="true"
                        data-tip="Ziehen zum Ordnen"
                        onPointerDown={(e) => {
                          if (e.pointerType !== 'mouse') return;
                          setDrag({ id: f.id });
                          // A press without a drag leaves the row as it was.
                          addEventListener('pointerup', () => setDrag((d) => (d && !d.over ? undefined : d)), {
                            once: true,
                          });
                        }}
                      >
                        <Icon name="grip" size="sm" />
                      </span>
                    </td>
                    <th scope="row" className="fields-table__name">
                      <span className="field-cell">
                        <span className="field-cell__icon" aria-hidden="true">
                          <Icon name={fieldIcons[f.type]} size="sm" />
                        </span>
                        <span className="field-cell__text">
                          <button
                            type="button"
                            className="field-cell__name"
                            aria-label={`${f.label} bearbeiten`}
                            onClick={() => setEdit({ field: f })}
                          >
                            {f.label}
                          </button>
                          <span className="field-cell__type">
                            {fieldTypes[f.type]}
                            {f.type === 'number' && f.config.unit ? `, ${f.config.unit}` : ''}
                          </span>
                        </span>
                        {(f.required || f.archived) && (
                          <span className="field-cell__badges">
                            {f.required && <Badge>Pflicht</Badge>}
                            {f.archived && <Badge tone="warning">Archiviert</Badge>}
                          </span>
                        )}
                      </span>
                    </th>
                    {places.map(([key, label]) => (
                      <td key={key} className="fields-table__place" data-label={label}>
                        <label className="check">
                          <input
                            type="checkbox"
                            aria-label={`${f.label}: ${label}`}
                            checked={checked(f, key)}
                            disabled={f.archived || (key === 'form' && f.required)}
                            onChange={(e) => toggle(f, key, e.target.checked)}
                          />
                        </label>
                      </td>
                    ))}
                    <td className="table__actions">
                      <Menu
                        label={`Aktionen für ${f.label}`}
                        items={[
                          { label: 'Bearbeiten', icon: 'edit', onSelect: () => setEdit({ field: f }) },
                          { label: 'Nach oben', icon: 'chevronUp', disabled: i === 0, onSelect: () => move(i, -1) },
                          {
                            label: 'Nach unten',
                            icon: 'chevronDown',
                            disabled: i === fields.length - 1,
                            onSelect: () => move(i, 1),
                          },
                          { separator: true, label: '' },
                          {
                            label: f.archived ? 'Wieder aktivieren' : 'Archivieren',
                            icon: 'archive',
                            onSelect: () => archive(f),
                          },
                        ]}
                        trigger={(p) => (
                          <button
                            {...p}
                            type="button"
                            className="btn btn--ghost btn--icon btn--sm"
                            aria-label={`Aktionen für ${f.label}`}
                            data-tip="Aktionen"
                          >
                            <Icon name="more" size="sm" />
                          </button>
                        )}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!fields.length && (
            <p className="muted">Noch keine Felder. Mit „Feld hinzufügen“ das erste anlegen.</p>
          )}
          <p className="field__hint">
            Häkchen legen fest, wo ein Feld <em>verfügbar</em> ist. Welche verfügbaren Felder
            Kacheln und Liste gerade zeigen, steht in der Sammlung unter „Anzeige“. Archivierte
            Felder behalten ihre Werte und lassen sich wieder aktivieren.
          </p>
        </div>
        <CardPreview />
      </div>
      {edit && (
        <FieldDialog
          field={edit.field}
          onClose={() => setEdit(undefined)}
          onSaved={(label) =>
            void a.run(async () => {
              await refresh();
              setEdit(undefined);
              toast(edit.field ? 'Feld gespeichert' : `Feld „${label}“ angelegt`);
            })
          }
          onArchived={(f) =>
            void a.run(async () => {
              await refresh();
              setEdit(undefined);
              toast(f.archived ? `„${f.label}“ ist wieder aktiv` : `„${f.label}“ archiviert, Werte bleiben erhalten`);
            })
          }
          onDelete={(field, values) => {
            setEdit(undefined);
            removal.setError(undefined);
            setDeletion({ field, values });
          }}
        />
      )}
      {deletion && (
        <Confirm
          title={`Feld „${deletion.field.label}“ endgültig löschen?`}
          action="Endgültig löschen"
          danger
          busy={removal.busy}
          onCancel={() => setDeletion(undefined)}
          onConfirm={() => {
            if (removal.busy) return;
            const { field } = deletion;
            const next = neighbour(fields, [field.id]);
            void removal.run(async () => {
              await api('/fields/' + field.id, 'DELETE', { version: field.version, confirm: true });
              await refresh();
              setDeletion(undefined);
              toast(`Feld „${field.label}“ gelöscht`);
              focusLater([next && rowSel(next), '.fields-page .section-bar .btn--primary']);
            });
          }}
        >
          <div className="stack-3">
            <p>
              {deletion.values
                ? deletion.values === 1
                  ? '1 Liquid verliert seinen Wert in diesem Feld. '
                  : `${deletion.values} Liquids verlieren ihren Wert in diesem Feld. `
                : 'Kein Liquid hat einen Wert in diesem Feld. '}
              Das lässt sich nicht rückgängig machen. Wer die Werte behalten will, archiviert das
              Feld stattdessen.
            </p>
            <div>
              <Button
                icon="download"
                onClick={() =>
                  void removal.run(async () =>
                    saveBlob(await download('/exports', {}), 'puffolio-sammlung.zip'),
                  )
                }
              >
                Vorher Sammlung exportieren
              </Button>
            </div>
            <ErrorMessage error={removal.error} />
          </div>
        </Confirm>
      )}
    </div>
  );
}
