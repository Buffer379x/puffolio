import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { useApp } from '../app/state';
import type { Liquid, Tag as TagT } from '../app/types';
import { liquidColor } from '../components/LiquidImage';
import { palette, paletteColor } from '../components/PalettePicker';
import { formatDate } from '../features/fields/values';
import { initials, shelfOf, type Shelf } from './format';
import { Icon } from './icons';

export const Tag = ({ name, color }: { name: string; color: string }) => (
  <span className="tag" style={{ '--tag': color } as CSSProperties}>
    <span>{name}</span>
  </span>
);

/** Tags of a liquid, optionally capped with a "+2" that still names the rest for screen readers. */
export function TagList({
  ids,
  tags,
  max,
}: {
  ids: string[] | null | undefined;
  tags: TagT[];
  max?: number;
}) {
  const list = (ids || []).map((id) => tags.find((t) => t.id === id)).filter(Boolean) as TagT[];
  if (!list.length) return null;
  const shown = max ? list.slice(0, max) : list;
  const rest = list.slice(shown.length);
  const names = rest.map((t) => t.name).join(', ');
  return (
    <span className="tags">
      {shown.map((t) => (
        <Tag key={t.id} name={t.name} color={paletteColor(t.paletteId)} />
      ))}
      {rest.length > 0 && (
        <span className="tag tag--more" title={names}>
          <span aria-hidden="true">+{rest.length}</span>
          <span className="visually-hidden">{names}</span>
        </span>
      )}
    </span>
  );
}

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'solid' | 'favorite';
export const Badge = ({
  tone,
  icon,
  children,
}: {
  tone?: BadgeTone;
  icon?: string;
  children: ReactNode;
}) => (
  <span className={'badge ' + (tone ? 'badge--' + tone : '')}>
    {icon && <Icon name={icon} />}
    {children}
  </span>
);

/** Read-only rating. No rating is a dash, never zero stars. */
export function Stars({
  value,
  max = 5,
  size,
}: {
  value: number | null | undefined;
  max?: number;
  size?: 'lg';
}) {
  if (!value)
    return (
      <span className="muted">
        <span aria-hidden="true">—</span>
        <span className="visually-hidden">Keine Bewertung</span>
      </span>
    );
  return (
    <span
      className={'stars ' + (size === 'lg' ? 'stars--lg' : '')}
      role="img"
      aria-label={`${value} von ${max} Sternen`}
    >
      {Array.from({ length: max }, (_, i) => (
        <Icon key={i} name="star" className={i < value ? '' : 'off'} />
      ))}
    </span>
  );
}

/**
 * Star rating as a radio group with one tab stop. Arrows move focus only, because a choice
 * can save at once (the detail's quick change); Space or Enter chooses, choosing the current
 * star again clears it.
 */
export function RatingInput({
  value,
  onChange,
  max = 5,
  label,
  labelledBy,
  disabled,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  max?: number;
  label?: string;
  labelledBy?: string;
  disabled?: boolean;
}) {
  const [hover, setHover] = useState(0);
  const shown = hover || value || 0;
  return (
    <span
      className="rating-input"
      role="radiogroup"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      onPointerLeave={() => setHover(0)}
    >
      <span className="rating-input__stars">
        {Array.from({ length: max }, (_, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={value === i + 1}
            aria-label={`${i + 1} von ${max}`}
            className={'rating-input__star ' + (i < shown ? 'on' : '')}
            disabled={disabled}
            tabIndex={(value ? value === i + 1 : i === 0) ? 0 : -1}
            onKeyDown={(e) => {
              const d = (
                { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, Home: -max, End: max } as Record<string, number>
              )[e.key];
              if (!d) return;
              e.preventDefault();
              const stars = e.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('[role="radio"]');
              stars[Math.min(max - 1, Math.max(0, i + d))]?.focus();
            }}
            onPointerEnter={() => setHover(i + 1)}
            onClick={() => onChange(value === i + 1 ? null : i + 1)}
          >
            <Icon name="star" />
          </button>
        ))}
      </span>
      <span className="rating-input__value num">{value ? `${value} von ${max}` : 'Keine'}</span>
    </span>
  );
}

