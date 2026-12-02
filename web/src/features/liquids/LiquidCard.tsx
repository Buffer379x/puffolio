import { useApp } from '../../app/state';
import type { Liquid, Tag } from '../../app/types';
import { Badge, LiquidImage, ShelfMeter, Skeleton, Stars, TagList } from '../../ui/display';
import { Icon } from '../../ui/icons';
import { Menu, type MenuItem } from '../../ui/overlays';
import { cardLayout, type CardLayout, type CardRow } from './cardLayout';
import { CellValue, isConsumed, valueOf, valueText } from './cells';

/** The heart: a toggle for the administrator, a plain marker for visitors. */
export function FavoriteToggle({
  liquid,
  onToggle,
  className = 'photo-btn',
}: {
  liquid: Liquid;
  onToggle?: () => void;
  className?: string;
}) {
  if (!onToggle)
    return liquid.favorite ? (
      <span className="fav-mark" role="img" aria-label="Favorit">
        <Icon name="heartFilled" />
      </span>
    ) : null;
  return (
    <button
      type="button"
      className={className + (liquid.favorite ? '' : ' reveal')}
      aria-pressed={liquid.favorite}
      aria-label={
        liquid.favorite
          ? `${liquid.name}: Favorit entfernen`
          : `${liquid.name} als Favorit markieren`
      }
      data-tip={liquid.favorite ? 'Favorit entfernen' : 'Als Favorit markieren'}
      onClick={onToggle}
    >
      <Icon
        name={liquid.favorite ? 'heartFilled' : 'heart'}
        size={className.includes('btn--sm') ? 'sm' : undefined}
      />
    </button>
  );
}

/** The actions of one liquid behind "…": edit, duplicate, export, trash. */
export function ActionsMenu({
  liquid,
  items,
  className,
}: {
  liquid: Liquid;
  items: MenuItem[];
  className: string;
}) {
  return (
    <Menu
      label={`Aktionen für ${liquid.name}`}
      items={items}
      trigger={(p) => (
        <button
          {...p}
          type="button"
          className={className}
          aria-label={`Aktionen für ${liquid.name}`}
          data-tip="Weitere Aktionen"
        >
          <Icon name="more" size={className.includes('btn--sm') ? 'sm' : undefined} />
        </button>
      )}
    />
  );
}

function Line({ row, liquid, tags }: { row: CardRow; liquid: Liquid; tags: Tag[] }) {
  switch (row.kind) {
    case 'subtitle':
      return (
        <p className="liquid-card__maker">
          {valueText(row.field, valueOf(liquid, row.field.id)) || '—'}
        </p>
      );
    case 'tags':
      return (
        <TagList
          ids={(valueOf(liquid, row.field.id) as string[] | null | undefined) || []}
          tags={tags}
          max={2}
        />
      );
    case 'data':
      return (
        <dl className="liquid-card__fields">
          {row.fields.map((f) => (
            <div className="liquid-card__field" key={f.id}>
              <dt>{f.label}</dt>
              <dd>
                <CellValue field={f} liquid={liquid} tags={tags} />
              </dd>
            </div>
          ))}
        </dl>
      );
    default:
      return null;
  }
}

/**
 * A liquid as a card (DESIGN_SYSTEM.md, "Kachel"): photo, name, subtitle, one meta line, the
 * shelf meter, two tags, further fields. The whole card opens the detail; the heart, the
 * actions and the selection box sit on the photo.
 */
