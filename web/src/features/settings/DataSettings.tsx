import { useState } from 'react';
import { api, upload, download } from '../../app/api';
import { useApp, useAction } from '../../app/state';
import { ErrorMessage } from '../../components/ui';
import { Button } from '../../ui/controls';
import { Notice, Panel } from '../../ui/display';
import { Icon } from '../../ui/icons';
import { Dialog, useToast } from '../../ui/overlays';
import { saveBlob } from '../fields/values';
import { useHeadingLevel } from './headingLevel';

export interface ImportPreview {
  token: string;
  counts: { liquids: number; fields: number; media: number };
  warnings: string[];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The collection as a Puffolio ZIP, and back in: first a preview, then the import. */
export function DataSettings() {
  const level = useHeadingLevel();
  const { refresh } = useApp();
  const toast = useToast();
  const [preview, setPreview] = useState<ImportPreview & { name: string }>();
  const [over, setOver] = useState(false);
  const exporting = useAction();
  const checking = useAction();
  const importing = useAction();
  const check = (file: File | undefined) => {
    if (!file || checking.busy) return;
    void checking.run(async () => {
      const p = await upload<ImportPreview>('/imports/preview', file);
      importing.setError(undefined);
      setPreview({ ...p, name: file.name });
    });
  };
  const liquids = preview?.counts.liquids ?? 0;
  return (
    <div className="stack-5">
      <Panel
        title="Exportieren"
        headingLevel={level}
        subtitle="Liquids, Felder, Tags, Bilder, Ansichten und Übersicht als eine ZIP-Datei."
      >
        <div className="stack-3">
          <div>
            <Button
              icon="download"
              loading={exporting.busy}
              onClick={() =>
                void exporting.run(async () => {
                  saveBlob(await download('/exports', {}), 'puffolio-sammlung.zip');
                  toast('Export heruntergeladen: puffolio-sammlung.zip');
                })
              }
            >
              Sammlung exportieren
            </Button>
          </div>
          <ErrorMessage error={exporting.error} />
        </div>
      </Panel>
      <Panel
        title="Importieren"
        headingLevel={level}
        subtitle="Übernimmt einen Puffolio-Export in diese Sammlung."
      >
        <div className="stack-4">
          <Notice tone="info" title="Der Import ergänzt, er ersetzt nichts.">
            Liquids kommen hinzu, Felder und Tags werden angehängt. Vorhandene Einträge bleiben
            unverändert. Vor dem Import steht eine Vorschau.
          </Notice>
          <label
            className={'dropzone' + (over ? ' is-over' : '')}
            aria-busy={checking.busy || undefined}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes('Files')) return;
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              check(e.dataTransfer.files[0]);
            }}
          >
            <Icon name="upload" size="lg" />
            {checking.busy ? (
              <span role="status">Datei wird geprüft …</span>
            ) : (
              <span>
                <strong>ZIP-Datei wählen</strong> oder hierher ziehen
              </span>
            )}
            <span className="field__hint">Puffolio-Export, bis 100 MiB</span>
            <input
              type="file"
              aria-label="Importdatei"
              accept=".zip,application/zip"
              className="visually-hidden"
              disabled={checking.busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                check(file);
              }}
            />
          </label>
          <ErrorMessage error={checking.error} />
          <p className="field__hint">
            Größere Exporte lassen sich offline über die Kommandozeile importieren, siehe{' '}
            <a href="/help/backup-restore.md" target="_blank" rel="noreferrer">
              Anleitung zu Sicherung und Import
              <span className="visually-hidden"> (öffnet in neuem Tab)</span>
            </a>
            .
          </p>
        </div>
      </Panel>
      {preview && (
        <Dialog
          title="Import prüfen"
          size="sm"
          onClose={() => setPreview(undefined)}
          footer={
            <>
              <Button onClick={() => setPreview(undefined)}>Abbrechen</Button>
              <Button
                variant="primary"
                loading={importing.busy}
                onClick={() => {
                  if (importing.busy) return;
                  void importing.run(async () => {
                    await api('/imports', 'POST', { token: preview.token, confirm: true });
                    setPreview(undefined);
                    await refresh();
                    toast(
                      liquids
                        ? `Import abgeschlossen: ${plural(liquids, 'Liquid', 'Liquids')} übernommen`
                        : 'Import abgeschlossen',
                    );
                  });
                }}
              >
                {liquids ? `${plural(liquids, 'Liquid', 'Liquids')} importieren` : 'Importieren'}
              </Button>
            </>
          }
        >
          <div className="stack-4">
            <p className="section-text import-preview__file">{preview.name}</p>
            <dl className="facts">
              <div className="facts__item">
                <dt>Liquids</dt>
                <dd className="num">{preview.counts.liquids}</dd>
              </div>
              <div className="facts__item">
                <dt>Felder</dt>
                <dd className="num">{preview.counts.fields}</dd>
              </div>
              <div className="facts__item">
                <dt>Bilder</dt>
                <dd className="num">{preview.counts.media}</dd>
              </div>
            </dl>
            {preview.warnings?.length > 0 && (
              <Notice tone="warning" title="Hinweise zur Datei">
                <ul className="import-preview__warnings">
                  {preview.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </Notice>
            )}
            <Notice tone="neutral">
              Felder und Tags kommen als eigene hinzu, auch bei gleichem Namen. Vorhandene
              Liquids bleiben unverändert.
            </Notice>
            <ErrorMessage error={importing.error} />
          </div>
        </Dialog>
      )}
    </div>
  );
}
