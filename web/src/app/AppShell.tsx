import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from './api';
import { useAction, useApp, useCanEdit } from './state';
import type { Liquid, Page, Preferences } from './types';
import { Button } from '../ui/controls';
import { LiquidImage } from '../ui/display';
import { MOD } from '../ui/focus';
import { Icon } from '../ui/icons';
import { Dialog, Menu, TooltipLayer, useToast, type MenuItem } from '../ui/overlays';
import { useMedia } from '../ui/useMedia';
import { ErrorMessage } from '../components/ui';

/** URLs stay as in 0.4; only the labels changed. */
export const NAV = [
  { path: '/dashboard', label: 'Übersicht', short: 'Übersicht', icon: 'overview' },
  { path: '/liquids', label: 'Sammlung', short: 'Sammlung', icon: 'collection' },
  { path: '/tools/nicotine', label: 'Nikotinrechner', short: 'Rechner', icon: 'calculator' },
  { path: '/settings', label: 'Einstellungen', short: 'Einstellungen', icon: 'settings' },
];

/** The start page per role: Übersicht for the admin, Sammlung for visitors. */
export const startPage = (canEdit: boolean) => (canEdit ? '/dashboard' : '/liquids');

const THEMES: { value: Preferences['theme']; label: string; icon: string }[] = [
  { value: 'light', label: 'Hell', icon: 'sun' },
  { value: 'dark', label: 'Dunkel', icon: 'moon' },
  { value: 'system', label: 'Wie System', icon: 'monitor' },
];

const TITLES: [string, string][] = [
  ['/dashboard', 'Übersicht'],
  ['/liquids', 'Sammlung'],
  ['/tools/nicotine', 'Nikotinrechner'],
  ['/tools', 'Werkzeuge'],
  ['/settings', 'Einstellungen'],
];
export function pageTitle(path: string) {
  if (path === '/') return 'Übersicht';
  return TITLES.find(([p]) => path === p)?.[1] ?? 'Seite nicht gefunden';
}

type Run = (fn: () => Promise<void>) => Promise<void>;

/** Logo with light and dark variants; the compact mark is for the rail and the phone bar. */
function Brand({ compact }: { compact?: boolean }) {
  const { navigate } = useApp();
  const canEdit = useCanEdit();
  const start = startPage(canEdit);
  return (
    <a
      className="brand"
      href={start}
      aria-label={'Puffolio, ' + (canEdit ? 'Übersicht' : 'Sammlung')}
      onClick={(e) => {
        e.preventDefault();
        navigate(start);
      }}
    >
      {compact ? (
        <>
          <img className="brand__light" src="/brand/mark.svg" alt="" width="30" height="30" />
          <img className="brand__dark" src="/brand/mark-dark.svg" alt="" width="30" height="30" />
        </>
      ) : (
        <>
          <img className="brand__light" src="/brand/logo.svg" alt="" height="28" />
          <img className="brand__dark" src="/brand/logo-dark.svg" alt="" height="28" />
        </>
      )}
    </a>
  );
}

function useThemeItems(run: Run): MenuItem[] {
  const { preferences, savePreferences } = useApp();
  return THEMES.map((t) => ({
    label: t.label,
    icon: t.icon,
    checked: preferences.theme === t.value,
    onSelect: () => void run(() => savePreferences({ theme: t.value })),
  }));
}

function AccountMenu({ run }: { run: Run }) {
  const { me, navigate, logout } = useApp();
  const toast = useToast();
  const themeItems = useThemeItems(run);
  return (
    <Menu
      label="Konto"
      items={[
        { label: me.user.displayName + ', Administrator', heading: true },
        {
          label: 'Profil und Passwort',
          icon: 'user',
          onSelect: () => navigate('/settings?section=profile'),
        },
        { separator: true, label: '' },
        { label: 'Erscheinungsbild', heading: true },
        ...themeItems,
        { separator: true, label: '' },
        {
          label: 'Abmelden',
          icon: 'logout',
          onSelect: () =>
            void run(async () => {
              if (await logout()) toast('Abgemeldet. Die Sammlung bleibt für alle lesbar.');
            }),
        },
      ]}
      trigger={(p) => (
        <button
          {...p}
          type="button"
          className="account-btn"
          aria-label={`Konto: ${me.user.displayName}`}
          data-tip="Konto und Erscheinungsbild"
        >
          <span className="avatar" aria-hidden="true">
            {me.user.displayName.slice(0, 2).toLocaleUpperCase('de')}
          </span>
          <Icon name="chevronDown" size="sm" />
        </button>
      )}
    />
  );
}

