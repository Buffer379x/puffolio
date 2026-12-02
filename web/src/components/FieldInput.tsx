import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { api, APIError, upload } from '../app/api';
import { useAction, useCanEdit, useLoad } from '../app/state';
import { invalidateTags, useTagRevision } from '../app/tagEvents';
import type { Field, Media, Scalar, Tag } from '../app/types';
import { Button, Field as FieldFrame, Input, Select, Textarea, UnitInput } from '../ui/controls';
import { Notice, PaletteGrid } from '../ui/display';
import { Icon } from '../ui/icons';
import { Dialog, useToast } from '../ui/overlays';
import { DateInput } from './DateInput';
import { ImageCropEditor } from './ImageCropEditor';
import { paletteColor } from './PalettePicker';
import { useDraftGuard } from './useDraftGuard';

const message = (e: unknown) => (e instanceof Error ? e.message : 'Anfrage fehlgeschlagen.');
/** A new tag starts in Kornblume; any of the 32 colours is one click away. */
const NEW_TAG_COLOR = 'cornflower';

/** Create or rename a tag of one tags field, with its colour from the palette. */
export function TagDialog({
  fieldId,
  tag,
  onClose,
  onSaved,
}: {
  fieldId: string;
  tag?: Tag;
  onClose: () => void;
  onSaved: (t: Tag) => void;
}) {
  const [name, setName] = useState(tag?.name || '');
  const [color, setColor] = useState(tag?.paletteId || NEW_TAG_COLOR);
  const [nameError, setNameError] = useState<string>();
  const guard = useDraftGuard(
    name !== (tag?.name || '') || color !== (tag?.paletteId || NEW_TAG_COLOR),
    onClose,
  );
  const a = useAction();
  const toast = useToast();
  const focusName = () => document.querySelector<HTMLInputElement>('.tag-dialog__name')?.focus();
  const save = () => {
    if (a.busy) return;
    const n = name.trim();
    if (!n) {
      setNameError('Namen eingeben.');
      focusName();
      return;
    }
    void a.run(async () => {
      let saved: Tag;
      try {
        saved = await api<Tag>(
          `/fields/${fieldId}/tags${tag ? '/' + tag.id : ''}`,
          tag ? 'PATCH' : 'POST',
          { name: n, paletteId: color, version: tag?.version },
        );
      } catch (e) {
        if (e instanceof APIError && (e.code === 'duplicate_tag' || e.fields.name)) {
          setNameError(
            e.code === 'duplicate_tag'
              ? `„${n}“ gibt es schon. Anderen Namen wählen.`
              : e.fields.name,
          );
          focusName();
          return;
        }
        throw e;
      }
      invalidateTags();
      toast(tag ? 'Tag gespeichert' : `Tag „${saved.name}“ angelegt`);
      onSaved(saved);
    });
  };
  return (
    <Dialog
      title={tag ? 'Tag bearbeiten' : 'Neuer Tag'}
      size="sm"
      className="tag-dialog"
      initialFocus=".tag-dialog__name"
      onClose={guard.close}
      footer={
        <>
          <Button onClick={guard.close}>Abbrechen</Button>
          <Button variant="primary" loading={a.busy} onClick={save}>
            {tag ? 'Speichern' : 'Tag anlegen'}
          </Button>
        </>
      }
    >
      <div
        className="stack-4"
        onKeyDown={(e) => {
          // Enter in the name saves the tag, never the liquid form this dialog may sit in.
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          if (!(e.target instanceof HTMLInputElement)) return;
          e.preventDefault();
          e.stopPropagation();
          save();
        }}
      >
        {a.error ? <Notice tone="danger" title={message(a.error)} /> : null}
        <FieldFrame label="Name" error={nameError}>
          {(b) => (
            <Input
              {...b}
              className="tag-dialog__name"
              value={name}
              maxLength={100}
              autoComplete="off"
              onChange={(e) => {
                setName(e.target.value);
                setNameError(undefined);
              }}
            />
          )}
        </FieldFrame>
        <FieldFrame label="Farbe" group>
          {() => <PaletteGrid value={color} onChange={setColor} />}
        </FieldFrame>
      </div>
      {guard.confirmation}
    </Dialog>
  );
}

