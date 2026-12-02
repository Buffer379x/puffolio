import { useState } from 'react';
import { api } from '../../app/api';
import { useAction } from '../../app/state';
import type { SavedView } from '../../app/types';
import { ErrorMessage } from '../../components/ui';
import { Button, Field, Input } from '../../ui/controls';
import { Icon } from '../../ui/icons';
import { Dialog, Menu, useToast } from '../../ui/overlays';
import { sameView, viewOf, type ViewState } from './viewState';

/**
 * Saved views as tabs above the toolbar, for the administrator. "Alle" is the collection
 * without search and filters; the menu saves the current search, renames or deletes the
 * current view, and a deleted view comes back with "Rückgängig".
 */
export function SavedViews({
  views,
  state,
  narrowed,
  href,
  onApply,
  onChanged,
}: {
  views: SavedView[];
  state: ViewState;
  narrowed: boolean;
  /** The address of a view, undefined for "Alle". */
  href: (view?: SavedView) => string;
  onApply: (view?: SavedView) => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const a = useAction();
  const [dialog, setDialog] = useState<'save' | 'rename'>();
  const active = views.find((v) => sameView(v, state));
  const plain = !narrowed && state.sort === 'createdAt' && state.direction === 'desc';
  const remove = (v: SavedView) =>
    void a.run(async () => {
      await api('/saved-views/' + v.id, 'DELETE', { version: v.version });
      onChanged();
      toast({
        message: `Ansicht „${v.name}“ gelöscht`,
        action: {
          label: 'Rückgängig',
          run: () =>
            void api('/saved-views', 'POST', { name: v.name, ...viewOf(v) }).then(onChanged, (e) =>
              toast({ message: e instanceof Error ? e.message : 'Wiederherstellen fehlgeschlagen.', tone: 'error' }),
            ),
        },
      });
    });
  return (
    <div className="views-row">
      <nav className="tabs views-tabs" aria-label="Gespeicherte Ansichten">
        <a
          href={href()}
          aria-current={!narrowed && !active ? 'page' : undefined}
          onClick={(e) => {
            e.preventDefault();
            onApply();
          }}
        >
          Alle
        </a>
        {views.map((v) => (
          <a
            key={v.id}
            href={href(v)}
            aria-current={active?.id === v.id ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              onApply(v);
            }}
          >
            {v.name}
          </a>
        ))}
      </nav>
      <Menu
        label="Ansichten verwalten"
        items={[
          {
            label: 'Aktuelle Suche als Ansicht speichern',
            icon: 'bookmark',
            disabled: plain || !!active || views.length >= 100,
            onSelect: () => setDialog('save'),
          },
          ...(active
            ? [
                {
                  label: `„${active.name}“ umbenennen`,
                  icon: 'edit',
                  onSelect: () => setDialog('rename'),
                },
                {
                  label: `„${active.name}“ löschen`,
                  icon: 'trash',
                  danger: true,
                  onSelect: () => remove(active),
                },
              ]
            : []),
        ]}
        trigger={(p) => (
          <button
            {...p}
            type="button"
            className="btn btn--ghost btn--icon btn--sm"
            aria-label="Ansichten verwalten"
            data-tip="Ansichten verwalten"
          >
            <Icon name="more" size="sm" />
          </button>
        )}
      />
      {a.error && !dialog ? (
        <div className="views-row__error">
          <ErrorMessage error={a.error} />
        </div>
      ) : null}
      {dialog && (
        <SaveViewDialog
          initial={dialog === 'rename' ? active?.name ?? '' : ''}
          rename={dialog === 'rename'}
          onClose={() => setDialog(undefined)}
          onSave={async (name) => {
            if (dialog === 'rename' && active) {
              await api('/saved-views/' + active.id, 'PATCH', { ...active, name });
              toast('Ansicht umbenannt');
            } else {
              await api('/saved-views', 'POST', { name, ...viewOf(state) });
              toast(`Ansicht „${name}“ gespeichert`);
            }
            onChanged();
            setDialog(undefined);
          }}
        />
      )}
    </div>
  );
}

function SaveViewDialog({
  initial,
  rename,
  onClose,
  onSave,
}: {
  initial: string;
  rename: boolean;
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string>();
  const a = useAction();
  const submit = () =>
    name.trim() ? void a.run(() => onSave(name.trim())) : setError('Namen eingeben.');
  return (
    <Dialog
      title={rename ? 'Ansicht umbenennen' : 'Ansicht speichern'}
      size="sm"
      onClose={onClose}
      initialFocus="input"
      footer={
        <>
          <Button onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" loading={a.busy} onClick={submit}>
            {rename ? 'Umbenennen' : 'Speichern'}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Name der Ansicht" error={error} hint="Speichert Suche, Filter und Sortierung.">
          {(b) => (
            <Input
              {...b}
              value={name}
              maxLength={100}
              onChange={(e) => {
                setName(e.target.value);
                setError(undefined);
              }}
            />
          )}
        </Field>
      </form>
      <ErrorMessage error={a.error} />
    </Dialog>
  );
}
