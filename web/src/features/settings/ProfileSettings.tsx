import { useMemo, useState } from 'react';
import { api, APIError } from '../../app/api';
import { useApp, useAction, useDirty } from '../../app/state';
import type { Me } from '../../app/types';
import { ErrorMessage } from '../../components/ui';
import { Button, Field, Input, Select } from '../../ui/controls';
import { Panel } from '../../ui/display';
import { useToast } from '../../ui/overlays';
import { useHeadingLevel } from './headingLevel';

const MIN_PASSWORD = 12;

function zoneList(current: string) {
  let zones: string[] = [];
  try {
    zones = Intl.supportedValuesOf('timeZone');
  } catch {
    zones = ['Europe/Berlin', 'Europe/Vienna', 'Europe/Zurich'];
  }
  // Keep the stored zone choosable even where the browser lists it under another name.
  return [...new Set([...zones, 'UTC', current].filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

const wrongPassword = (e: unknown) =>
  e instanceof APIError && e.status === 403 && e.code === 'password_invalid';

export function ProfileSettings() {
  const level = useHeadingLevel();
  const { me, setMe, preferences, savePreferences } = useApp();
  const toast = useToast();
  const [displayName, setDisplayName] = useState(me.user.displayName);
  const [timezone, setTimezone] = useState(preferences.timezone);
  const [nameError, setNameError] = useState<string>();
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [pwError, setPwError] = useState<{ current?: string; next?: string }>({});
  const profile = useAction();
  const password = useAction();
  const zones = useMemo(() => zoneList(preferences.timezone), [preferences.timezone]);
  const profileDirty = displayName !== me.user.displayName || timezone !== preferences.timezone;
  useDirty(profileDirty || !!currentPassword || !!newPassword);
  return (
    <div className="stack-5">
      <Panel
        title="Profil"
        headingLevel={level}
        footer={
          <Button
            type="submit"
            form="profile-form"
            variant="primary"
            disabled={!profileDirty}
            loading={profile.busy}
          >
            Speichern
          </Button>
        }
      >
        <form
          id="profile-form"
          className="stack-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (profile.busy || !profileDirty) return;
            if (!displayName.trim()) return setNameError('Anzeigenamen eingeben.');
            void profile.run(async () => {
              if (displayName !== me.user.displayName)
                setMe(await api<Me>('/me', 'PATCH', { version: me.user.version, displayName }));
              if (timezone !== preferences.timezone) await savePreferences({ timezone });
              toast('Profil gespeichert');
            });
          }}
        >
          <div className="form-grid">
            <Field label="Benutzername" hint="Zum Anmelden. Lässt sich nicht ändern.">
              {(b) => <Input {...b} value={me.user.username} readOnly />}
            </Field>
            <Field label="Anzeigename" error={nameError}>
              {(b) => (
                <Input
                  {...b}
                  value={displayName}
                  maxLength={100}
                  autoComplete="name"
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    setNameError(undefined);
                  }}
                />
              )}
            </Field>
            <Field label="Zeitzone" hint="Für Kaufdatum und Haltbarkeit.">
              {(b) => (
                <Select {...b} value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                  {zones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          <ErrorMessage error={profile.error} />
        </form>
      </Panel>
      <Panel
        title="Passwort"
        headingLevel={level}
        subtitle="Nach der Änderung werden alle anderen Sitzungen abgemeldet."
        footer={
          <Button type="submit" form="password-form" loading={password.busy}>
            Passwort ändern
          </Button>
        }
      >
        <form
          id="password-form"
          className="stack-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (password.busy) return;
            const errors: typeof pwError = {};
            if (!currentPassword) errors.current = 'Aktuelles Passwort eingeben.';
            if (newPassword.length < MIN_PASSWORD) errors.next = `Mindestens ${MIN_PASSWORD} Zeichen.`;
            setPwError(errors);
            if (errors.current || errors.next) return;
            void password.run(async () => {
              try {
                await api('/auth/password', 'POST', { currentPassword, newPassword });
              } catch (err) {
                if (!wrongPassword(err)) throw err;
                setPwError({ current: 'Das aktuelle Passwort stimmt nicht. Erneut eingeben.' });
                return;
              }
              setMe(await api<Me>('/me'));
              setCurrent('');
              setNew('');
              toast('Passwort geändert. Andere Sitzungen sind abgemeldet.');
            });
          }}
        >
          {/* Lets password managers file the change under this account. */}
          <input type="text" name="username" autoComplete="username" value={me.user.username} readOnly hidden />
          <div className="form-grid">
            <Field label="Aktuelles Passwort" error={pwError.current}>
              {(b) => (
                <Input
                  {...b}
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrent(e.target.value);
                    setPwError({ ...pwError, current: undefined });
                  }}
                />
              )}
            </Field>
            <Field
              label="Neues Passwort"
              error={pwError.next}
              hint={pwError.next ? undefined : `Mindestens ${MIN_PASSWORD} Zeichen.`}
            >
              {(b) => (
                <Input
                  {...b}
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNew(e.target.value);
                    setPwError({ ...pwError, next: undefined });
                  }}
                />
              )}
            </Field>
          </div>
          <ErrorMessage error={password.error} />
        </form>
      </Panel>
    </div>
  );
}
