import { useApp, useAction } from '../../app/state';
import type { FieldType, Preferences } from '../../app/types';
import { ErrorMessage } from '../../components/ui';
import { Field, Select } from '../../ui/controls';
import { Panel } from '../../ui/display';
import { useToast } from '../../ui/overlays';
import { useHeadingLevel } from './headingLevel';

const ROLES: [keyof Preferences['roles'], string, string, FieldType][] = [
  ['image', 'Vorschaubild', 'Das Foto auf Kachel, Liste und im Detail.', 'image'],
  ['rating', 'Hauptbewertung', 'Die Sterne auf der Kachel und die Durchschnittsbewertung.', 'rating'],
  ['color', 'Flaschenfarbe', 'Färbt die gezeichnete Flasche, wenn ein Liquid kein Foto hat.', 'color'],
];

/** Which field supplies the photo, the main rating and the bottle colour. Saves on change. */
export function RolesSettings() {
  const level = useHeadingLevel();
  const { fields, preferences, savePreferences } = useApp();
  const toast = useToast();
  const a = useAction();
  return (
    <Panel title="Feldrollen" headingLevel={level} subtitle="Änderungen gelten sofort.">
      <div className="stack-4">
        <div className="form-grid">
          {ROLES.map(([role, label, hint, type]) => (
            <Field key={role} label={label} hint={hint}>
              {(b) => (
                <Select
                  {...b}
                  value={preferences.roles[role] || ''}
                  onChange={(e) =>
                    void a.run(async () => {
                      await savePreferences({ roles: { ...preferences.roles, [role]: e.target.value } });
                      toast(`${label}: gespeichert`);
                    })
                  }
                >
                  <option value="">Keins</option>
                  {fields
                    .filter((f) => !f.archived && f.type === type)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                </Select>
              )}
            </Field>
          ))}
        </div>
        <ErrorMessage error={a.error} />
      </div>
    </Panel>
  );
}