/** Tags of one field as toggles, plus "Neuer Tag" for administrators. */
export function TagsInput({
  field,
  value,
  onChange,
  describedBy,
}: {
  field: Field;
  value: Scalar;
  onChange: (v: Scalar) => void;
  describedBy?: string;
  /** Kept for callers of 0.4.1; the surrounding group carries the invalid state. */
  invalid?: boolean;
}) {
  const revision = useTagRevision();
  const canEdit = useCanEdit();
  const tags = useLoad(
    (s) => api<{ items: Tag[] }>(`/fields/${field.id}/tags`, 'GET', undefined, s),
    [field.id, revision],
  );
  const [add, setAdd] = useState(false);
  const selected = Array.isArray(value) ? value : [];
  return (
    <>
      <div className="inline-list tags-input">
        {tags.data?.items.map((t) => {
          const on = selected.includes(t.id);
          return (
            <button
              key={t.id}
              type="button"
              className="tag-toggle"
              aria-pressed={on}
              aria-describedby={describedBy}
              style={{ '--tag': paletteColor(t.paletteId) } as CSSProperties}
              onClick={() =>
                onChange(on ? selected.filter((id) => id !== t.id) : [...selected, t.id])
              }
            >
              {on && <Icon name="check" size="sm" className="tag-toggle__check" />}
              {t.name}
            </button>
          );
        })}
        {canEdit && (
          <Button size="sm" variant="ghost" icon="plus" onClick={() => setAdd(true)}>
            Neuer Tag
          </Button>
        )}
      </div>
      {tags.error ? (
        <Notice
          tone="danger"
          title="Tags nicht geladen"
          actions={
            <Button size="sm" onClick={tags.reload}>
              Erneut versuchen
            </Button>
          }
        >
          {message(tags.error)}
        </Notice>
      ) : null}
      {add && (
        <TagDialog
          fieldId={field.id}
          onClose={() => setAdd(false)}
          onSaved={(t) => {
            onChange([...selected, t.id]);
            setAdd(false);
          }}
        />
      )}
    </>
  );
}

/**
 * Star rating for forms: the radio group of src/ui (one tab stop, arrows move the focus,
 * Space or Enter chooses, choosing the current star again clears it), plus the field's
 * hint and error on every star. Proposed for src/ui as `describedBy` on its RatingInput.
 */
export function RatingInput({
  label,
  stars,
  value,
  onChange,
  describedBy,
  invalid = false,
  labelledBy,
}: {
  label: string;
  stars: number;
  value: Scalar;
  onChange: (v: Scalar) => void;
  describedBy?: string;
  invalid?: boolean;
  /** The legend of the surrounding fieldset, when there is one. */
  labelledBy?: string;
  /** Kept for callers of 0.4.1. */
  grouped?: boolean;
}) {
  const [hover, setHover] = useState(0);
  const current = typeof value === 'number' ? value : null;
  const shown = hover || current || 0;
  return (
    <span
      className="rating-input"
      role="radiogroup"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      onPointerLeave={() => setHover(0)}
    >
      <span className="rating-input__stars">
        {Array.from({ length: stars }, (_, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={current === i + 1}
            aria-label={`${label}: ${i + 1} von ${stars}`}
            aria-describedby={describedBy}
            className={'rating-input__star ' + (i < shown ? 'on' : '')}
            tabIndex={(current ? current === i + 1 : i === 0) ? 0 : -1}
            onKeyDown={(e) => {
              const d = (
                {
                  ArrowRight: 1,
                  ArrowUp: 1,
                  ArrowLeft: -1,
                  ArrowDown: -1,
                  Home: -stars,
                  End: stars,
                } as Record<string, number>
              )[e.key];
              if (!d) return;
              e.preventDefault();
              const all =
                e.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>(
                  '[role="radio"]',
                );
              all[Math.min(stars - 1, Math.max(0, i + d))]?.focus();
            }}
            onPointerEnter={() => setHover(i + 1)}
            onClick={() => onChange(current === i + 1 ? null : i + 1)}
          >
            <Icon name="star" />
          </button>
        ))}
      </span>
      <span className="rating-input__value num">
        {current ? `${current} von ${stars}` : 'Keine'}
      </span>
    </span>
  );
}

