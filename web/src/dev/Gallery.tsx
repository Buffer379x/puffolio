/**
 * Component gallery: every building block of the design system with its states, on fixed
 * sample data. Development only: main.tsx loads it at /dev/galerie when Vite serves the app
 * (import.meta.env.DEV), so it never reaches the shipped bundle. See docs/DESIGN_SYSTEM.md.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { AppContext, Theme, VISITOR } from '../app/state';
import type { Field, Liquid, Preferences, Tag as TagT } from '../app/types';
import { palette, paletteColor } from '../components/PalettePicker';
import { cardLayout } from '../features/liquids/cardLayout';
import { LiquidCard } from '../features/liquids/LiquidCard';
import { LiquidTable } from '../features/liquids/LiquidTable';
import { BarList, Columns, Donut, StackBar } from '../ui/charts';
import {
  Button,
  Checkbox,
  Field as FormField,
  IconButton,
  Input,
  Radio,
  SearchField,
  Segmented,
  Select,
  Switch,
  Tabs,
  Textarea,
  UnitInput,
} from '../ui/controls';
import {
  Badge,
  Empty,
  LiquidImage,
  Notice,
  PageHeader,
  Pagination,
  PaletteGrid,
  Panel,
  RatingInput,
  ShelfMeter,
  Skeleton,
  Stars,
  Tag,
} from '../ui/display';
import { MOD } from '../ui/focus';
import { SHELF_STEPS } from '../ui/format';
import { Icon, iconNames } from '../ui/icons';
import { Confirm, Dialog, Menu, ToastProvider, TooltipLayer, useToast } from '../ui/overlays';
import '../styles/pages/gallery.css';

/* ---------- Fixed sample data (no server) ---------- */