function ThemeMenu({ run }: { run: Run }) {
  const { preferences } = useApp();
  const items = useThemeItems(run);
  const icon = THEMES.find((t) => t.value === preferences.theme)?.icon ?? 'monitor';
  return (
    <Menu
      label="Erscheinungsbild"
      items={[{ label: 'Erscheinungsbild', heading: true }, ...items]}
      trigger={(p) => (
        <button
          {...p}
          type="button"
          className="btn btn--ghost btn--icon"
          aria-label="Erscheinungsbild"
          data-tip="Erscheinungsbild"
        >
          <Icon name={icon} />
        </button>
      )}
    />
  );
}

/** Ctrl/⌘ K: jump to a liquid or a page without leaving the keyboard. */
function QuickSearch({ onClose }: { onClose: () => void }) {
  const { navigate, fields, preferences } = useApp();
  const canEdit = useCanEdit();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [found, setFound] = useState<Liquid[]>([]);
  const [failed, setFailed] = useState(false);
  const term = q.trim();
  useEffect(() => {
    const c = new AbortController();
    const query = new URLSearchParams({
      search: term,
      sort: term ? 'name' : 'createdAt',
      direction: term ? 'asc' : 'desc',
      page: '1',
      pageSize: '6',
    });
    const t = setTimeout(
      () => {
        api<Page<Liquid>>('/liquids?' + query, 'GET', undefined, c.signal)
          .then((r) => {
            setFound(r.items || []);
            setFailed(false);
          })
          .catch((e) => {
            if (e.name !== 'AbortError') setFailed(true);
          });
      },
      term ? 150 : 0,
    );
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [term]);
  // The second line shows the first text field the cards show, usually the maker.
  const sub = fields.find(
    (f) => f.type === 'text' && !f.archived && preferences.gridFields.includes(f.id),
  );
  const pages = [
    { label: 'Übersicht', icon: 'overview', go: () => navigate('/dashboard') },
    { label: 'Sammlung', icon: 'collection', go: () => navigate('/liquids') },
    { label: 'Nikotinrechner', icon: 'calculator', go: () => navigate('/tools/nicotine') },
    ...(canEdit
      ? [
          { label: 'Liquid hinzufügen', icon: 'plus', go: () => navigate('/liquids?new=1') },
          {
            label: 'Einstellungen: Felder',
            icon: 'fields',
            go: () => navigate('/settings?section=fields'),
          },
          { label: 'Einstellungen: Tags', icon: 'tag', go: () => navigate('/settings?section=tags') },
          { label: 'Papierkorb', icon: 'trash', go: () => navigate('/settings?section=trash') },
        ]
      : []),
  ];
  const lower = term.toLocaleLowerCase('de');
  const cmds = pages.filter((p) => !lower || p.label.toLocaleLowerCase('de').includes(lower));
  const all = [
    ...found.map((l) => ({
      key: l.id,
      go: () => navigate('/liquids?liquid=' + encodeURIComponent(l.id)),
    })),
    ...cmds.map((c) => ({ key: c.label, go: c.go })),
  ];
  const pick = (i: number) => {
    const target = all[i];
    if (!target) return;
    onClose();
    target.go();
  };
  return (
    <Dialog title="Suchen" onClose={onClose} size="md" className="quick-search" initialFocus="input">
      <label className="input-affix">
        <Icon name="search" size="sm" />
        <input
          className="input"
          type="search"
          placeholder="Liquid, Hersteller oder Seite"
          aria-label="Liquid, Hersteller oder Seite suchen"
          value={q}
          maxLength={1000}
          role="combobox"
          aria-expanded="true"
          aria-controls="quick-results"
          aria-autocomplete="list"
          aria-activedescendant={all[active] ? 'qs-' + active : undefined}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setActive((v) => Math.min(all.length - 1, v + 1));
            else if (e.key === 'ArrowUp') setActive((v) => Math.max(0, v - 1));
            else if (e.key === 'Enter') pick(active);
            else return;
            e.preventDefault();
          }}
        />
      </label>
      <div id="quick-results" role="listbox" aria-label="Treffer" className="quick-search__list">
        {found.length > 0 && <p className="quick-search__group">Liquids</p>}
        {found.map((l, i) => (
          <div
            key={l.id}
            id={'qs-' + i}
            role="option"
            aria-selected={active === i}
            className="quick-search__item"
            onPointerEnter={() => setActive(i)}
            onClick={() => pick(i)}
          >
            <LiquidImage liquid={l} size="sm" />
            <span className="quick-search__name">{l.name}</span>
            {sub && <span className="muted">{String(l.values[sub.id]?.value ?? '')}</span>}
          </div>
        ))}
        {cmds.length > 0 && <p className="quick-search__group">Seiten und Aktionen</p>}
        {cmds.map((c, j) => {
          const i = found.length + j;
          return (
            <div
              key={c.label}
              id={'qs-' + i}
              role="option"
              aria-selected={active === i}
              className="quick-search__item"
              onPointerEnter={() => setActive(i)}
              onClick={() => pick(i)}
            >
              <span className="quick-search__icon">
                <Icon name={c.icon} size="sm" />
              </span>
              <span className="quick-search__name">{c.label}</span>
            </div>
          );
        })}
        {failed && <p className="quick-search__none">Liquids konnten nicht geladen werden.</p>}
        {!all.length && !failed && (
          <p className="quick-search__none">Nichts gefunden. Anderen Begriff versuchen.</p>
        )}
      </div>
    </Dialog>
  );
}