/** Remaining shelf life in four steps; the text carries the value, never the color alone. */
export function ShelfMeter({
  liquid,
  shelf = shelfOf(liquid),
  size,
  showUntil,
}: {
  liquid: Liquid;
  shelf?: Shelf | null;
  size?: 'lg';
  showUntil?: boolean;
}) {
  if (!shelf) return null;
  const until = formatDate(shelf.until);
  const text = showUntil
    ? shelf.step === 'expired'
      ? `Abgelaufen seit ${until}`
      : `${shelf.percent} %, haltbar bis ${until}`
    : shelf.label;
  return (
    <span
      className={`meter meter--${shelf.step} ${size === 'lg' ? 'meter--lg' : ''}`}
      title={showUntil ? undefined : `Haltbar bis ${until}`}
    >
      <span
        className="meter__track"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={shelf.percent}
        aria-label="Haltbarkeit"
        aria-valuetext={showUntil ? text : `${text}, bis ${until}`}
      >
        <span
          className="meter__fill"
          style={{ width: Math.max(shelf.percent, shelf.step === 'expired' ? 0 : 3) + '%' }}
        />
      </span>
      <span className="meter__text" aria-hidden="true">
        {text}
      </span>
    </span>
  );
}

/** The bottle drawn for a liquid without a photo, in its own color, with its initials. */
export function Bottle({ color, label }: { color: string; label: string }) {
  const body =
    'M17 19h6l9 7a6 6 0 0 1 2 4.5V64a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6V30.5A6 6 0 0 1 8 26Z';
  return (
    <svg className="liquid-image__bottle" viewBox="0 0 40 72" aria-hidden="true">
      <rect x="15" y="2" width="10" height="11" rx="2" fill="var(--brand-ink)" />
      <rect x="17" y="12" width="6" height="7" fill="var(--brand-ink)" opacity="0.8" />
      <path d={body} fill={color} />
      <path d={body} fill="var(--brand-ink)" opacity="0.12" />
      <rect x="6" y="36" width="28" height="19" fill="var(--brand-white)" opacity="0.88" />
      <rect x="9" y="31" width="2.4" height="33" rx="1.2" fill="var(--brand-white)" opacity="0.35" />
      <text
        x="20"
        y="49.5"
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="700"
        fill="var(--brand-ink)"
        fontFamily="var(--font-sans)"
      >
        {label}
      </text>
    </svg>
  );
}

/**
 * The one image slot for a liquid: the cropped photo, else the drawn bottle in the liquid's
 * color. `thumb` and `sm` use the server thumbnail, `detail` the full crop.
 */
export function LiquidImage({
  liquid,
  tags,
  size,
  eager,
}: {
  liquid: Liquid;
  tags?: TagT[];
  size?: 'thumb' | 'sm' | 'detail';
  eager?: boolean;
}) {
  const { preferences, fields } = useApp();
  const role = fields.find((f) => f.id === preferences.roles.image && !f.archived);
  const id = role && liquid.values[role.id]?.value;
  const cls = `liquid-image ${size === 'thumb' ? 'liquid-image--thumb' : size === 'sm' ? 'liquid-image--sm' : ''}`;
  if (typeof id === 'string' && id)
    return (
      <span className={cls}>
        <img
          src={'/api/v1/media/' + id + (size === 'detail' ? '' : '?variant=thumbnail')}
          alt=""
          loading={eager || size === 'detail' ? undefined : 'lazy'}
          decoding="async"
        />
      </span>
    );
  const color = liquidColor(liquid, preferences.roles.color, tags);
  return (
    <span className={cls + ' liquid-image--placeholder'} style={{ '--bottle': color } as CSSProperties}>
      <Bottle color={color} label={size === 'thumb' ? '' : initials(liquid.name)} />
    </span>
  );
}

/** The empty shelf: the bottle drawing without a liquid, for an empty collection. */
export function EmptyBottle() {
  return (
    <span className="empty__bottle" aria-hidden="true">
      <Bottle color="var(--surface-3)" label="" />
    </span>
  );
}

export const Skeleton = ({
  w,
  h,
  r,
  className = '',
}: {
  w?: number | string;
  h?: number | string;
  r?: string;
  className?: string;
}) => (
  <span
    className={'skeleton ' + className}
    style={{ display: 'block', width: w, height: h, borderRadius: r }}
    aria-hidden="true"
  />
);

/** An empty state names what is missing and offers the next step. */
export function Empty({
  title,
  children,
  actions,
  icon = 'collection',
  compact,
  art,
}: {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  icon?: string;
  compact?: boolean;
  art?: ReactNode;
}) {
  return (
    <div className={'empty ' + (compact ? 'empty--compact' : '')}>
      {art ?? (
        <span className="empty__art">
          <Icon name={icon} />
        </span>
      )}
      <p className="empty__title">{title}</p>
      {children && <div className="empty__text">{children}</div>}
      {actions && <div className="empty__actions">{actions}</div>}
    </div>
  );
}

