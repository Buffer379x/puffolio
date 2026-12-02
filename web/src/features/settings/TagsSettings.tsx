import { useEffect, useState, type CSSProperties } from 'react';
import { api, download } from '../../app/api';
import { useApp, useAction, useLoad } from '../../app/state';
import { invalidateTags } from '../../app/tagEvents';
import type { Field, Tag, TagUsage } from '../../app/types';
import { TagDialog } from '../../components/FieldInput';
import { paletteColor } from '../../components/PalettePicker';
import { ErrorMessage } from '../../components/ui';
import { Button, Field as FormField, IconButton, Select } from '../../ui/controls';
import { Empty, Panel, Skeleton } from '../../ui/display';
import { focusLater, neighbour } from '../../ui/focus';
import { Confirm, useToast } from '../../ui/overlays';
import { saveBlob } from '../fields/values';
import { useHeadingLevel } from './headingLevel';

/** What deleting a tag takes with it, in numbers; parts that do not apply are left out. */
export function TagUsageWarning({ usage, field }: { usage: TagUsage; field?: Field }) {
  const { liquids, trashed, isDefault, widgets, views, orphaned } = usage;
  const irreversible = 'Das lässt sich nicht rückgängig machen.';
  return (
    <>
      {liquids ? (
        <p>
          Dieser Tag ist {liquids} {liquids === 1 ? 'Liquid' : 'Liquids'} zugeordnet
          {trashed ? `, davon ${trashed} im Papierkorb` : ''}. Er wird dort entfernt. {irreversible}
        </p>
      ) : (
        <p>Er ist keinem Liquid zugeordnet. {irreversible}</p>
      )}
      {!!orphaned && (
        <p>
          „{field?.label}“ ist ein Pflichtfeld: {orphaned === 1 ? '1 Liquid hätte' : `${orphaned} Liquids hätten`}{' '}
          danach keinen Tag mehr. Die Pflicht gilt dann nur noch für neu angelegte Liquids.
        </p>
      )}
      {isDefault && <p>Der Tag ist Standardwert dieses Felds. Neue Liquids erhalten ihn nicht mehr.</p>}
      {!!widgets && (
        <p>
          {widgets === 1 ? '1 Widget der Übersicht filtert' : `${widgets} Widgets der Übersicht filtern`}{' '}
          nach diesem Tag. Der Filter wird entfernt.
        </p>
      )}
      {!!views && (
        <p>
          {views === 1 ? '1 gespeicherte Ansicht filtert' : `${views} gespeicherte Ansichten filtern`}{' '}
          nach diesem Tag. Der Filter wird entfernt.
        </p>
      )}
    </>
  );
}

const tagSel = (id: string) => `[data-tag="${CSS.escape(id)}"] .tag-row__delete`;

/** The link to the collection, filtered by this tag. */
export const tagFilterUrl = (fieldId: string, tagId: string) =>
  '/liquids?filters=' +
  encodeURIComponent(JSON.stringify({ fieldId, operator: 'any', value: [tagId] }));

/**
 * Usage of every tag, for the count beside it. One request per tag (the API has no list with
 * counts); the active liquids are those not in the trash.
 */
function useUsage(fieldId: string, tags: Tag[] | undefined) {
  const [usage, setUsage] = useState<Record<string, TagUsage>>({});
  const key = tags?.map((t) => t.id + ':' + t.version).join() ?? '';
  useEffect(() => {
    if (!tags?.length) return;
    const c = new AbortController();
    let active = true;
    void Promise.all(
      tags.map((t) =>
        api<TagUsage>(`/fields/${fieldId}/tags/${t.id}/usage`, 'GET', undefined, c.signal).then(
          (u) => [t.id, u] as const,
          () => null,
        ),
      ),
    ).then((list) => {
      if (active)
        setUsage(Object.fromEntries(list.filter((x): x is readonly [string, TagUsage] => !!x)));
    });
    return () => {
      active = false;
      c.abort();
    };
  }, [fieldId, key]);
  return usage;
}