export function LiquidCard({
  liquid,
  layout: given,
  tags = [],
  onOpen,
  onEdit,
  onFavorite,
  actions,
  selected,
  selecting,
  onSelect,
}: {
  liquid: Liquid;
  layout?: CardLayout;
  tags?: Tag[];
  onOpen: () => void;
  /** Without `actions`, the menu offers "Bearbeiten" alone. */
  onEdit?: () => void;
  onFavorite?: () => void;
  actions?: MenuItem[];
  selected?: boolean;
  /** The selection boxes show on every card, not only on hover. */
  selecting?: boolean;
  onSelect?: (on: boolean) => void;
}) {
  const { fields, preferences } = useApp();
  const layout = given ?? cardLayout(fields, preferences);
  const consumed = isConsumed(liquid, preferences);
  const menu = actions ?? (onEdit ? [{ label: 'Bearbeiten', icon: 'edit', onSelect: onEdit }] : undefined);
  const rating = layout.rows.find((r) => r.kind === 'rating');
  const number = layout.rows.find((r) => r.kind === 'number');
  const hasShelf = layout.rows.some((r) => r.kind === 'shelf');
  const editable = !!(onFavorite || menu);
  const cls = [
    'liquid-card',
    consumed && 'liquid-card--consumed',
    layout.stripped && 'liquid-card--bare',
    layout.stripped && editable && 'liquid-card--controls',
    layout.stripped && onSelect && 'liquid-card--selectable',
    selected && 'is-selected',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <article className={cls}>
      {!layout.stripped && (
        <div className="liquid-card__media">
          <LiquidImage liquid={liquid} tags={tags} />
          {consumed && (
            <span className="liquid-card__status">
              <Badge tone="solid">Aufgebraucht</Badge>
            </span>
          )}
        </div>
      )}
      {onSelect && (
        <span className={'liquid-card__select ' + (selecting || selected ? '' : 'reveal')}>
          <label className="check photo-check" data-tip={selected ? 'Auswahl aufheben' : 'Auswählen'}>
            <input
              type="checkbox"
              checked={!!selected}
              aria-label={`${liquid.name} auswählen`}
              onChange={(e) => onSelect(e.target.checked)}
            />
          </label>
        </span>
      )}
      <span className="liquid-card__corner">
        <FavoriteToggle liquid={liquid} onToggle={onFavorite} />
        {menu && <ActionsMenu liquid={liquid} items={menu} className="photo-btn reveal" />}
      </span>
      <div className="liquid-card__body">
        <div className="liquid-card__head">
          <h2 className="liquid-card__name label-type">
            <button
              type="button"
              className="liquid-card__open"
              data-open={liquid.id}
              title={liquid.name}
              onClick={onOpen}
            >
              <span className="liquid-card__name-text">{liquid.name}</span>
            </button>
          </h2>
          {layout.rows
            .filter((r) => r.kind === 'subtitle')
            .map((r, i) => (
              <Line key={i} row={r} liquid={liquid} tags={tags} />
            ))}
        </div>
        {consumed && layout.stripped && (
          <span>
            <Badge>Aufgebraucht</Badge>
          </span>
        )}
        {(rating || number) && (
          <div className="liquid-card__meta">
            {rating && rating.kind === 'rating' ? (
              <Stars
                value={Number(valueOf(liquid, rating.field.id)) || null}
                max={rating.field.config.stars || 5}
              />
            ) : (
              <span />
            )}
            {number && number.kind === 'number' && (
              <span className="num">
                {valueText(number.field, valueOf(liquid, number.field.id)) || '—'}
              </span>
            )}
          </div>
        )}
        {hasShelf && <ShelfMeter liquid={liquid} />}
        {layout.rows
          .filter((r) => r.kind === 'tags' || r.kind === 'data')
          .map((r, i) => (
            <Line key={i} row={r} liquid={liquid} tags={tags} />
          ))}
      </div>
    </article>
  );
}

export function CardSkeleton() {
  return (
    <div className="liquid-card" aria-hidden="true">
      <div className="liquid-card__media">
        <Skeleton className="liquid-image" r="var(--radius-md)" />
      </div>
      <div className="liquid-card__body">
        <Skeleton h={18} w="70%" />
        <Skeleton h={12} w="45%" />
        <Skeleton h={12} w="90%" />
      </div>
    </div>
  );
}