export type NoticeTone = 'info' | 'danger' | 'warning' | 'success' | 'neutral';
export function Notice({
  tone = 'info',
  title,
  children,
  actions,
  icon,
  className = '',
}: {
  tone?: NoticeTone;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  icon?: string;
  className?: string;
}) {
  const glyph =
    icon ?? { info: 'info', danger: 'error', warning: 'alert', success: 'success', neutral: 'info' }[tone];
  return (
    <div className={`notice notice--${tone} ${className}`} role={tone === 'danger' ? 'alert' : undefined}>
      <Icon name={glyph} />
      <div className="notice__body">
        {title && <p className="notice__title">{title}</p>}
        {children && <div>{children}</div>}
        {actions && <div className="notice__actions">{actions}</div>}
      </div>
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  actions,
  children,
  flush,
  className = '',
  footer,
  headingLevel = 2,
  id,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  className?: string;
  footer?: ReactNode;
  headingLevel?: 2 | 3;
  id?: string;
}) {
  const H = headingLevel === 3 ? 'h3' : 'h2';
  return (
    <section className={'panel ' + className} id={id}>
      {title && (
        <header className="panel__head">
          <div>
            <H className="panel__title">{title}</H>
            {subtitle && <p className="panel__subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="panel__actions">{actions}</div>}
        </header>
      )}
      <div className={'panel__body ' + (flush ? 'panel__body--flush' : '')}>{children}</div>
      {footer && <footer className="panel__foot">{footer}</footer>}
    </section>
  );
}

/** The page's h1 takes focus after navigation (tabIndex -1), so screen readers hear the page. */
export function PageHeader({
  title,
  meta,
  actions,
}: {
  title: string;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <h1 className="page-header__title label-type" tabIndex={-1}>
          {title}
        </h1>
        {meta && <div className="page-header__meta">{meta}</div>}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </div>
  );
}

export function Pagination({
  page,
  pages,
  total,
  onPage,
  pageSize,
  onPageSize,
  sizes = [24, 48, 96],
}: {
  page: number;
  pages: number;
  total: number;
  onPage: (p: number) => void;
  pageSize: number;
  onPageSize?: (n: number) => void;
  sizes?: number[];
}) {
  const list = Array.from({ length: pages }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === pages || Math.abs(p - page) <= 1,
  );
  return (
    <nav className="pagination" aria-label="Seiten">
      <span className="num">
        {total ? (page - 1) * pageSize + 1 : 0}–{Math.min(total, page * pageSize)} von {total}
      </span>
      {pages > 1 && (
        <span className="pagination__pages">
          <button
            type="button"
            className="pagination__page"
            disabled={page <= 1}
            aria-label="Vorherige Seite"
            onClick={() => onPage(page - 1)}
          >
            <Icon name="chevronLeft" size="sm" />
          </button>
          {list.map((p, i) => (
            <span key={p} style={{ display: 'contents' }}>
              {i > 0 && p - list[i - 1] > 1 && <span aria-hidden="true">…</span>}
              <button
                type="button"
                className="pagination__page"
                aria-current={p === page ? 'page' : undefined}
                aria-label={`Seite ${p}`}
                onClick={() => onPage(p)}
              >
                {p}
              </button>
            </span>
          ))}
          <button
            type="button"
            className="pagination__page"
            disabled={page >= pages}
            aria-label="Nächste Seite"
            onClick={() => onPage(page + 1)}
          >
            <Icon name="chevronRight" size="sm" />
          </button>
        </span>
      )}
      {onPageSize && (
        <select
          className="select select--sm"
          style={{ width: 'auto' }}
          aria-label="Liquids pro Seite"
          value={pageSize}
          onChange={(e) => onPageSize(Number(e.target.value))}
        >
          {sizes.map((n) => (
            <option key={n} value={n}>
              {n} pro Seite
            </option>
          ))}
        </select>
      )}
    </nav>
  );
}

/** Tag colors: 32 in eight columns (four on a phone), a radio group with arrow keys. */
export function PaletteGrid({
  value,
  onChange,
  label = 'Tagfarbe',
}: {
  value: string;
  onChange: (id: string) => void;
  label?: string;
}) {
  const known = palette.some((p) => p[0] === value);
  const move = (e: KeyboardEvent, i: number) => {
    const cols = matchMedia('(max-width: 599px)').matches ? 4 : 8;
    const d = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols } as Record<string, number>)[e.key];
    if (!d) return;
    e.preventDefault();
    const next = (i + d + palette.length) % palette.length;
    onChange(palette[next][0]);
    (e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="palette" role="radiogroup" aria-label={label}>
      {palette.map(([id, name, hex], i) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          aria-label={name}
          data-tip={name}
          tabIndex={value === id || (!known && i === 0) ? 0 : -1}
          className="palette__swatch"
          style={{ '--swatch': hex } as CSSProperties}
          onClick={() => onChange(id)}
          onKeyDown={(e) => move(e, i)}
        />
      ))}
    </div>
  );
}