const visible = { form: true, detail: true, list: true, grid: true };
const field = (id: string, label: string, type: Field['type'], position: number, config: Field['config'] = {}): Field => ({
  id,
  label,
  type,
  position,
  version: 1,
  required: false,
  archived: false,
  visibility: visible,
  config,
});
const FIELDS: Field[] = [
  field('f-image', 'Bild', 'image', 1),
  field('f-maker', 'Hersteller', 'text', 2),
  field('f-rating', 'Bewertung', 'rating', 3, { stars: 5 }),
  field('f-nic', 'Nikotin', 'number', 4, { scale: 1, unit: 'mg/ml' }),
  field('f-tags', 'Tags', 'tags', 5),
  field('f-status', 'Status', 'select', 6, {
    options: [
      { id: 'inuse', label: 'In Gebrauch' },
      { id: 'stock', label: 'Vorrat' },
      { id: 'empty', label: 'Aufgebraucht' },
    ],
  }),
  field('f-bought', 'Kaufdatum', 'date', 7),
  field('f-color', 'Farbe', 'color', 8),
];
const PREFERENCES: Preferences = {
  version: 1,
  theme: 'system',
  timezone: 'Europe/Berlin',
  view: 'grid',
  images: true,
  gridFields: FIELDS.map((f) => f.id),
  listFields: ['f-maker', 'f-rating', 'f-nic', 'f-tags', 'f-status'],
  roles: { image: 'f-image', rating: 'f-rating', color: 'f-color', purchase: 'f-bought', status: 'f-status' },
  shelfLifeMonths: 24,
  consumedOption: 'empty',
};
const tag = (id: string, name: string, paletteId: string): TagT => ({ id, fieldId: 'f-tags', name, paletteId, version: 1 });
const TAGS: TagT[] = [
  tag('t-frucht', 'Frucht', 'apricot'),
  tag('t-beere', 'Beere', 'raspberry'),
  tag('t-menthol', 'Menthol', 'ice'),
  tag('t-tabak', 'Tabak', 'sand'),
  tag('t-dessert', 'Dessert', 'lavender'),
  tag('t-zitrus', 'Zitrus', 'pistachio'),
];
function liquid(
  id: string,
  name: string,
  v: { maker: string; rating: number | null; nic: string; tags: string[]; status: string; bought?: string; color: string },
  shelf?: Liquid['shelfLife'],
  favorite = false,
): Liquid {
  return {
    id,
    name,
    favorite,
    version: 1,
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-20T10:00:00Z',
    values: {
      'f-maker': { type: 'text', value: v.maker },
      'f-rating': v.rating ? { type: 'rating', value: v.rating } : null,
      'f-nic': { type: 'number', value: v.nic },
      'f-tags': { type: 'tags', value: v.tags },
      'f-status': { type: 'select', value: v.status },
      'f-bought': v.bought ? { type: 'date', value: v.bought } : null,
      'f-color': { type: 'color', value: v.color },
    },
    shelfLife: shelf,
  };
}
const SAMPLE: Liquid[] = [
  liquid('g1', 'Virginia Reserve', { maker: 'Nordwind', rating: 5, nic: '3.0', tags: ['t-tabak'], status: 'inuse', bought: '2026-03-01', color: '#B8875A' }, { percent: 86, expiresOn: '2028-03-01', expired: false }, true),
  liquid('g2', 'Mango Ice', { maker: 'Kältekammer', rating: 4, nic: '1.5', tags: ['t-frucht', 't-menthol'], status: 'stock', bought: '2025-06-12', color: '#E9A23B' }, { percent: 42, expiresOn: '2027-06-12', expired: false }),
  liquid('g3', 'Zitronentarte', { maker: 'Patisserie Süd', rating: 3, nic: '6.0', tags: ['t-dessert', 't-zitrus'], status: 'inuse', bought: '2024-12-20', color: '#E5D36A' }, { percent: 9, expiresOn: '2026-12-20', expired: false }),
  liquid('g4', 'Waldbeere', { maker: 'Beerenhof', rating: 4, nic: '0.0', tags: ['t-beere', 't-frucht'], status: 'stock', bought: '2024-05-02', color: '#8E3B5E' }, { percent: 0, expiresOn: '2026-05-02', expired: true }),
];
const CONSUMED = liquid('g5', 'Kirsch-Cola', { maker: 'Limonaderie', rating: 3, nic: '3.0', tags: ['t-frucht'], status: 'empty', color: '#7A2230' });
const LONG = liquid('g6', 'Erdbeer-Rhabarber Sommerwiese Reserve Edition Nr. 7', {
  maker: 'Manufaktur für feine Aromen Süd',
  rating: null,
  nic: '1.5',
  tags: ['t-frucht', 't-beere', 't-dessert', 't-zitrus'],
  status: 'stock',
  color: '#C2453B',
});
const APP = {
  me: VISITOR,
  setMe: () => {},
  fields: FIELDS,
  schemaVersion: 1,
  preferences: PREFERENCES,
  savePreferences: async () => {},
  refresh: async () => {},
  logout: async () => true,
  navigate: () => {},
};

/* ---------- Layout helpers ---------- */

const SECTIONS = ['Marke', 'Farben', 'Typografie', 'Icons', 'Buttons', 'Eingaben', 'Auswahl', 'Status', 'Flächen', 'Daten', 'Überlagerungen', 'Diagramme'];

function Sec({ id, title, text, children }: { id: string; title: string; text?: string; children: ReactNode }) {
  return (
    <section className="g-sec" id={'g-' + id} aria-labelledby={'gh-' + id}>
      <header className="g-sec__head">
        <h2 id={'gh-' + id} className="section-title">
          {title}
        </h2>
        {text && <p className="section-text">{text}</p>}
      </header>
      {children}
    </section>
  );
}
const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="g-row">
    <p className="g-row__label">{label}</p>
    <div className="g-row__items">{children}</div>
  </div>
);

const TOKENS = [
  ['Flächen', ['bg', 'bg-bar', 'surface', 'surface-2', 'surface-3', 'surface-hover', 'stage']],
  ['Linien', ['border-subtle', 'border', 'border-strong', 'control-border']],
  ['Text', ['text', 'text-2', 'text-muted', 'text-disabled']],
  ['Akzent', ['accent', 'accent-hover', 'accent-active', 'accent-text', 'accent-soft', 'focus']],
  ['Semantik', ['success', 'warning', 'danger', 'info', 'rating', 'favorite']],
  ['Haltbarkeit', ['shelf-good', 'shelf-fair', 'shelf-low', 'shelf-expired', 'shelf-track']],
  ['Diagramme', ['chart-single', 'series-1', 'series-2', 'series-3', 'series-4', 'series-5', 'series-6']],
] as const;