export function AppShell({ path, children }: { path: string; children: ReactNode }) {
  const { navigate } = useApp();
  const canEdit = useCanEdit();
  const a = useAction();
  const [searchOpen, setSearchOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  // 900–1279 px: the sidebar becomes an icon rail so tables keep their columns.
  const rail = useMedia('(min-width: 900px) and (max-width: 1279px)');
  useEffect(() => {
    document.title = pageTitle(path) + ' – Puffolio';
  }, [path]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // Ctrl/⌘ K only: a one-character shortcut collides with speech input (WCAG 2.1.4).
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && !e.altKey) {
        if (document.querySelector('dialog[open]')) return;
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  // The first entry is the role's start page; visitors see no settings.
  const items = canEdit ? NAV : [NAV[1], NAV[0], NAV[2]];
  const isActive = (p: string) =>
    p === '/dashboard'
      ? path === '/dashboard' || path === '/'
      : p === '/tools/nicotine'
        ? path.startsWith('/tools')
        : path.startsWith(p);
  const link = (n: (typeof NAV)[number], cls: string, short = false) => (
    <a
      key={n.path}
      className={cls}
      href={n.path}
      aria-current={isActive(n.path) ? 'page' : undefined}
      data-tip={cls === 'side-link' && rail ? n.label : undefined}
      data-tip-side={cls === 'side-link' && rail ? 'right' : undefined}
      onClick={(e) => {
        e.preventDefault();
        navigate(n.path);
      }}
    >
      {short ? (
        <span className="tabbar__icon">
          <Icon name={n.icon} />
        </span>
      ) : (
        <Icon name={n.icon} />
      )}
      <span>{short ? n.short : n.label}</span>
    </a>
  );
  const onStart = path === '/dashboard' || path === '/' || path === '/liquids';
  return (
    <div className="app app--side">
      <a
        href="#main"
        className="skip-link"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        Zum Inhalt
      </a>
      <div className="sidebar">
        <nav className="sidebar__inner" aria-label="Hauptnavigation">
          <span className="sidebar__logo">
            <Brand />
          </span>
          <span className="sidebar__mark">
            <Brand compact />
          </span>
          <div className="sidebar__nav">{items.map((n) => link(n, 'side-link'))}</div>
        </nav>
      </div>
      <div className="app__body">
        <header className="topbar">
          <div className="topbar__inner">
            <span className="topbar__mobile-brand">
              <Brand compact />
            </span>
            <div className="topbar__actions">
              <button
                type="button"
                className={'search-trigger ' + (path === '/liquids' ? 'hide-compact' : '')}
                onClick={() => setSearchOpen(true)}
                aria-label="Suchen"
                aria-keyshortcuts="Control+K Meta+K"
              >
                <Icon name="search" size="sm" />
                <span className="search-trigger__text">Suchen</span>
                <kbd className="kbd search-trigger__kbd">{MOD} K</kbd>
              </button>
              {canEdit ? (
                <>
                  {onStart && (
                    <Button
                      variant="primary"
                      size="sm"
                      icon="plus"
                      className="topbar__add"
                      aria-label="Liquid hinzufügen"
                      onClick={() => {
                        // On the collection, keep its search, filters and page behind the form.
                        const q = new URLSearchParams(path === '/liquids' ? location.search : '');
                        q.set('new', '1');
                        navigate('/liquids?' + q);
                      }}
                    >
                      <span className="topbar__add-text">Liquid</span>
                    </Button>
                  )}
                  <AccountMenu run={a.run} />
                </>
              ) : (
                <>
                  <ThemeMenu run={a.run} />
                  <Button variant="ghost" size="sm" icon="login" onClick={() => navigate('/login')}>
                    Anmelden
                  </Button>
                </>
              )}
            </div>
          </div>
          {a.error ? (
            <div className="topbar__error">
              <ErrorMessage error={a.error} />
            </div>
          ) : null}
        </header>
        <main id="main" ref={main} tabIndex={-1} className="main">
          {children}
        </main>
      </div>
      <nav className="tabbar" aria-label="Hauptnavigation">
        {items.map((n) => link(n, 'tabbar__link', true))}
      </nav>
      {searchOpen && <QuickSearch onClose={() => setSearchOpen(false)} />}
      <TooltipLayer />
    </div>
  );
}