/**
 * Upload, crop and remove for an image field. Every new upload opens "Bildausschnitt" at
 * once; a cancelled crop keeps the previous image. `preview` is shown before the buttons.
 */
export function ImageInput({
  label,
  value,
  onChange,
  inputId,
  describedBy,
  invalid,
  preview,
}: {
  label: string;
  value: Scalar;
  onChange: (v: Scalar) => void;
  inputId?: string;
  describedBy?: string;
  invalid?: boolean;
  preview?: ReactNode;
}) {
  const [media, setMedia] = useState<Media>();
  const uploadController = useRef<AbortController | null>(null);
  useEffect(() => () => uploadController.current?.abort(), []);
  // Upload and loading the crop are separate, so "Ausschnitt ändern" stays in place (and
  // gets the focus back) while its dialog loads.
  const a = useAction();
  const info = useAction();
  const id = typeof value === 'string' && value ? value : undefined;
  const aborted = a.error instanceof Error && a.error.name === 'AbortError';
  const problem = (aborted ? undefined : a.error) || info.error;
  return (
    <>
      {preview}
      <div className="image-input__actions">
        <label className={'btn btn--sm image-input__upload ' + (a.busy ? 'btn--loading' : '')}>
          {a.busy ? (
            <span className="spinner" aria-hidden="true" />
          ) : (
            <Icon name="upload" size="sm" />
          )}
          {a.busy ? 'Hochladen…' : id ? 'Anderes Foto' : 'Foto wählen'}
          <input
            type="file"
            id={inputId}
            className="visually-hidden"
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            accept="image/jpeg,image/png,image/webp"
            disabled={a.busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file)
                void a.run(async () => {
                  if (file.size > 8 * 1024 * 1024)
                    throw new Error(
                      'Das Foto ist größer als 8 MiB. Kleiner speichern und erneut wählen.',
                    );
                  uploadController.current?.abort();
                  const controller = new AbortController();
                  uploadController.current = controller;
                  setMedia(await upload<Media>('/media', file, controller.signal));
                });
            }}
          />
        </label>
        {a.busy && (
          <Button size="sm" variant="ghost" onClick={() => uploadController.current?.abort()}>
            Upload abbrechen
          </Button>
        )}
        {id && (
          <>
            <Button
              size="sm"
              variant="ghost"
              icon="crop"
              aria-label="Ausschnitt ändern"
              loading={info.busy}
              onClick={() => {
                if (info.busy) return;
                void info.run(async () => setMedia(await api<Media>('/media/' + id + '/info')));
              }}
            >
              Ausschnitt
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon="trash"
              aria-label={`${label} entfernen`}
              onClick={() => onChange(null)}
            >
              Entfernen
            </Button>
          </>
        )}
      </div>
      {problem ? (
        <span className="field__error image-input__error" role="alert">
          <Icon name="error" size="sm" />
          {message(problem)}
        </span>
      ) : null}
      {media && (
        <ImageCropEditor
          media={media}
          onCancel={() => setMedia(undefined)}
          onAccept={(m) => {
            onChange(m.id);
            setMedia(undefined);
          }}
        />
      )}
    </>
  );
}

