import { useState, type CSSProperties } from 'react';
import { api } from '../../app/api';
import { useAction, useApp } from '../../app/state';
import type { Tag } from '../../app/types';
import { TagDialog } from '../../components/FieldInput';
import { paletteColor } from '../../components/PalettePicker';
import { ErrorMessage } from '../../components/ui';
import { Button, Field, Select } from '../../ui/controls';
import { Icon } from '../../ui/icons';
import { Dialog, useToast } from '../../ui/overlays';

/** Adds tags to every selected liquid. Existing tags stay. */
export function BulkTagDialog({
  ids,
  tags,
  onClose,
  onDone,
}: {
  ids: string[];
  tags: Tag[];
  onClose: () => void;
  onDone: () => void;
}) {
  const { fields } = useApp();
  const toast = useToast();
  const tagFields = fields.filter((f) => f.type === 'tags' && !f.archived);
  const [fieldId, setFieldId] = useState(tagFields[0]?.id || '');
  const [chosen, setChosen] = useState<string[]>([]);
  const [create, setCreate] = useState(false);
  const a = useAction();
  const options = tags.filter((t) => t.fieldId === fieldId);
  const count = ids.length === 1 ? '1 Liquid' : `${ids.length} Liquids`;
  return (
    <Dialog
      title={`Tags für ${count}`}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Abbrechen</Button>
          <Button
            variant="primary"
            disabled={!chosen.length}
            loading={a.busy}
            onClick={() =>
              void a.run(async () => {
                await api('/liquids/bulk', 'POST', { ids, action: 'tag', fieldId, tagIds: chosen });
                toast(`${chosen.length === 1 ? 'Tag' : 'Tags'} an ${count} zugewiesen`);
                onDone();
              })
            }
          >
            Zuweisen
          </Button>
        </>
      }
    >
      <p className="section-text bulk-tags__note">Vorhandene Tags bleiben erhalten.</p>
      {tagFields.length > 1 && (
        <Field label="Tagfeld">
          {(b) => (
            <Select
              {...b}
              value={fieldId}
              onChange={(e) => {
                setFieldId(e.target.value);
                setChosen([]);
              }}
            >
              {tagFields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <div className="inline-list bulk-tags__list" role="group" aria-label="Tags">
        {options.map((t) => {
          const on = chosen.includes(t.id);
          return (
            <button
              key={t.id}
              type="button"
              className="tag-toggle"
              aria-pressed={on}
              style={{ '--tag': paletteColor(t.paletteId) } as CSSProperties}
              onClick={() => setChosen((c) => (on ? c.filter((x) => x !== t.id) : [...c, t.id]))}
            >
              {on && <Icon name="check" size="sm" className="tag-toggle__check" />}
              {t.name}
            </button>
          );
        })}
        {fieldId && (
          <Button size="sm" variant="ghost" icon="plus" onClick={() => setCreate(true)}>
            Neuer Tag
          </Button>
        )}
      </div>
      <ErrorMessage error={a.error} />
      {create && (
        <TagDialog
          fieldId={fieldId}
          onClose={() => setCreate(false)}
          onSaved={(t) => {
            setChosen((c) => [...c, t.id]);
            setCreate(false);
          }}
        />
      )}
    </Dialog>
  );
}
