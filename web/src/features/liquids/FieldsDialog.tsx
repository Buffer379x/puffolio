import { useState } from 'react';
import { useAction, useApp, useCanEdit } from '../../app/state';
import { useDraftGuard } from '../../components/useDraftGuard';
import { ErrorMessage } from '../../components/ui';
import { Button, Checkbox } from '../../ui/controls';
import { Notice } from '../../ui/display';
import { Dialog, useToast } from '../../ui/overlays';

/**
 * Which fields the cards or the list columns show. Whether a field is available there at all
 * is set in Einstellungen → Felder; the dialog says which ones are not and links there.
 */
export function FieldsDialog({ view, onClose }: { view: 'grid' | 'list'; onClose: () => void }) {
  const { fields, preferences, savePreferences, navigate } = useApp();
  const canEdit = useCanEdit();
  const toast = useToast();
  const key = view === 'list' ? 'listFields' : 'gridFields';
  const [initial] = useState(() => preferences[key]);
  const [chosen, setChosen] = useState<string[]>(preferences[key]);
  const a = useAction();
  const dirty =
    chosen.length !== initial.length || chosen.some((id) => !initial.includes(id));
  const guard = useDraftGuard(dirty, onClose);
  const available = fields.filter(
    (f) => !f.archived && f.visibility[view] && (preferences.images || f.type !== 'image'),
  );
  const hidden = fields.filter((f) => !f.archived && !f.visibility[view]);
  const where = view === 'list' ? 'die Liste' : 'Kacheln';
  return (
    <Dialog
      title={view === 'list' ? 'Spalten der Liste' : 'Felder auf den Kacheln'}
      size="sm"
      onClose={guard.close}
      footer={
        <>
          <Button onClick={guard.close}>Abbrechen</Button>
          <Button
            variant="primary"
            loading={a.busy}
            onClick={() =>
              void a.run(async () => {
                // Image fields hidden while images are off keep their choice.
                const kept = preferences[key].filter(
                  (id) => !available.some((f) => f.id === id),
                );
                await savePreferences({ [key]: [...kept, ...chosen.filter((id) => !kept.includes(id))] });
                toast('Anzeige gespeichert');
                onClose();
              })
            }
          >
            Speichern
          </Button>
        </>
      }
    >
      {guard.confirmation}
      <fieldset className="fields-choice">
        <legend className="visually-hidden">
          {view === 'list' ? 'Listenspalten' : 'Kachelfelder'}
        </legend>
        {available.length ? (
          available.map((f) => (
            <Checkbox
              key={f.id}
              label={f.label}
              checked={chosen.includes(f.id)}
              onChange={(e) =>
                setChosen((c) =>
                  e.target.checked ? [...c, f.id] : c.filter((id) => id !== f.id),
                )
              }
            />
          ))
        ) : (
          <p className="section-text">Für {where} ist noch kein Feld freigegeben.</p>
        )}
      </fieldset>
      {hidden.length > 0 && canEdit && (
        <Notice tone="neutral" icon="info">
          {hidden.map((f) => f.label).join(', ')} {hidden.length === 1 ? 'ist' : 'sind'} für{' '}
          {where} nicht freigegeben.{' '}
          <a
            href="/settings?section=fields"
            onClick={(e) => {
              e.preventDefault();
              guard.close();
              if (!dirty) navigate('/settings?section=fields');
            }}
          >
            In den Feldern ändern
          </a>
        </Notice>
      )}
      <ErrorMessage error={a.error} />
    </Dialog>
  );
}
