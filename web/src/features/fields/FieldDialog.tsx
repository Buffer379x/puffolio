import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { api } from '../../app/api';
import { useAction, useDirty } from '../../app/state';
import { createUUID } from '../../app/uuid';
import type { Field, FieldType, Scalar } from '../../app/types';
import { FieldInput } from '../../components/FieldInput';
import { ErrorMessage } from '../../components/ui';
import { Button, Checkbox, Field as FormField, IconButton, Input, Select } from '../../ui/controls';
import { Confirm, Dialog } from '../../ui/overlays';
import { canonicalNumber } from './values';

export const fieldTypes: Record<FieldType, string> = {
  text: 'Text',
  longtext: 'Langer Text',
  rating: 'Sternebewertung',
  image: 'Bild',
  tags: 'Tags',
  color: 'Farbe',
  date: 'Datum',
  number: 'Zahl',
  select: 'Auswahl',
  boolean: 'Ja/Nein',
};
export const fieldIcons: Record<FieldType, string> = {
  text: 'text',
  longtext: 'longText',
  rating: 'starOutline',
  image: 'image',
  tags: 'tag',
  color: 'palette',
  date: 'calendar',
  number: 'number',
  select: 'select',
  boolean: 'toggle',
};
export const places = [
  ['form', 'Formular'],
  ['detail', 'Detail'],
  ['list', 'Liste'],
  ['grid', 'Kachel'],
] as const;
const searchableTypes: FieldType[] = ['text', 'longtext', 'tags'];

/**
 * A checkbox whose hint describes it instead of being part of its name, so "Pflichtfeld"
 * stays the accessible name. (ui/controls Checkbox puts the hint inside the label.)
 */
function CheckField({
  label,
  hint,
  ...p
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className="check-field">
      <label className="check">
        <input type="checkbox" aria-describedby={hint ? id : undefined} {...p} />
        <span className="check__text">{label}</span>
      </label>
      {hint && (
        <span className="check__hint check-field__hint" id={id}>
          {hint}
        </span>
      )}
    </div>
  );
}

const blank = (): Field => ({
  id: '',
  label: '',
  type: 'text',
  position: 0,
  version: 0,
  required: false,
  archived: false,
  visibility: { form: true, detail: true, list: true, grid: true },
  config: { scale: 0, stars: 5, filterable: true, searchable: true },
});

/**
 * Creates or edits one field with every option of its type. Archive and delete live here
 * too, and wait until the draft is saved or discarded.
 */
