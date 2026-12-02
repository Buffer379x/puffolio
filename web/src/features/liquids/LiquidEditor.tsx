import { useEffect, useRef, useState } from 'react';
import { api, APIError } from '../../app/api';
import { useAction, useApp, useLoad } from '../../app/state';
import type { Field, Liquid, Scalar, Values } from '../../app/types';
import { FieldInput, ImageInput } from '../../components/FieldInput';
import { FieldValue } from '../../components/FieldValue';
import { useDraftGuard } from '../../components/useDraftGuard';
import { Button, Checkbox, Field as FieldFrame, Input } from '../../ui/controls';
import { LiquidImage, Notice } from '../../ui/display';
import { Dialog } from '../../ui/overlays';
import { canonicalNumber, changedValues } from '../fields/values';
import { useTags } from './data';

type LiquidEditorProps = {
  liquid?: Liquid;
  duplicate?: boolean;
  onClose: () => void;
  onSaved: (liquid: Liquid) => void;
};
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Anfrage fehlgeschlagen.');
/** Tags and notes take the whole row; everything else pairs up in two columns. */
const WIDE: Field['type'][] = ['tags', 'longtext', 'image'];

/** A new opening gets a fresh owned record; an already mounted form never rebases itself. */
export function LiquidEditor(props: LiquidEditorProps) {
  const existing = !!props.liquid && !props.duplicate;
  const load = useLoad(
    (signal) =>
      existing
        ? api<Liquid>('/liquids/' + props.liquid!.id, 'GET', undefined, signal)
        : Promise.resolve(props.liquid),
    [existing, props.liquid?.id],
  );
  if (existing && (load.loading || !load.data))
    return (
      <Dialog
        title="Liquid bearbeiten"
        size="lg"
        className="liquid-editor"
        onClose={props.onClose}
        footer={<Button onClick={props.onClose}>Schließen</Button>}
      >
        {load.loading ? (
          <p role="status" className="muted">
            Aktuellen Stand laden…
          </p>
        ) : (
          <Notice
            tone="danger"
            title={errorText(load.error)}
            actions={
              <Button size="sm" icon="refresh" onClick={load.reload}>
                Erneut versuchen
              </Button>
            }
          >
            Das Formular öffnet mit dem aktuellen Stand, damit nichts überschrieben wird.
          </Notice>
        )}
      </Dialog>
    );
  return <LiquidEditorForm {...props} liquid={existing ? load.data : props.liquid} />;
}

