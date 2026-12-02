import { useState, type ReactNode } from 'react';
import { api, APIError, setCSRF } from '../../app/api';
import type { Me } from '../../app/types';
import { useAction } from '../../app/state';
import { ErrorMessage } from '../../components/ui';
import { Button, Checkbox, Field, Input } from '../../ui/controls';
import { Notice } from '../../ui/display';
import { Icon } from '../../ui/icons';

/** The sign-in and setup pages: one card on the page background, the logo on top. */
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <main className="auth" id="main" tabIndex={-1}>
      <div className="auth__card">
        <span className="auth__brand">
          <img className="brand__light" src="/brand/logo.svg" alt="Puffolio" height="32" />
          <img className="brand__dark" src="/brand/logo-dark.svg" alt="Puffolio" height="32" />
        </span>
        {children}
      </div>
    </main>
  );
}

/** A 429 on sign-in is the lock after ten failed attempts; everything else names its cause. */
function SignInError({ error }: { error: unknown }) {
  if (error instanceof APIError && error.status === 429)
    return (
      <Notice tone="warning" title="Zu viele Versuche">
        Die Anmeldung ist vorübergehend gesperrt. Bitte in einigen Minuten erneut versuchen.
      </Notice>
    );
  if (error instanceof APIError && error.status === 401)
    return <Notice tone="danger">Benutzername oder Passwort stimmt nicht.</Notice>;
  return <ErrorMessage error={error} />;
}

export function AuthScreen({
  mode,
  onSuccess,
  embedded = false,
  onBack,
}: {
  mode: 'setup' | 'login';
  /** `next` is where to go afterwards; without it the app picks the start page. */
  onSuccess: (m: Me, next?: string) => void;
  embedded?: boolean;
  onBack?: () => void;
}) {
  const [form, setForm] = useState({
    username: '',
    displayName: '',
    password: '',
    code: '',
    starterFields: true,
  });
  const [done, setDone] = useState<Me>();
  const a = useAction();
  const update = (key: keyof typeof form, value: string | boolean) =>
    setForm({ ...form, [key]: value });
  const setup = mode === 'setup';
  const submit = () =>
    void a.run(async () => {
      const result = await api<Me>(
        setup ? '/setup' : '/auth/login',
        'POST',
        setup ? form : { username: form.username, password: form.password },
      );
      setCSRF(result.csrfToken);
      if (setup) setDone(result);
      else onSuccess(result);
    });
  if (done)
    return (
      <AuthFrame>
        <h1 className="auth__title label-type">Eingerichtet</h1>
        <p className="auth__text">
          Du bist als {done.user.displayName || done.user.username} angemeldet. So geht es weiter:
        </p>
        <ol className="steps">
          <li>Erstes Liquid mit Foto anlegen.</li>
          <li>In den Einstellungen Felder und Tags anpassen.</li>
          <li>Die Adresse teilen: Ansehen geht ohne Anmeldung.</li>
        </ol>
        <Button
          variant="primary"
          className="auth__submit"
          onClick={() => onSuccess(done, '/liquids?new=1')}
        >
          Erstes Liquid anlegen
        </Button>
        <a
          className="auth__back"
          href="/dashboard"
          onClick={(e) => {
            e.preventDefault();
            onSuccess(done, '/dashboard');
          }}
        >
          Zur Übersicht
        </a>
      </AuthFrame>
    );
  const body = (
    <form
      className="stack-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {setup ? <ErrorMessage error={a.error} /> : <SignInError error={a.error} />}
      {setup && (
        <Field
          label="Einrichtungscode"
          required
          hint={
            <>
              Steht im Container-Log (<span className="code">docker logs puffolio</span>) und in der
              Datei <span className="code">setup-code</span> im Datenverzeichnis.
            </>
          }
        >
          {(b) => (
            <Input
              {...b}
              autoFocus
              autoComplete="one-time-code"
              className="num"
              required
              value={form.code}
              onChange={(e) => update('code', e.target.value)}
            />
          )}
        </Field>
      )}
      <div className={setup ? 'form-grid' : 'stack-4'}>
        <Field label="Benutzername" required={setup}>
          {(b) => (
            <Input
              {...b}
              autoFocus={!setup && !embedded}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={form.username}
              onChange={(e) => update('username', e.target.value)}
            />
          )}
        </Field>
        {setup && (
          <Field label="Anzeigename" required hint="So erscheinst du im Kontomenü.">
            {(b) => (
              <Input
                {...b}
                autoComplete="nickname"
                required
                value={form.displayName}
                onChange={(e) => update('displayName', e.target.value)}
              />
            )}
          </Field>
        )}
      </div>
      <Field label="Passwort" required={setup} hint={setup ? 'Mindestens 12 Zeichen.' : undefined}>
        {(b) => (
          <Input
            {...b}
            type="password"
            required
            minLength={setup ? 12 : undefined}
            autoComplete={setup ? 'new-password' : 'current-password'}
            value={form.password}
            onChange={(e) => update('password', e.target.value)}
          />
        )}
      </Field>
      {setup && (
        <Checkbox
          label="Starter-Felder anlegen"
          hint="Hersteller, Bewertung, Bild, Tags, Nikotin, Status, Kaufdatum und mehr. Später frei änderbar."
          checked={form.starterFields}
          onChange={(e) => update('starterFields', e.target.checked)}
        />
      )}
      <Button type="submit" variant="primary" loading={a.busy} className="auth__submit">
        {setup ? 'Einrichten' : 'Anmelden'}
      </Button>
    </form>
  );
  if (embedded) return body;
  return (
    <AuthFrame>
      <h1 className="auth__title label-type">{setup ? 'Puffolio einrichten' : 'Anmelden'}</h1>
      <p className="auth__text">
        {setup
          ? 'Lege das Administratorkonto an. Es gibt keine Standardzugangsdaten.'
          : 'Zum Pflegen der Sammlung. Ansehen geht auch ohne Anmeldung.'}
      </p>
      {body}
      {onBack && (
        <a
          className="auth__back"
          href="/liquids"
          onClick={(e) => {
            e.preventDefault();
            onBack();
          }}
        >
          <Icon name="arrowLeft" size="sm" />
          Ohne Anmeldung ansehen
        </a>
      )}
    </AuthFrame>
  );
}