function Swatches({ theme }: { theme: string }) {
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    // After Theme has set data-theme for this render.
    const t = setTimeout(() => {
      const cs = getComputedStyle(document.documentElement);
      const out: Record<string, string> = {};
      TOKENS.forEach(([, list]) => list.forEach((k) => (out[k] = cs.getPropertyValue('--' + k).trim())));
      setValues(out);
    }, 0);
    return () => clearTimeout(t);
  }, [theme]);
  return (
    <div className="stack-5">
      {TOKENS.map(([group, list]) => (
        <Row key={group} label={group}>
          {list.map((t) => (
            <span key={t} className="g-swatch">
              <span className="g-swatch__chip" style={{ background: `var(--${t})` }} />
              <span className="g-swatch__name">--{t}</span>
              <span className="g-swatch__hex num">{values[t]}</span>
            </span>
          ))}
        </Row>
      ))}
      <Row label={`Tagpalette (${palette.length}, vom Nutzer wählbar)`}>
        {palette.map(([id, name, hex]) => (
          <Tag key={id} name={name} color={hex} />
        ))}
      </Row>
    </div>
  );
}

/* ---------- The page ---------- */

function Gallery() {
  const toast = useToast();
  const [theme, setTheme] = useState<Preferences['theme']>('system');
  const [dialog, setDialog] = useState<'dialog' | 'confirm' | 'drawer' | null>(null);
  const [seg, setSeg] = useState('grid');
  const [tab, setTab] = useState('a');
  const [rating, setRating] = useState<number | null>(4);
  const [color, setColor] = useState('cornflower');
  const [page, setPage] = useState(2);
  const [selected, setSelected] = useState<string[]>(['g2']);
  const layout = cardLayout(FIELDS, PREFERENCES);
  const tableColumns = FIELDS.filter((f) => PREFERENCES.listFields.includes(f.id) && f.id !== 'f-maker');
  useEffect(() => {
    document.title = 'Komponenten – Puffolio';
  }, []);
  return (
    <main className="main gallery" id="main" tabIndex={-1}>
      <Theme theme={theme} />
      <PageHeader
        title="Komponenten"
        meta="Die Bausteine des Design-Systems „Feinschliff“ mit ihren Zuständen. Neue Oberflächen entstehen aus diesen Teilen. Nur im Entwicklungsserver."
        actions={
          <Segmented
            label="Erscheinungsbild"
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'light', label: 'Hell' },
              { value: 'dark', label: 'Dunkel' },
              { value: 'system', label: 'Wie System' },
            ]}
          />
        }
      />
      <nav className="g-toc" aria-label="Abschnitte">
        {SECTIONS.map((x) => (
          <a key={x} href={'#g-' + x}>
            {x}
          </a>
        ))}
      </nav>

      <Sec id="Marke" title="Marke" text="Ein P, dessen Innenraum der bisherige Puffolio-Tropfen ist, in der Limette von heute. Die Wortmarke ist in Pfade umgewandelt und braucht keine Schrift.">
        <div className="g-brand">
          <div className="g-brand__tile g-brand__tile--light">
            <img src="/brand/logo.svg" alt="Logo für helle Flächen" height="44" />
          </div>
          <div className="g-brand__tile g-brand__tile--dark">
            <img src="/brand/logo-dark.svg" alt="Logo für dunkle Flächen" height="44" />
          </div>
          <div className="g-brand__tile g-brand__tile--light">
            <img src="/brand/logo-mono.svg" alt="Einfarbiges Logo" height="44" />
          </div>
          <div className="g-brand__tile g-brand__tile--light g-brand__sizes">
            {[16, 24, 32, 48, 64].map((n) => (
              <img key={n} src="/brand/favicon.svg" alt={`Favicon ${n} px`} width={n} height={n} />
            ))}
            <img src="/brand/icon.svg" alt="App-Icon" width="96" height="96" />
          </div>
          <div className="g-brand__tile g-brand__tile--dark g-brand__sizes">
            {[16, 24, 32, 48].map((n) => (
              <img key={n} src="/brand/mark-dark.svg" alt={`Zeichen ${n} px auf dunkel`} width={n} height={n} />
            ))}
            <img src="/brand/icon-maskable.svg" alt="PWA-Icon, maskierbar" width="96" height="96" />
          </div>
        </div>
      </Sec>

      <Sec id="Farben" title="Farben" text="Semantische Tokens; Seiten verwenden nur diese Namen. Die Werte gelten für das gewählte Erscheinungsbild.">
        <Swatches theme={theme} />
      </Sec>

      <Sec id="Typografie" title="Typografie" text="Die Schrift der Plattform (Segoe UI, San Francisco, Roboto), keine Webschrift. Nur die Gewichte 400, 500, 600 und 700, überall Tabellenziffern.">
        <div className="g-type">
          <p className="label-type g-type__display">Seitentitel 24/30 Sammlung</p>
          <p className="g-type__section">Abschnitt 20/26 Haltbarkeit</p>
          <p className="section-title">Untertitel 16/24 Zuletzt gekauft</p>
          <p className="label-type g-type__name">Liquid-Name 16 Virginia Reserve</p>
          <p>Fließtext 14/20: Frisch, wenig Süße. Nach zwei Wochen deutlich runder.</p>
          <p className="field__label">Label 13/18 Kaufdatum</p>
          <p className="field__hint">Hinweis 13/18: Ab diesem Tag läuft die Haltbarkeit.</p>
          <p className="meter__text">Klein 12/16: 98 %, haltbar bis 01.11.2031</p>
          <p className="stat__value">
            1.204,5<span className="stat__unit">mg/ml</span>
          </p>
          <p className="num">Tabellenziffern: 111,1 | 888,8 | 12,0</p>
        </div>
      </Sec>

      <Sec id="Icons" title="Icons" text={`Ein Set mit ${iconNames.length} Icons, 24-px-Raster, 1,75 px Strich. Icon-only-Buttons haben immer einen Tooltip und einen zugänglichen Namen.`}>
        <div className="g-icons">
          {iconNames.map((n) => (
            <span key={n} className="g-icon">
              <Icon name={n} />
              <span>{n}</span>
            </span>
          ))}
        </div>
      </Sec>

      <Sec id="Buttons" title="Buttons" text="Eine Primäraktion je Bereich. Sekundär ist eine ruhige Fläche ohne Umrandung, so sieht ein Button nie wie ein Eingabefeld aus.">
        <div className="stack-4">
          <Row label="Varianten">
            <Button variant="primary" icon="plus">
              Primär
            </Button>
            <Button>Sekundär</Button>
            <Button variant="outline">Umrandet</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger" icon="trash">
              Destruktiv
            </Button>
            <Button variant="danger-ghost">Destruktiv leise</Button>
            <Button variant="text">Textaktion</Button>
          </Row>
          <Row label="Klein (28 px, mit Touch 40 px)">
            <Button size="sm" variant="primary">
              Primär
            </Button>
            <Button size="sm" icon="tag">
              Sekundär
            </Button>
            <Button size="sm" variant="ghost" icon="edit">
              Ghost
            </Button>
            <IconButton size="sm" icon="more" label="Weitere Aktionen" />
          </Row>
          <Row label="Zustände">
            <Button variant="primary" className="g-focus">
              Fokus
            </Button>
            <Button aria-pressed="true" icon="filter">
              Gewählt
            </Button>
            <Button variant="primary" loading>
              Speichert
            </Button>
            <Button variant="primary" disabled>
              Deaktiviert
            </Button>
            <Button icon="filter" count={3}>
              Mit Zähler
            </Button>
          </Row>
          <Row label="Nur Icon">
            <IconButton icon="search" label="Suchen" />
            <IconButton icon="sliders" label="Anzeige" variant="secondary" />
            <IconButton icon="close" label="Schließen" variant="outline" />
            <button type="button" className="photo-btn" aria-label="Als Favorit markieren" aria-pressed="false">
              <Icon name="heart" />
            </button>
            <button type="button" className="photo-btn" aria-label="Favorit entfernen" aria-pressed="true">
              <Icon name="heartFilled" />
            </button>
          </Row>
        </div>
      </Sec>

      <Sec id="Eingaben" title="Eingaben" text="Felder tragen als einzige Elemente eine kräftige Kontur (3 : 1). Fehler stehen am Feld, nie nur in einer Sammelbox.">
        <div className="g-form">
          <FormField label="Standard">{(b) => <Input {...b} placeholder="Platzhalter" />}</FormField>
          <FormField label="Gefüllt" hint="Hinweistext unter dem Feld.">
            {(b) => <Input {...b} defaultValue="Nordwind" />}
          </FormField>
          <FormField label="Pflichtfeld mit Fehler" required error="Namen eingeben. Er erscheint auf der Kachel.">
            {(b) => <Input {...b} />}
          </FormField>
          <FormField label="Deaktiviert">{(b) => <Input {...b} disabled defaultValue="Nicht änderbar" />}</FormField>
          <FormField label="Mit Einheit">{(b) => <UnitInput {...b} unit="mg/ml" defaultValue="3" />}</FormField>
          <FormField label="Auswahl">
            {(b) => (
              <Select {...b} defaultValue="inuse">
                <option value="">Keine Angabe</option>
                <option value="inuse">In Gebrauch</option>
                <option value="stock">Vorrat</option>
              </Select>
            )}
          </FormField>
          <FormField label="Datum">{(b) => <Input {...b} type="date" defaultValue="2026-11-01" />}</FormField>
          <div className="field">
            <span className="field__label" aria-hidden="true">
              Suche
            </span>
            <SearchField value="Mango" onChange={() => {}} label="Suche" />
          </div>
          <FormField label="Langer Text" className="g-wide">
            {(b) => <Textarea {...b} defaultValue="Frisch, wenig Süße. Nach zwei Wochen deutlich runder." rows={3} />}
          </FormField>
          <FormField label="Bewertung" group>
            {(b) => <RatingInput labelledBy={b['aria-labelledby']} value={rating} onChange={setRating} />}
          </FormField>
          <FormField label="Tagfarbe" group className="g-wide">
            {() => <PaletteGrid value={color} onChange={setColor} />}
          </FormField>
        </div>
      </Sec>

      <Sec id="Auswahl" title="Auswahl und Navigation">
        <div className="stack-4">
          <Row label="Checkbox, Radio, Schalter">
            <Checkbox label="Aus" />
            <Checkbox label="An" defaultChecked />
            <Checkbox label="Deaktiviert" disabled />
            <Radio name="g-r" label="Jahre" defaultChecked />
            <Radio name="g-r" label="Monate" />
            <Switch label="Nur Favoriten" defaultChecked />
            <Switch label="Aus" />
          </Row>
          <Row label="Segmentiert">
            <Segmented label="Darstellung" value={seg} onChange={setSeg} options={[{ value: 'grid', label: 'Kacheln', icon: 'grid' }, { value: 'list', label: 'Liste', icon: 'list' }]} />
            <Segmented label="Breite" value="medium" onChange={() => {}} options={[{ value: 'small', label: 'Schmal' }, { value: 'medium', label: 'Mittel' }, { value: 'wide', label: 'Breit' }]} />
          </Row>
          <Row label="Tabs">
            <div className="g-full">
              <Tabs label="Beispiel" current={tab} onSelect={setTab} items={[{ id: 'a', label: 'Alle', count: 8 }, { id: 'b', label: 'Im Gebrauch', count: 3 }, { id: 'c', label: 'Lieblinge' }]} />
            </div>
          </Row>
          <Row label="Filterchips">
            <button type="button" className="chip">
              <Icon name="heart" size="sm" />
              Favoriten
            </button>
            <button type="button" className="chip" aria-pressed="true">
              <span className="chip__dot" style={{ '--chip-color': paletteColor('ice') } as CSSProperties} />
              Menthol
            </button>
            <span className="chip chip--active">
              Ab 4 Sternen
              <button type="button" className="chip__remove" aria-label="Filter entfernen: Ab 4 Sternen">
                <Icon name="close" size="sm" />
              </button>
            </span>
          </Row>
          <Row label="Tag-Umschalter">
            <button type="button" className="tag-toggle" aria-pressed="true" style={{ '--tag': paletteColor('pistachio') } as CSSProperties}>
              Zitrus
            </button>
            <button type="button" className="tag-toggle" aria-pressed="false" style={{ '--tag': paletteColor('sand') } as CSSProperties}>
              Tabak
            </button>
          </Row>
          <Row label="Seiten">
            <div className="g-full">
              <Pagination page={page} pages={6} total={130} pageSize={24} onPage={setPage} onPageSize={() => {}} />
            </div>
          </Row>
        </div>
      </Sec>

      <Sec id="Status" title="Status und Werte" text="Status trägt immer Text, nie nur Farbe. Die Haltbarkeit hat vier Stufen, überall dieselben.">
        <div className="stack-4">
          <Row label="Badges">
            <Badge>Aufgebraucht</Badge>
            <Badge tone="success" icon="success">
              In Ordnung
            </Badge>
            <Badge tone="warning">Archiviert</Badge>
            <Badge tone="danger">Abgelaufen</Badge>
            <Badge tone="info">Neu</Badge>
            <Badge tone="accent" icon="heartFilled">
              Favorit
            </Badge>
            <Badge tone="solid">Auf Fotos</Badge>
          </Row>
          <Row label="Tags">
            {TAGS.map((t) => (
              <Tag key={t.id} name={t.name} color={paletteColor(t.paletteId)} />
            ))}
            <span className="tag tag--more">+2</span>
          </Row>
          <Row label="Sterne">
            <Stars value={4} />
            <Stars value={5} size="lg" />
            <Stars value={null} />
          </Row>
          <Row label="Haltbarkeit">
            <div className="g-meters">
              {SAMPLE.map((l) => (
                <ShelfMeter key={l.id} liquid={l} />
              ))}
            </div>
          </Row>
          <Row label="Weitere">
            <span className="avatar">DE</span>
            <kbd className="kbd">{MOD} K</kbd>
            <span className="spinner" role="status" aria-label="Lädt" />
            <span className="code">puffolio restore</span>
          </Row>
        </div>
      </Sec>

      <Sec id="Flächen" title="Flächen, Meldungen, Zustände">
        <div className="g-grid">
          <Panel
            title="Panel mit Titel"
            subtitle="Der Untertitel erklärt den Inhalt."
            actions={<IconButton size="sm" icon="more" label="Aktionen" />}
            footer={
              <Button variant="primary" size="sm">
                Speichern
              </Button>
            }
          >
            <p className="section-text">Panels gruppieren zusammengehörige Inhalte. Keine Panels in Panels.</p>
          </Panel>
          <div className="widget widget--stat g-auto">
            <div className="stat">
              <span className="stat__label">Durchschnittsbewertung</span>
              <span className="stat__value">
                4,0<span className="stat__unit">von 5</span>
              </span>
              <span className="stat__context">aus 7 Bewertungen</span>
            </div>
          </div>
          <div className="stack-3">
            <Notice title="Hinweis">Der Import ergänzt, er ersetzt nichts.</Notice>
            <Notice tone="success">Sicherung erstellt.</Notice>
            <Notice tone="warning" title="Zu viele Versuche">
              Die Anmeldung ist vorübergehend gesperrt. Bitte in einigen Minuten erneut versuchen.
            </Notice>
            <Notice tone="danger" title="Nicht gespeichert" actions={<Button size="sm">Erneut versuchen</Button>}>
              Server nicht erreichbar. Deine Eingaben bleiben erhalten.
            </Notice>
          </div>
          <div className="panel">
            <Empty compact title="Kein Liquid passt zu diesen Filtern" icon="search" actions={<Button size="sm">Alles zurücksetzen</Button>}>
              Suche kürzen oder einen Filter entfernen.
            </Empty>
          </div>
          <div className="panel">
            <Empty
              compact
              title="Übersicht konnte nicht geladen werden"
              icon="error"
              actions={
                <Button size="sm" icon="refresh">
                  Erneut versuchen
                </Button>
              }
            >
              Der Server antwortet nicht.
            </Empty>
          </div>
          <div className="panel g-pad stack-3" role="status" aria-label="Ladezustand">
            <Skeleton h={120} r="var(--radius-md)" />
            <Skeleton h={16} w="70%" />
            <Skeleton h={12} w="45%" />
          </div>
        </div>
      </Sec>

      <Sec id="Daten" title="Kacheln, Liste, Tabelle" text="Kachel und Zeile folgen derselben Feldregel. Rechts die Extremfälle: aufgebraucht, und ein sehr langer Name ohne Foto und Bewertung mit vier Tags.">
        <div className="liquid-grid">
          {SAMPLE.map((l) => (
            <LiquidCard
              key={l.id}
              liquid={l}
              layout={layout}
              tags={TAGS}
              onOpen={() => toast(`„${l.name}“ öffnen`)}
              onFavorite={() => toast('Favorit umgeschaltet')}
              actions={[{ label: 'Bearbeiten', icon: 'edit' }, { label: 'In Papierkorb', icon: 'trash', danger: true }]}
            />
          ))}
          <LiquidCard liquid={CONSUMED} layout={layout} tags={TAGS} onOpen={() => {}} />
          <LiquidCard liquid={LONG} layout={layout} tags={TAGS} onOpen={() => {}} />
        </div>
        <div className="g-gap">
          <LiquidTable
            items={[...SAMPLE, CONSUMED, LONG]}
            subtitle={FIELDS.find((f) => f.id === 'f-maker')}
            columns={tableColumns}
            showImage
            showShelf
            tags={TAGS}
            sort="name"
            direction="asc"
            selected={selected}
            onSelect={(id, on) => setSelected(on ? [...selected, id] : selected.filter((x) => x !== id))}
            onSelectAll={(on) => setSelected(on ? [...SAMPLE, CONSUMED, LONG].map((l) => l.id) : [])}
            onSort={() => {}}
            onOpen={(l) => toast(`„${l.name}“ öffnen`)}
            onFavorite={() => toast('Favorit umgeschaltet')}
            actionsFor={() => [{ label: 'Bearbeiten', icon: 'edit' }]}
          />
        </div>
        <div className="g-row__items g-gap">
          {SAMPLE.slice(0, 3).map((l) => (
            <LiquidImage key={l.id} liquid={l} size="thumb" />
          ))}
          <LiquidImage liquid={LONG} size="thumb" />
        </div>
      </Sec>

      <Sec id="Überlagerungen" title="Menüs, Dialoge, Meldungen" text="Menüs mit Pfeiltasten, Dialoge mit Fokusfalle und Escape. Toasts pausieren unter dem Zeiger und bei Fokus.">
        <Row label="Ausprobieren">
          <Menu
            label="Beispielmenü"
            items={[
              { label: 'Sortieren nach', heading: true },
              { label: 'Zuletzt hinzugefügt', checked: true },
              { label: 'Name', checked: false },
              { separator: true, label: '' },
              { label: 'Bearbeiten', icon: 'edit', shortcut: 'E' },
              { label: 'In Papierkorb', icon: 'trash', danger: true },
            ]}
            trigger={(p) => (
              <button {...p} type="button" className="btn">
                Menü
                <Icon name="chevronDown" size="sm" />
              </button>
            )}
          />
          <Button onClick={() => setDialog('dialog')}>Dialog</Button>
          <Button onClick={() => setDialog('drawer')}>Seitenpanel</Button>
          <Button variant="danger-ghost" onClick={() => setDialog('confirm')}>
            Bestätigung
          </Button>
          <Button onClick={() => toast('Änderungen gespeichert')}>Toast</Button>
          <Button
            onClick={() =>
              toast({ message: '„Mango Ice“ im Papierkorb', action: { label: 'Rückgängig', run: () => toast('Wiederhergestellt') } })
            }
          >
            Toast mit Rückgängig
          </Button>
          <Button onClick={() => toast({ message: 'Server nicht erreichbar.', tone: 'error' })}>Fehler-Toast</Button>
          <span className="btn btn--ghost" data-tip="Tooltip bei Hover und Fokus" tabIndex={0}>
            Tooltip
          </span>
        </Row>
      </Sec>

      <Sec id="Diagramme" title="Diagramme" text="Ohne Bibliothek. Farbe folgt dem Objekt: Tagfarbe, Haltbarkeitsstufe, feste Serienreihenfolge. Immer mit Legende und Zahlen, dazu eine Tabelle für Screenreader.">
        <div className="g-grid">
          <Panel title="Balken: Tags">
            <BarList
              caption="Liquids je Tag"
              tags
              data={TAGS.map((t, i) => ({ key: t.id, label: t.name, value: [3, 3, 1, 2, 2, 2][i] ?? 1, color: paletteColor(t.paletteId) }))}
            />
          </Panel>
          <Panel title="Ring: Status">
            <Donut
              caption="Status"
              centerLabel="Liquids"
              data={['In Gebrauch', 'Vorrat', 'Aufgebraucht'].map((label, i) => ({ key: label, label, value: [3, 4, 1][i], color: `var(--series-${i + 1})` }))}
            />
          </Panel>
          <Panel title="Säulen: Bewertungen">
            <Columns caption="Anzahl je Bewertung" height={110} data={[1, 2, 3, 4, 5].map((v) => ({ key: String(v), label: `${v} ★`, value: [0, 0, 2, 3, 2][v - 1] }))} />
          </Panel>
          <Panel title="Stapel: Haltbarkeit">
            <StackBar caption="Haltbarkeit" data={SHELF_STEPS.map((st, i) => ({ key: st.step, label: st.label, value: [3, 1, 1, 1][i], color: st.token }))} />
          </Panel>
          <Panel title="Serienfarben">
            <div className="g-row__items">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <span key={n} className="legend-inline">
                  <span className="legend__swatch" style={{ '--swatch': `var(--series-${n})` } as CSSProperties} />
                  Serie {n}
                </span>
              ))}
            </div>
          </Panel>
        </div>
      </Sec>

      <Dialog
        open={dialog === 'dialog'}
        title="Dialogtitel"
        onClose={() => setDialog(null)}
        footerStart={<span className="field__hint">* Pflichtfeld</span>}
        footer={
          <>
            <Button onClick={() => setDialog(null)}>Abbrechen</Button>
            <Button variant="primary" onClick={() => setDialog(null)}>
              Speichern
            </Button>
          </>
        }
      >
        <div className="stack-4">
          <FormField label="Name" required>
            {(b) => <Input {...b} />}
          </FormField>
          <FormField label="Notizen">{(b) => <Textarea {...b} rows={3} />}</FormField>
        </div>
      </Dialog>
      <Dialog
        open={dialog === 'drawer'}
        kind="drawer"
        title="Seitenpanel"
        onClose={() => setDialog(null)}
        footer={
          <Button variant="primary" onClick={() => setDialog(null)}>
            Übernehmen
          </Button>
        }
      >
        <p className="section-text">Für Details und Filter: Die Liste dahinter bleibt sichtbar und behält ihre Position.</p>
      </Dialog>
      {dialog === 'confirm' && (
        <Confirm title="„Mango Ice“ endgültig löschen?" action="Endgültig löschen" danger onCancel={() => setDialog(null)} onConfirm={() => setDialog(null)}>
          Das Liquid und sein Foto werden entfernt. Das lässt sich nicht rückgängig machen.
        </Confirm>
      )}
    </main>
  );
}

export function GalleryPage() {
  return (
    <AppContext.Provider value={APP}>
      <ToastProvider>
        <Gallery />
        <TooltipLayer />
      </ToastProvider>
    </AppContext.Provider>
  );
}