function LiquidEditorForm({ liquid, duplicate = false, onClose, onSaved }: LiquidEditorProps) {
  const { fields, preferences } = useApp();
  const tags = useTags();
  const isNew = !liquid || duplicate;
  const [initial] = useState(() => {
    const values: Values =
      (duplicate && liquid
        ? Object.fromEntries(
            Object.entries(liquid.values).filter(([id]) =>
              fields.some((f) => f.id === id && !f.archived),
            ),
          )
        : liquid?.values) ||
      Object.fromEntries(
        fields
          .filter((f) => !f.archived && f.visibility.form && f.config.defaultValue !== undefined)
          .map((f) => [f.id, { type: f.type, value: f.config.defaultValue! }]),
      );
    const copy = liquid ? liquid.name + ' (Kopie)' : '';
    return {
      name: liquid ? (duplicate && copy.length <= 200 ? copy : liquid.name) : '',
      favorite: liquid?.favorite || false,
      values,
    };
  });
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState(false);
  const [current, setCurrent] = useState<Liquid>();
  const a = useAction();
  const compare = useAction();
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const guard = useDraftGuard(dirty, onClose);
  const keys = useRef<HTMLDivElement>(null);

  const focusInvalid = () =>
    requestAnimationFrame(() => {
      const el = keys.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      const target = el?.matches('input, select, textarea, button')
        ? el
        : el?.querySelector<HTMLElement>('input, select, textarea, button');
      target?.focus();
    });

  const setValue = (field: Field, v: Scalar) => {
    setDraft((d) => ({
      ...d,
      values: { ...d.values, [field.id]: v === null ? null : { type: field.type, value: v } },
    }));
    setErrors((e) => (e[field.id] ? { ...e, [field.id]: '' } : e));
  };

  const save = () => {
    if (a.busy) return;
    const changed = isNew ? { ...draft.values } : changedValues(liquid!.values, draft.values);
    const next: Record<string, string> = {};
    if (!draft.name.trim()) next.name = 'Namen eingeben. Er erscheint auf der Kachel.';
    for (const f of fields) {
      const v = changed[f.id];
      if (v && f.type === 'number' && typeof v.value === 'string') {
        try {
          changed[f.id] = { ...v, value: canonicalNumber(v.value, f.config.scale || 0) };
        } catch (e) {
          next[f.id] = (e as Error).message;
        }
      }
    }
    setErrors(next);
    if (Object.keys(next).length) {
      a.setError(undefined);
      focusInvalid();
      return;
    }
    void a.run(async () => {
      let result: Liquid;
      try {
        result = await api<Liquid>(
          isNew ? '/liquids' : '/liquids/' + liquid!.id,
          isNew ? 'POST' : 'PATCH',
          {
            name: draft.name.trim(),
            favorite: draft.favorite,
            version: isNew ? undefined : liquid!.version,
            values: changed,
          },
        );
      } catch (e) {
        setConflict(e instanceof APIError && e.status === 409);
        if (e instanceof APIError && Object.keys(e.fields).length) {
          setErrors(e.fields);
          focusInvalid();
        }
        throw e;
      }
      onSaved(result);
    });
  };

  // Enter in a one-line field, or Ctrl/⌘ Enter anywhere in this dialog, saves.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const dialog = keys.current?.closest('dialog');
    if (!dialog) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.isComposing || e.defaultPrevented) return;
      const t = e.target as HTMLElement;
      // Nested dialogs (crop, new tag, discard) handle their own keys.
      if (t.closest('dialog') !== dialog) return;
      const oneLine =
        t instanceof HTMLInputElement &&
        !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color', 'range'].includes(
          t.type,
        );
      if (e.ctrlKey || e.metaKey || oneLine) {
        e.preventDefault();
        saveRef.current();
      }
    };
    dialog.addEventListener('keydown', key);
    return () => dialog.removeEventListener('keydown', key);
  }, []);

  const roles = preferences.roles;
  const imageField = fields.find(
    (f) => f.id === roles.image && f.type === 'image' && !f.archived && f.visibility.form,
  );
  const formFields = fields.filter(
    (f) => !f.archived && f.visibility.form && f.id !== imageField?.id,
  );
  const shelfOn = preferences.shelfLifeMonths > 0 || !!roles.shelfOverride;
  const months = preferences.shelfLifeMonths;
  const hintFor = (f: Field) =>
    f.id === roles.purchase && shelfOn
      ? 'Ab diesem Tag läuft die Haltbarkeit.'
      : f.id === roles.color
        ? 'Färbt die Flasche, wenn es kein Foto gibt.'
        : undefined;
  const fallbackFor = (f: Field) =>
    f.id === roles.shelfOverride && months > 0
      ? `Leer lassen für den Standard (${months === 1 ? '1 Monat' : months + ' Monate'}).`
      : undefined;
  const preview: Liquid = {
    id: liquid?.id ?? 'draft',
    name: draft.name.trim() || 'Neues Liquid',
    favorite: draft.favorite,
    version: liquid?.version ?? 0,
    createdAt: liquid?.createdAt ?? '',
    updatedAt: liquid?.updatedAt ?? '',
    values: draft.values,
  };
  const favorite = (
    <Checkbox
      label="Favorit"
      checked={draft.favorite}
      onChange={(e) => setDraft((d) => ({ ...d, favorite: e.target.checked }))}
    />
  );
  const changedElsewhere =
    current && liquid
      ? fields.filter(
          (f) =>
            !f.archived &&
            JSON.stringify(current.values[f.id] ?? null) !==
              JSON.stringify(liquid.values[f.id] ?? null),
        )
      : [];

  return (
    <>
      <Dialog
        title={isNew ? (duplicate ? 'Liquid duplizieren' : 'Liquid hinzufügen') : 'Liquid bearbeiten'}
        size="lg"
        className="liquid-editor"
        onClose={guard.close}
        initialFocus={isNew ? '.editor__name' : undefined}
        footerStart={
          <span className="field__hint">
            <span className="field__required" aria-hidden="true">
              *
            </span>{' '}
            Pflichtfeld
          </span>
        }
        footer={
          <>
            <Button onClick={guard.close}>Abbrechen</Button>
            <Button variant="primary" loading={a.busy} onClick={save}>
              {isNew ? 'Liquid anlegen' : 'Änderungen speichern'}
            </Button>
          </>
        }
      >
        <div className="editor__keys" ref={keys}>
          {a.error ? (
            <Notice
              tone="danger"
              title="Nicht gespeichert"
              className="editor__notice"
              actions={
                conflict && !isNew ? (
                  <Button
                    size="sm"
                    loading={compare.busy}
                    onClick={() =>
                      void compare.run(async () =>
                        setCurrent(await api<Liquid>('/liquids/' + liquid!.id)),
                      )
                    }
                  >
                    Aktuellen Stand vergleichen
                  </Button>
                ) : undefined
              }
            >
              {conflict
                ? 'Das Liquid wurde inzwischen an anderer Stelle geändert. Deine Eingaben bleiben erhalten.'
                : `${errorText(a.error)} Deine Eingaben bleiben erhalten.`}
            </Notice>
          ) : null}
          {compare.error ? (
            <Notice tone="danger" title="Aktueller Stand nicht geladen" className="editor__notice">
              {errorText(compare.error)}
            </Notice>
          ) : null}
          {current && (
            <section className="editor__compare" aria-labelledby="editor-current">
              <h3 id="editor-current" className="editor__compare-title">
                Aktueller Stand
              </h3>
              <dl className="facts">
                <div className="facts__item">
                  <dt>Version</dt>
                  <dd className="num">{current.version}</dd>
                </div>
                <div className="facts__item">
                  <dt>Name</dt>
                  <dd>{current.name}</dd>
                </div>
                {current.favorite !== liquid?.favorite && (
                  <div className="facts__item">
                    <dt>Favorit</dt>
                    <dd>{current.favorite ? 'Ja' : 'Nein'}</dd>
                  </div>
                )}
                {changedElsewhere.map((f) => (
                  <div key={f.id} className="facts__item">
                    <dt>{f.label}</dt>
                    <dd>
                      <FieldValue
                        field={f}
                        value={current.values[f.id]?.value}
                        tags={tags.data}
                      />
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="field__hint">
                Dein Entwurf bleibt unverändert. Um den aktuellen Stand zu übernehmen, das
                Formular schließen und die Änderungen verwerfen; beim erneuten Öffnen lädt es
                den aktuellen Stand.
              </p>
            </section>
          )}
          <div className={'editor ' + (imageField ? '' : 'editor--single')}>
            {imageField && (
              <div className="editor__media">
                <FieldFrame
                  label={imageField.label}
                  group
                  required={imageField.required}
                  className={'editor__photo ' + (imageField.required ? 'editor__photo--required' : '')}
                  error={errors[imageField.id]}
                  hint="JPEG, PNG oder WebP bis 8 MiB. Ohne Foto zeigt die Kachel eine Flasche in der Farbe des Liquids."
                >
                  {(b) => (
                    <ImageInput
                      label={imageField.label}
                      value={draft.values[imageField.id]?.value ?? null}
                      onChange={(v) => setValue(imageField, v)}
                      inputId={b.id}
                      describedBy={b['aria-describedby']}
                      invalid={b['aria-invalid']}
                      preview={
                        <div className="editor__image">
                          <LiquidImage liquid={preview} tags={tags.data} />
                        </div>
                      }
                    />
                  )}
                </FieldFrame>
                {favorite}
              </div>
            )}
            <div className="editor__fields">
              <FieldFrame label="Name" required error={errors.name} className="editor__wide">
                {(b) => (
                  <Input
                    {...b}
                    className="editor__name"
                    value={draft.name}
                    maxLength={200}
                    autoComplete="off"
                    onChange={(e) => {
                      const name = e.target.value;
                      setDraft((d) => ({ ...d, name }));
                      setErrors((x) => (x.name ? { ...x, name: '' } : x));
                    }}
                  />
                )}
              </FieldFrame>
              {formFields.map((f) => (
                <FieldInput
                  key={f.id}
                  field={f}
                  value={draft.values[f.id]?.value ?? null}
                  isNew={isNew}
                  hint={hintFor(f)}
                  fallback={fallbackFor(f)}
                  error={errors[f.id] || undefined}
                  className={WIDE.includes(f.type) ? 'editor__wide' : ''}
                  onChange={(v) => setValue(f, v)}
                />
              ))}
              {!imageField && <div className="editor__wide">{favorite}</div>}
            </div>
          </div>
        </div>
      </Dialog>
      {guard.confirmation}
    </>
  );
}