/** The input for one field type, inside the one `Field` frame (label, hint, error). */
export function FieldInput({
  field,
  value,
  onChange,
  error,
  isNew = false,
  compact = false,
  fallback,
  hint,
  className = '',
}: {
  field: Field;
  value: Scalar;
  onChange: (v: Scalar) => void;
  error?: string;
  isNew?: boolean;
  compact?: boolean;
  /** Says what applies while the field stays empty. */
  fallback?: string;
  /** What the field does, shown below it. */
  hint?: string;
  className?: string;
}) {
  const label = field.label;
  const grouped = ['rating', 'tags', 'image', 'color'].includes(field.type);
  const shownHint =
    isNew && field.type === 'date' && field.config.defaultToday && value === null
      ? 'Heute beim Anlegen'
      : fallback || hint;
  return (
    <FieldFrame
      label={label}
      error={error}
      hint={shownHint}
      required={field.required}
      group={grouped}
      className={['field--' + field.type, compact ? 'field--compact' : '', className]
        .filter(Boolean)
        .join(' ')}
    >
      {(b) => {
        switch (field.type) {
          case 'longtext':
            return (
              <Textarea
                {...b}
                rows={4}
                value={String(value ?? '')}
                onChange={(e) => onChange(e.target.value || null)}
                maxLength={10000}
              />
            );
          case 'boolean':
            // Three states: a stored "Nein" differs from no answer (filters "Fehlt"/"Vorhanden").
            return (
              <Select
                {...b}
                value={value === null ? '' : String(value)}
                onChange={(e) => onChange(e.target.value === '' ? null : e.target.value === 'true')}
              >
                <option value="">Keine Angabe</option>
                <option value="true">Ja</option>
                <option value="false">Nein</option>
              </Select>
            );
          case 'rating':
            return (
              <RatingInput
                label={label}
                stars={field.config.stars || 5}
                value={value}
                onChange={onChange}
                labelledBy={b['aria-labelledby']}
                describedBy={b['aria-describedby']}
                invalid={b['aria-invalid']}
              />
            );
          case 'tags':
            return (
              <TagsInput
                field={field}
                value={value}
                onChange={onChange}
                describedBy={b['aria-describedby']}
              />
            );
          case 'select':
            return (
              <Select
                {...b}
                value={String(value ?? '')}
                onChange={(e) => onChange(e.target.value || null)}
              >
                <option value="">Keine Angabe</option>
                {field.config.options
                  ?.filter((o) => !o.archived || o.id === value)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                      {o.archived ? ' (archiviert)' : ''}
                    </option>
                  ))}
              </Select>
            );
          case 'image':
            return (
              <div className="image-input">
                <ImageInput
                  label={label}
                  value={value}
                  onChange={onChange}
                  inputId={b.id}
                  describedBy={b['aria-describedby']}
                  invalid={b['aria-invalid']}
                  preview={
                    typeof value === 'string' && value ? (
                      <span className="liquid-image liquid-image--thumb image-input__thumb">
                        <img src={'/api/v1/media/' + value + '?variant=thumbnail'} alt={label} />
                      </span>
                    ) : null
                  }
                />
              </div>
            );
          case 'date':
            return (
              <DateInput
                id={b.id}
                label={label}
                labelledBy={b['aria-labelledby']}
                min={field.config.min}
                max={field.config.max}
                value={String(value ?? '')}
                invalid={!!error}
                describedBy={b['aria-describedby']}
                onChange={(v) => onChange(v || null)}
              />
            );
          case 'color': {
            const hex = typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '';
            return (
              <span className="color-input">
                <input
                  type="color"
                  className="color-input__swatch"
                  aria-describedby={b['aria-describedby']}
                  aria-invalid={b['aria-invalid']}
                  aria-label={`${label} auswählen`}
                  value={hex || '#9AA2B1'}
                  onChange={(e) => onChange(e.target.value.toUpperCase())}
                />
                <input
                  {...b}
                  type="text"
                  className="input num color-input__hex"
                  placeholder="#RRGGBB"
                  maxLength={7}
                  spellCheck={false}
                  autoComplete="off"
                  value={String(value ?? '')}
                  onChange={(e) => onChange(e.target.value || null)}
                />
                {value ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`${label} entfernen`}
                    onClick={() => onChange(null)}
                  >
                    Entfernen
                  </Button>
                ) : null}
              </span>
            );
          }
          case 'number': {
            // Shown with a decimal comma; the value stays as typed until it is saved.
            const shown = String(value ?? '').replace('.', ',');
            return field.config.unit ? (
              <UnitInput
                {...b}
                unit={field.config.unit}
                value={shown}
                maxLength={32}
                onChange={(e) => onChange(e.target.value || null)}
              />
            ) : (
              <Input
                {...b}
                inputMode="decimal"
                className="num"
                value={shown}
                maxLength={32}
                onChange={(e) => onChange(e.target.value || null)}
              />
            );
          }
          default:
            return (
              <Input
                {...b}
                value={String(value ?? '')}
                maxLength={500}
                onChange={(e) => onChange(e.target.value || null)}
              />
            );
        }
      }}
    </FieldFrame>
  );
}
