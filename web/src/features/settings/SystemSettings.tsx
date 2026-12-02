import { useEffect, useState } from 'react';
import { api } from '../../app/api';
import { useLoad } from '../../app/state';
import { ErrorMessage } from '../../components/ui';
import { Button } from '../../ui/controls';
import { Badge, Panel, Skeleton } from '../../ui/display';
import { useHeadingLevel } from './headingLevel';

const labels: Record<string, string> = {
  version: 'Version',
  database: 'Datenbank',
  schemaVersion: 'Datenbankschema',
};
const order = ['version', 'database', 'schemaVersion'];

function checkedText(at: number, now: number) {
  const seconds = Math.round((now - at) / 1000);
  if (seconds < 60) return 'gerade eben';
  return 'um ' + new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

/** Version and state of the server; the database check is SQLite's quick_check. */
export function SystemSettings() {
  const level = useHeadingLevel();
  const system = useLoad(
    (s) => api<Record<string, unknown>>('/admin/system', 'GET', undefined, s),
    [],
  );
  const [checkedAt, setCheckedAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (system.data) setCheckedAt(Date.now());
  }, [system.data]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const data = system.data || {};
  const keys = [...order.filter((k) => k in data), ...Object.keys(data).filter((k) => !order.includes(k))];
  const value = (k: string, v: unknown) => {
    if (k === 'database')
      return v === 'ok' ? (
        <Badge tone="success" icon="success">
          In Ordnung
        </Badge>
      ) : (
        <Badge tone="danger" icon="error">
          Fehler: {String(v)}
        </Badge>
      );
    return typeof v === 'object' ? JSON.stringify(v) : String(v);
  };
  return (
    <Panel
      title="Server"
      headingLevel={level}
      actions={
        <Button size="sm" icon="refresh" loading={system.loading && !!system.data} onClick={system.reload}>
          Erneut prüfen
        </Button>
      }
    >
      <div className="stack-4" aria-busy={system.loading || undefined}>
        <ErrorMessage error={system.error} />
        {system.loading && !system.data ? (
          <dl className="facts">
            {order.map((k) => (
              <div key={k} className="facts__item">
                <dt>{labels[k]}</dt>
                <dd>
                  <Skeleton w={80} h={16} />
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          system.data && (
            <dl className="facts">
              {keys.map((k) => (
                <div key={k} className="facts__item">
                  <dt>{labels[k] || k}</dt>
                  <dd className={k === 'database' ? undefined : 'num'}>{value(k, data[k])}</dd>
                </div>
              ))}
              <div className="facts__item">
                <dt>Geprüft</dt>
                <dd>{checkedAt ? checkedText(checkedAt, Math.max(now, checkedAt)) : '—'}</dd>
              </div>
            </dl>
          )
        )}
      </div>
    </Panel>
  );
}
