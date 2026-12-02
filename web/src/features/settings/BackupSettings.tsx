import { useState } from 'react';
import { api, APIError, download } from '../../app/api';
import { useAction, useLoad } from '../../app/state';
import { ErrorMessage } from '../../components/ui';
import { Button, Field, Input } from '../../ui/controls';
import { Notice, Panel } from '../../ui/display';
import { Icon } from '../../ui/icons';
import { Dialog, useToast } from '../../ui/overlays';
import { saveBlob } from '../fields/values';
import { useHeadingLevel } from './headingLevel';

export const BACKUP_FILE = 'puffolio-instanz.zip';

/**
 * The whole instance in one file after the administrator's password, and how to bring it
 * back offline. The full guide stays at /help/backup-restore.md.
 */
export function BackupSettings() {
  const level = useHeadingLevel();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const a = useAction();
  const system = useLoad(
    (s) => api<{ version?: string }>('/admin/system', 'GET', undefined, s).catch(() => ({})),
    [],
  );
  const version = (system.data as { version?: string } | undefined)?.version;
  const close = () => {
    setOpen(false);
    setPassword('');
    setError(undefined);
    a.setError(undefined);
  };
  const submit = () => {
    if (a.busy) return;
    if (!password) return setError('Passwort eingeben.');
    void a.run(async () => {
      try {
        saveBlob(await download('/admin/backups', { password }), BACKUP_FILE);
      } catch (e) {
        if (e instanceof APIError && e.code === 'password_invalid') {
          setError('Das Passwort stimmt nicht. Erneut eingeben.');
          return;
        }
        throw e;
      }
      close();
      toast(`Sicherung heruntergeladen: ${BACKUP_FILE}`);
    });
  };
  return (
    <div className="stack-5">
      <Panel
        title="Vollständige Sicherung"
        headingLevel={level}
        subtitle="Datenbank, Bilder und Konto in einer Datei. Für Umzug und Notfall."
      >
        <div className="stack-3">
          <div>
            <Button icon="download" onClick={() => setOpen(true)}>
              Sicherung herunterladen
            </Button>
          </div>
          <p className="field__hint">
            Die Datei ist nicht verschlüsselt. Sie gehört an einen sicheren Ort, am besten auf ein
            anderes Gerät.
          </p>
        </div>
      </Panel>
      <Panel
        title="Wiederherstellen"
        headingLevel={level}
        subtitle="Läuft bei gestopptem Container, damit nichts gleichzeitig schreibt."
      >
        <ol className="steps">
          <li>Container stoppen. Das bisherige Datenverzeichnis als Rückweg behalten.</li>
          <li>
            Sicherung mit dem Puffolio-Image derselben Version{version ? ` (${version})` : ''} in
            ein leeres Verzeichnis einspielen:{' '}
            <code className="code">
              puffolio restore --from {BACKUP_FILE} --data-dir /restore/restored
            </code>
          </li>
          <li>Die Bindung von /data auf das wiederhergestellte Verzeichnis umstellen und den Container starten.</li>
          <li>Neu anmelden und Liquids, Bilder, Tags und Übersicht prüfen.</li>
        </ol>
        <a className="btn btn--ghost btn--sm" href="/help/backup-restore.md" target="_blank" rel="noreferrer">
          <Icon name="external" size="sm" />
          Ausführliche Anleitung
          <span className="visually-hidden"> (öffnet in neuem Tab)</span>
        </a>
      </Panel>
      {open && (
        <Dialog
          title="Sicherung herunterladen"
          size="sm"
          onClose={close}
          initialFocus="input"
          footer={
            <>
              <Button onClick={close}>Abbrechen</Button>
              <Button variant="primary" icon="download" loading={a.busy} onClick={submit}>
                Herunterladen
              </Button>
            </>
          }
        >
          <form
            className="stack-4"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <Field
              label="Administratorpasswort"
              error={error}
              hint={error ? undefined : 'Bestätigt, dass du die ganze Instanz exportieren darfst.'}
            >
              {(b) => (
                <Input
                  {...b}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(undefined);
                  }}
                />
              )}
            </Field>
            <Notice tone="neutral">Enthält Datenbank, Bilder und Konto.</Notice>
            <ErrorMessage error={a.error} />
          </form>
        </Dialog>
      )}
    </div>
  );
}
