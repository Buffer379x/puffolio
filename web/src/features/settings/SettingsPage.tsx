import { useEffect, useRef } from 'react';
import { api } from '../../app/api';
import { useApp, useLoad } from '../../app/state';
import type { Liquid, Page } from '../../app/types';
import { Button } from '../../ui/controls';
import { Empty, PageHeader } from '../../ui/display';
import { Icon } from '../../ui/icons';
import { FieldsSettings } from '../fields/FieldsSettings';
import { BackupSettings } from './BackupSettings';
import { DataSettings } from './DataSettings';
import { ProfileSettings } from './ProfileSettings';
import { RolesSettings } from './RolesSettings';
import { HeadingLevel } from './headingLevel';
import { readSection, SECTION_GROUPS, SECTIONS, sectionUrl, type Section } from './sections';
import { ShelfSettings } from './ShelfSettings';
import { SystemSettings } from './SystemSettings';
import { TagsSettings } from './TagsSettings';
import { TrashSettings } from './TrashSettings';
import { useMediaQuery } from './useMediaQuery';

/** Below 900 px the navigation is a page of its own and each section another page. */
const PHONE = '(max-width: 899px)';

export function SettingsPage({ query }: { query: string }) {
  const { navigate } = useApp();
  const phone = useMediaQuery(PHONE);
  const { section, unknown, canonical } = readSection(query);
  const shown: Section | undefined = section ?? (phone || unknown ? undefined : SECTIONS[0]);
  const trash = useLoad(
    (s) => api<Page<Liquid>>('/liquids?trash=true&page=1&pageSize=1', 'GET', undefined, s),
    [],
  );
  const trashCount = trash.data?.total ?? 0;
  // A 0.4.1 bookmark (?section=data) lands on its section and shows today's address.
  useEffect(() => {
    if (canonical) navigate(canonical, { replace: true });
  }, [canonical]);
  useEffect(() => {
    // One frame later than the shell, which names the page "Einstellungen" on arrival.
    const frame = requestAnimationFrame(() => {
      document.title = (shown ? shown.label + ' – ' : '') + 'Einstellungen – Puffolio';
    });
    return () => cancelAnimationFrame(frame);
  }, [shown?.id]);
  // On a phone the link that was used disappears with its page: focus goes to the new
  // heading, and back on the index to the section that was open.
  const previous = useRef(shown?.id);
  useEffect(() => {
    const before = previous.current;
    previous.current = shown?.id;
    if (before === shown?.id) return;
    const frame = requestAnimationFrame(() => {
      const lost = !document.activeElement || document.activeElement === document.body;
      if (!lost) return;
      const back =
        !shown && before ? document.querySelector<HTMLElement>(`[data-section="${before}"]`) : null;
      (back ?? document.querySelector<HTMLElement>('main h1[tabindex]'))?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [shown?.id]);

  const go = (url: string) => navigate(url);
  if (unknown)
    return (
      <div className="settings">
        <PageHeader title="Einstellungen" />
        <div className="panel">
          <Empty
            title="Diesen Bereich gibt es nicht"
            icon="settings"
            actions={<Button onClick={() => go('/settings')}>Zu den Einstellungen</Button>}
          >
            Vielleicht ist der Link veraltet. Alle Bereiche stehen in den Einstellungen.
          </Empty>
        </div>
      </div>
    );

  const nav = (
    <nav className="settings-nav" aria-label="Einstellungen">
      {SECTION_GROUPS.map((g) => (
        <div key={g.group} className="settings-nav__group">
          <p className="settings-nav__heading">{g.group}</p>
          {g.items.map((it) => (
            <a
              key={it.id}
              href={sectionUrl(it.id)}
              data-section={it.id}
              className="settings-nav__link"
              aria-current={shown?.id === it.id ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                go(sectionUrl(it.id));
              }}
            >
              <Icon name={it.icon} size="sm" />
              <span className="settings-nav__text">
                <span>{it.label}</span>
                {phone && <span className="settings-nav__desc">{it.text}</span>}
              </span>
              {it.id === 'trash' && trashCount > 0 && (
                <span className="settings-nav__count num">
                  {trashCount}
                  <span className="visually-hidden">{trashCount === 1 ? ' Liquid' : ' Liquids'}</span>
                </span>
              )}
              {phone && <Icon name="chevronRight" size="sm" />}
            </a>
          ))}
        </div>
      ))}
    </nav>
  );

  if (!shown)
    return (
      <div className="settings settings--index">
        <PageHeader title="Einstellungen" />
        {nav}
      </div>
    );

  return (
    <div className="settings">
      {phone ? (
        <a
          className="back-link"
          href="/settings"
          onClick={(e) => {
            e.preventDefault();
            go('/settings');
          }}
        >
          <Icon name="chevronLeft" size="sm" />
          Einstellungen
        </a>
      ) : (
        <PageHeader title="Einstellungen" />
      )}
      <div className="settings__layout">
        {!phone && nav}
        <div className={'settings__content settings__content--' + shown.id}>
          <header className="settings__head">
            {phone ? (
              <h1 className="settings__title label-type" tabIndex={-1}>
                {shown.label}
              </h1>
            ) : (
              <h2 className="settings__title">{shown.label}</h2>
            )}
            <p className="section-text">{shown.text}</p>
          </header>
          <HeadingLevel value={phone ? 2 : 3}>
            <SectionBody key={shown.id} id={shown.id} onTrashChange={trash.reload} />
          </HeadingLevel>
        </div>
      </div>
    </div>
  );
}

function SectionBody({ id, onTrashChange }: { id: Section['id']; onTrashChange: () => void }) {
  switch (id) {
    case 'fields':
      return <FieldsSettings />;
    case 'tags':
      return <TagsSettings />;
    case 'shelf':
      return <ShelfSettings />;
    case 'roles':
      return <RolesSettings />;
    case 'profile':
      return <ProfileSettings />;
    case 'export':
      return <DataSettings />;
    case 'trash':
      return <TrashSettings onChange={onTrashChange} />;
    case 'backup':
      return <BackupSettings />;
    case 'system':
      return <SystemSettings />;
  }
}
