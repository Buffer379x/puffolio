import { useState, useEffect, useRef } from 'react';
import { api, setCSRF, APIError } from './api';
import type { Me } from './types';
import { DataProvider, VISITOR } from './state';
import { AppShell } from './AppShell';
import { AuthFrame, AuthScreen } from '../features/auth/AuthScreen';
import { LiquidsPage } from '../features/liquids/LiquidsPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { ToolsPage } from '../features/tools/ToolsPage';
import { NicotineCalculator } from '../features/tools/NicotineCalculator';
import { Dialog, Button, ErrorMessage } from '../components/ui';
import { Empty } from '../ui/display';
export function App() {
  const [me, setMe] = useState<Me>();
  const [mode, setMode] = useState<'setup' | 'login'>('login');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>();
  const [expired, setExpired] = useState(false);
  const [route, setRoute] = useState(location.pathname + location.search);
  const [rev, setRev] = useState(0);
  const routeRef = useRef(route);
  routeRef.current = route;
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const status = await api<{ setupRequired: boolean }>('/setup/status');
        if (!active) return;
        if (status.setupRequired) setMode('setup');
        else
          try {
            const user = await api<Me>('/me');
            if (active) {
              setCSRF(user.csrfToken);
              setMe(user);
            }
          } catch (e) {
            if (!(e instanceof APIError) || e.status !== 401) throw e;
            if (active) {
              setMe(VISITOR);
              // Visitors start in the collection; "Übersicht" stays one click away.
              if (location.pathname === '/') {
                history.replaceState(null, '', '/liquids' + location.search);
                setRoute('/liquids' + location.search);
              }
            }
          }
      } catch (e) {
        if (active) setError(e);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [rev]);
  useEffect(() => {
    const pop = () => {
      const event = new Event('puffolio-before-navigate', { cancelable: true });
      if (!window.dispatchEvent(event) && !window.confirm('Ungespeicherte Änderungen verwerfen?')) {
        history.pushState(null, '', routeRef.current);
        return;
      }
      setRoute(location.pathname + location.search);
    };
    const expired = () => setExpired(true);
    window.addEventListener('popstate', pop);
    window.addEventListener('puffolio-session-expired', expired);
    return () => {
      window.removeEventListener('popstate', pop);
      window.removeEventListener('puffolio-session-expired', expired);
    };
  }, []);
  const navigate = (url: string, options?: { replace?: boolean }) => {
    if (options?.replace) {
      history.replaceState(null, '', url);
      setRoute(url);
      return;
    }
    const event = new Event('puffolio-before-navigate', { cancelable: true });
    if (!window.dispatchEvent(event) && !window.confirm('Ungespeicherte Änderungen verwerfen?'))
      return;
    const changesPage = new URL(url, location.href).pathname !== location.pathname;
    history.pushState(null, '', url);
    setRoute(url);
    if (changesPage) setTimeout(() => document.getElementById('main')?.focus(), 0);
  };
  /** Resolves false when the user keeps unsaved changes instead. */
  const logout = async () => {
    const event = new Event('puffolio-before-navigate', { cancelable: true });
    if (
      !window.dispatchEvent(event) &&
      !window.confirm('Ungespeicherte Änderungen verwerfen und abmelden?')
    )
      return false;
    await api('/auth/logout', 'POST');
    setCSRF('');
    setMe(VISITOR);
    setExpired(false);
    setMode('login');
    history.replaceState(null, '', '/liquids');
    setRoute('/liquids');
    return true;
  };
  /** `target` comes from the setup's next steps; otherwise the admin's start page. */
  const login = (next: Me, target?: string) => {
    setCSRF(next.csrfToken);
    setMe(next);
    setMode('login');
    if (target || (!expired && !routeRef.current.startsWith('/settings'))) {
      history.replaceState(null, '', target || '/dashboard');
      setRoute(target || '/dashboard');
    }
    setExpired(false);
  };
  /** Leaving the expired-session dialog without signing in drops the draft, as it says. */
  const continueAsVisitor = () => {
    setCSRF('');
    setExpired(false);
    setMe(VISITOR);
    history.replaceState(null, '', '/liquids');
    setRoute('/liquids');
  };
  if (loading)
    return (
      <main className="auth auth--loading" id="main" tabIndex={-1}>
        <span className="spinner" aria-hidden="true" />
        <p role="status">Puffolio wird geladen…</p>
      </main>
    );
  if (error)
    return (
      <AuthFrame>
        <h1 className="auth__title label-type">Puffolio ist nicht erreichbar</h1>
        <ErrorMessage error={error} />
        <p className="auth__text">
          Läuft der Container? Die Verbindung wird beim erneuten Versuch neu aufgebaut.
        </p>
        <Button
          variant="primary"
          className="auth__submit"
          onClick={() => {
            setError(undefined);
            setLoading(true);
            setRev((v) => v + 1);
          }}
        >
          Erneut versuchen
        </Button>
      </AuthFrame>
    );
  if (mode === 'setup' || !me) return <AuthScreen mode="setup" onSuccess={login} />;
  const [path, search = ''] = route.split('?');
  const signedIn = me.user.role !== 'visitor';
  if (!signedIn && (path === '/login' || path === '/settings'))
    return <AuthScreen mode="login" onSuccess={login} onBack={() => navigate('/liquids')} />;
  return (
    <>
      <DataProvider key={me.user.id} me={me} setMe={setMe} logout={logout} navigate={navigate}>
        <AppShell path={path}>
          {path === '/liquids' ? (
            <LiquidsPage query={'?' + search} />
          ) : path === '/tools' ? (
            <ToolsPage />
          ) : path === '/tools/nicotine' ? (
            <NicotineCalculator />
          ) : path === '/settings' ? (
            <SettingsPage query={'?' + search} />
          ) : path === '/dashboard' || path === '/' || path === '/login' ? (
            <DashboardPage />
          ) : (
            <NotFound
              start={signedIn ? '/dashboard' : '/liquids'}
              onGo={(url) => navigate(url)}
            />
          )}
        </AppShell>
      </DataProvider>
      {expired && signedIn && (
        <Dialog
          title="Sitzung abgelaufen"
          kind="confirm"
          onClose={() => {}}
          footerStart={
            <Button variant="text" onClick={continueAsVisitor}>
              Als Besucher weiter
            </Button>
          }
        >
          <p className="session-lead">
            Erneut anmelden, um den Entwurf fortzusetzen. Als Besucher weiter verwirft ungespeicherte
            Änderungen.
          </p>
          <AuthScreen mode="login" onSuccess={login} embedded />
        </Dialog>
      )}
    </>
  );
}

function NotFound({ start, onGo }: { start: string; onGo: (url: string) => void }) {
  return (
    <div className="not-found">
      <h1 className="page-header__title label-type" tabIndex={-1}>
        Seite nicht gefunden
      </h1>
      <Empty title="Diese Adresse gibt es in Puffolio nicht." icon="search">
        Vielleicht ist der Link veraltet. Die Sammlung und die Übersicht sind über die Navigation
        erreichbar.
      </Empty>
      <div className="not-found__actions">
        <Button variant="primary" onClick={() => onGo(start)}>
          {start === '/liquids' ? 'Zur Sammlung' : 'Zur Übersicht'}
        </Button>
        <Button onClick={() => onGo(start === '/liquids' ? '/dashboard' : '/liquids')}>
          {start === '/liquids' ? 'Zur Übersicht' : 'Zur Sammlung'}
        </Button>
      </div>
    </div>
  );
}