export function TagsSettings() {
  const level = useHeadingLevel();
  const { fields, refresh, navigate } = useApp();
  const toast = useToast();
  const tagFields = fields.filter((f) => f.type === 'tags' && !f.archived);
  const [fieldId, setFieldId] = useState(tagFields[0]?.id || '');
  const field = tagFields.find((f) => f.id === fieldId);
  const [editing, setEditing] = useState<{ tag?: Tag }>();
  const [deletion, setDeletion] = useState<{ tag: Tag; usage: TagUsage }>();
  const a = useAction();
  const load = useLoad(
    (s) =>
      fieldId
        ? api<{ items: Tag[] }>('/fields/' + fieldId + '/tags', 'GET', undefined, s)
        : Promise.resolve({ items: [] as Tag[] }),
    [fieldId],
  );
  const tags = load.data?.items;
  const usage = useUsage(fieldId, tags);
  const path = (t: Tag) => '/fields/' + fieldId + '/tags/' + t.id;
  const remove = (t: Tag) =>
    void a.run(async () => {
      const next = neighbour(tags || [], [t.id]);
      await api(path(t), 'DELETE', { version: t.version, confirm: true });
      invalidateTags();
      // The field's default value may have changed with it.
      await refresh();
      setDeletion(undefined);
      toast(`Tag „${t.name}“ gelöscht`);
      load.reload();
      focusLater([next && tagSel(next), '.tags-settings .panel__actions .btn']);
    });
  if (!tagFields.length)
    return (
      <div className="panel">
        <Empty
          title="Noch kein Tagfeld"
          icon="tag"
          actions={<Button onClick={() => navigate('/settings?section=fields')}>Zu den Feldern</Button>}
        >
          Tags gehören zu einem Feld vom Typ „Tags“. Erst ein solches Feld anlegen.
        </Empty>
      </div>
    );
  const count = tags?.length ?? 0;
  return (
    <div className="stack-4 tags-settings">
      {tagFields.length > 1 && (
        <FormField label="Tagfeld" className="tags-settings__field">
          {(b) => (
            <Select {...b} value={fieldId} onChange={(e) => setFieldId(e.target.value)}>
              {tagFields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      )}
      <Panel
        title="Alle Tags"
        headingLevel={level}
        subtitle={tags ? `${count} ${count === 1 ? 'Tag' : 'Tags'} im Feld „${field?.label}“` : undefined}
        actions={
          <Button variant="primary" icon="plus" onClick={() => setEditing({})}>
            Tag anlegen
          </Button>
        }
        flush
      >
        <div className="tags-settings__notice">
          <ErrorMessage error={load.error || (deletion ? undefined : a.error)} />
        </div>
        {load.loading && !tags ? (
          <div className="tag-rows" aria-busy="true">
            <p className="visually-hidden" role="status">
              Tags werden geladen
            </p>
            {[0, 1, 2].map((i) => (
              <div key={i} className="tag-row">
                <Skeleton w={160} h={14} />
              </div>
            ))}
          </div>
        ) : count ? (
          <ul className="tag-rows" aria-label="Tags">
            {tags!.map((t) => {
              const u = usage[t.id];
              const active = u ? u.liquids - u.trashed : undefined;
              return (
                <li key={t.id} className="tag-row" data-tag={t.id}>
                  <span
                    className="tag-row__swatch"
                    style={{ '--swatch': paletteColor(t.paletteId) } as CSSProperties}
                    aria-hidden="true"
                  />
                  <span className="tag-row__name">{t.name}</span>
                  {active !== undefined && (
                    <a
                      className="tag-row__uses num"
                      href={tagFilterUrl(fieldId, t.id)}
                      aria-label={`${t.name}: ${active} ${active === 1 ? 'Liquid' : 'Liquids'} in der Sammlung zeigen`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(tagFilterUrl(fieldId, t.id));
                      }}
                    >
                      {active} {active === 1 ? 'Liquid' : 'Liquids'}
                    </a>
                  )}
                  <span className="tag-row__actions">
                    <IconButton
                      size="sm"
                      icon="edit"
                      label={`${t.name} bearbeiten`}
                      onClick={() => setEditing({ tag: t })}
                    />
                    <IconButton
                      size="sm"
                      icon="trash"
                      className="tag-row__delete"
                      label={`${t.name} löschen`}
                      onClick={() => {
                        // Not disabled while busy: that would drop the focus the dialog returns to.
                        if (a.busy) return;
                        void a.run(async () => {
                          setDeletion({ tag: t, usage: await api<TagUsage>(path(t) + '/usage') });
                        });
                      }}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          !load.error && (
            <Empty
              compact
              title="Noch keine Tags"
              icon="tag"
              actions={<Button onClick={() => setEditing({})}>Tag anlegen</Button>}
            >
              Tags beschreiben Geschmacksrichtungen und dienen als Schnellfilter.
            </Empty>
          )
        )}
      </Panel>
      {editing && (
        <TagDialog
          tag={editing.tag}
          fieldId={fieldId}
          onClose={() => setEditing(undefined)}
          onSaved={(saved) => {
            setEditing(undefined);
            toast(editing.tag ? 'Tag gespeichert' : `Tag „${saved.name}“ angelegt`);
            load.reload();
          }}
        />
      )}
      {deletion && (
        <Confirm
          title={`Tag „${deletion.tag.name}“ löschen?`}
          action="Tag löschen"
          danger
          busy={a.busy}
          onCancel={() => {
            setDeletion(undefined);
            a.setError(undefined);
            // After a conflict the next attempt needs the tag as it is now.
            load.reload();
          }}
          onConfirm={() => {
            if (!a.busy) remove(deletion.tag);
          }}
        >
          <div className="stack-3">
            <TagUsageWarning usage={deletion.usage} field={field} />
            {!!deletion.usage.liquids && (
              <div>
                <Button
                  icon="download"
                  onClick={() =>
                    void a.run(async () =>
                      saveBlob(await download('/exports', {}), 'puffolio-sammlung.zip'),
                    )
                  }
                >
                  Vorher Sammlung exportieren
                </Button>
              </div>
            )}
            <ErrorMessage error={a.error} />
          </div>
        </Confirm>
      )}
    </div>
  );
}