export function FieldDialog({
  field,
  onClose,
  onSaved,
  onArchived,
  onDelete,
}: {
  field?: Field;
  onClose: () => void;
  onSaved: (label: string) => void;
  onArchived: (field: Field) => void;
  onDelete: (field: Field, values: number) => void;
}) {
  const [draft, setDraft] = useState<Field>(() => structuredClone(field || blank()));
  const [policy, setPolicy] = useState('new');
  const [backfill, setBackfill] = useState<Scalar>(null);
  const [defaultEnabled, setDefaultEnabled] = useState(
    field?.config.defaultValue !== undefined && field.config.defaultValue !== null,
  );
  const [nameError, setNameError] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  const a = useAction();
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(field || blank()) ||
    defaultEnabled !==
      (field?.config.defaultValue !== undefined && field.config.defaultValue !== null) ||
    policy !== 'new' ||
    backfill !== null;
  useDirty(dirty);
  const close = () => (dirty ? setConfirm(true) : onClose());
  const config = (patch: Partial<Field['config']>) =>
    setDraft({ ...draft, config: { ...draft.config, ...patch } });
  const scalar = !['image', 'tags'].includes(draft.type);
  const convert = (v: Scalar) =>
    draft.type === 'number' && typeof v === 'string'
      ? canonicalNumber(v, draft.config.scale || 0)
      : v;
  const options = draft.config.options || [];
  const save = () => {
    if (a.busy) return;
    if (!draft.label.trim()) return setNameError('Namen eingeben.');
    void a.run(async () => {
      const d = structuredClone(draft);
      if (!defaultEnabled) delete d.config.defaultValue;
      else d.config.defaultValue = convert(d.config.defaultValue ?? null);
      if (d.type === 'number') {
        if (d.config.min) d.config.min = canonicalNumber(d.config.min, d.config.scale || 0);
        if (d.config.max) d.config.max = canonicalNumber(d.config.max, d.config.scale || 0);
      }
      await api(field ? '/fields/' + field.id : '/fields', field ? 'PATCH' : 'POST', {
        ...d,
        ...(!field && d.required && policy === 'backfill'
          ? { backfillValue: convert(backfill) }
          : {}),
      });
      onSaved(d.label.trim());
    });
  };
  return (
    <>
      <Dialog
        title={field ? `Feld „${field.label}“` : 'Feld hinzufügen'}
        onClose={close}
        className="field-dialog"
        initialFocus="input"
        footerStart={
          field && (
            <>
              <Button
                icon="archive"
                disabled={a.busy || dirty}
                onClick={() =>
                  void a.run(async () => {
                    await api('/fields/' + field.id + '/archive', 'POST', {
                      version: field.version,
                      archived: !field.archived,
                    });
                    onArchived(field);
                  })
                }
              >
                {field.archived ? 'Wieder aktivieren' : 'Archivieren'}
              </Button>
              <Button
                variant="danger-ghost"
                icon="trash"
                disabled={a.busy || dirty}
                onClick={() =>
                  void a.run(async () => {
                    const usage = await api<{ values: number }>('/fields/' + field.id + '/usage');
                    onDelete(field, usage.values);
                  })
                }
              >
                Löschen
              </Button>
            </>
          )
        }
        footer={
          <>
            <Button onClick={close}>Abbrechen</Button>
            <Button variant="primary" loading={a.busy} onClick={save}>
              {field ? 'Speichern' : 'Feld anlegen'}
            </Button>
          </>
        }
      >
        <div className="stack-5">
          <div className="form-grid">
            <FormField label="Name" required error={nameError}>
              {(b) => (
                <Input
                  {...b}
                  value={draft.label}
                  maxLength={100}
                  onChange={(e) => {
                    setDraft({ ...draft, label: e.target.value });
                    setNameError(undefined);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      save();
                    }
                  }}
                />
              )}
            </FormField>
            <FormField
              label="Typ"
              hint={field ? 'Der Typ lässt sich nach dem Anlegen nicht ändern.' : undefined}
            >
              {(b) => (
                <Select
                  {...b}
                  value={draft.type}
                  disabled={!!field}
                  onChange={(e) => {
                    const type = e.target.value as FieldType;
                    setDraft({
                      ...draft,
                      type,
                      config: {
                        scale: 0,
                        stars: 5,
                        filterable: true,
                        searchable: searchableTypes.includes(type),
                      },
                    });
                    setDefaultEnabled(false);
                    setBackfill(null);
                    setPolicy('new');
                  }}
                >
                  {Object.entries(fieldTypes).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            {draft.type === 'number' && (
              <>
                <FormField label="Einheit" optional>
                  {(b) => (
                    <Input
                      {...b}
                      value={draft.config.unit || ''}
                      maxLength={30}
                      placeholder="z. B. mg/ml"
                      onChange={(e) => config({ unit: e.target.value })}
                    />
                  )}
                </FormField>
                <FormField label="Nachkommastellen">
                  {(b) => (
                    <Select
                      {...b}
                      value={draft.config.scale || 0}
                      onChange={(e) => config({ scale: Number(e.target.value) })}
                    >
                      {[0, 1, 2, 3].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </Select>
                  )}
                </FormField>
              </>
            )}
            {(draft.type === 'number' || draft.type === 'date') &&
              (['min', 'max'] as const).map((key) => (
                <FormField key={key} label={key === 'min' ? 'Minimum' : 'Maximum'} optional>
                  {(b) => (
                    <Input
                      {...b}
                      className={draft.type === 'number' ? 'num' : ''}
                      type={draft.type === 'date' ? 'date' : 'text'}
                      inputMode={draft.type === 'number' ? 'decimal' : undefined}
                      value={draft.config[key] || ''}
                      onChange={(e) => config({ [key]: e.target.value })}
                    />
                  )}
                </FormField>
              ))}
            {draft.type === 'rating' && (
              <FormField label="Sterne">
                {(b) => (
                  <Select
                    {...b}
                    value={draft.config.stars || 5}
                    onChange={(e) => config({ stars: Number(e.target.value) })}
                  >
                    {[3, 5, 10].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </Select>
                )}
              </FormField>
            )}
          </div>
          {draft.type === 'select' && (
            <FormField
              label="Optionen"
              group
              hint="Archivierte Optionen bleiben an vorhandenen Liquids, sind aber nicht mehr wählbar."
            >
              {() => (
                <div className="stack-2">
                  {options.map((o, i) => (
                    <div key={o.id} className="field-option">
                      <Input
                        aria-label={`Option ${i + 1}`}
                        value={o.label}
                        maxLength={100}
                        onChange={(e) =>
                          config({
                            options: options.map((x) =>
                              x.id === o.id ? { ...x, label: e.target.value } : x,
                            ),
                          })
                        }
                      />
                      <Checkbox
                        label="Archiviert"
                        checked={!!o.archived}
                        onChange={(e) =>
                          config({
                            options: options.map((x) =>
                              x.id === o.id ? { ...x, archived: e.target.checked } : x,
                            ),
                          })
                        }
                      />
                      <IconButton
                        icon="close"
                        label={`Option ${i + 1} entfernen`}
                        onClick={() => config({ options: options.filter((x) => x.id !== o.id) })}
                      />
                    </div>
                  ))}
                  <div>
                    <Button
                      size="sm"
                      icon="plus"
                      onClick={() =>
                        config({ options: [...options, { id: createUUID(), label: '' }] })
                      }
                    >
                      Option hinzufügen
                    </Button>
                  </div>
                </div>
              )}
            </FormField>
          )}
          <FormField
            label="Verfügbar in"
            group
            hint="Kachel und Liste zeigen ein verfügbares Feld, wenn es in der Sammlung unter „Anzeige“ gewählt ist."
          >
            {() => (
              <div className="check-grid">
                {places.map(([key, label]) => (
                  <Checkbox
                    key={key}
                    label={label}
                    checked={draft.visibility[key]}
                    disabled={key === 'form' && draft.required}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        visibility: { ...draft.visibility, [key]: e.target.checked },
                      })
                    }
                  />
                ))}
              </div>
            )}
          </FormField>
          <div className="stack-3">
            <CheckField
              label="Pflichtfeld"
              hint={
                field
                  ? 'Ein Liquid lässt sich nur mit diesem Feld speichern. Die Pflicht gilt ab jetzt; vorhandene Liquids bleiben bearbeitbar.'
                  : 'Ein Liquid lässt sich nur mit diesem Feld speichern. Für vorhandene Liquids gilt die Wahl darunter.'
              }
              checked={draft.required}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  required: e.target.checked,
                  visibility: {
                    ...draft.visibility,
                    form: e.target.checked || draft.visibility.form,
                  },
                })
              }
            />
            {draft.required && !field && (
              <div className="field-dialog__indent stack-3">
                <FormField
                  label="Pflichtfeld für vorhandene Liquids"
                  hint={
                    policy === 'backfill'
                      ? 'Schreibt den gewählten Wert in alle bisherigen Liquids.'
                      : 'Bisherige Liquids bleiben ohne Wert bearbeitbar.'
                  }
                >
                  {(b) => (
                    <Select {...b} value={policy} onChange={(e) => setPolicy(e.target.value)}>
                      <option value="new">Nur neue Liquids</option>
                      {scalar && <option value="backfill">Vorhandene auffüllen</option>}
                    </Select>
                  )}
                </FormField>
                {policy === 'backfill' && scalar && (
                  <FieldInput
                    field={{ ...draft, label: 'Auffüllwert', required: true }}
                    value={backfill}
                    onChange={setBackfill}
                  />
                )}
              </div>
            )}
            {searchableTypes.includes(draft.type) && (
              <CheckField
                label="Durchsuchbar"
                hint="Die Suche der Sammlung findet Werte dieses Feldes."
                checked={!!draft.config.searchable}
                onChange={(e) => config({ searchable: e.target.checked })}
              />
            )}
            <CheckField
              label="Filterbar"
              hint="Erscheint im Filter der Sammlung."
              checked={!!draft.config.filterable}
              onChange={(e) => config({ filterable: e.target.checked })}
            />
            {draft.type === 'date' && (
              <CheckField
                label="Heute beim Anlegen"
                hint="Neue Liquids erhalten das heutige Datum."
                checked={!!draft.config.defaultToday}
                onChange={(e) => {
                  config({ defaultToday: e.target.checked, defaultValue: null });
                  setDefaultEnabled(false);
                }}
              />
            )}
            {(scalar || !!field) && !draft.config.defaultToday && (
              <>
                <CheckField
                  label="Standardwert für neue Liquids"
                  checked={defaultEnabled}
                  onChange={(e) => setDefaultEnabled(e.target.checked)}
                />
                {defaultEnabled && (
                  <div className="field-dialog__indent">
                    <FieldInput
                      field={{ ...draft, label: 'Standardwert', required: false }}
                      value={draft.config.defaultValue ?? null}
                      onChange={(v) => config({ defaultValue: v })}
                    />
                  </div>
                )}
              </>
            )}
          </div>
          {field && dirty && (
            <p className="field__hint">Erst speichern oder verwerfen, dann archivieren oder löschen.</p>
          )}
          <ErrorMessage error={a.error} />
        </div>
      </Dialog>
      {confirm && (
        <Confirm
          title="Änderungen verwerfen?"
          action="Verwerfen"
          danger
          onCancel={() => setConfirm(false)}
          onConfirm={onClose}
        >
          <p>Ungespeicherte Änderungen am Feld gehen verloren.</p>
        </Confirm>
      )}
    </>
  );
}
