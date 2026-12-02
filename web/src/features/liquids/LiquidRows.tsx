import type { Field, Liquid, Tag } from '../../app/types';
import { useApp } from '../../app/state';
import { Badge, LiquidImage, ShelfMeter, Stars, TagList } from '../../ui/display';
import { Icon } from '../../ui/icons';
import { isConsumed, valueOf, valueText } from './cells';
import { mainRating } from './cardLayout';

/**
 * The list where a table does not fit (phones, narrow containers): one row per liquid, no
 * horizontal scrolling. Row rule, like the card's: name (two lines), the first text field and
 * the first number, two tags, the shelf meter; the favourite and the main rating at the end.
 */
export function LiquidRows({
  items,
  shown,
  showImage,
  tags = [],
  onOpen,
  selected,
  selecting,
  onSelect,
}: {
  items: Liquid[];
  /** The list fields in their order. */
  shown: Field[];
  showImage: boolean;
  tags?: Tag[];
  onOpen: (l: Liquid) => void;
  selected: string[];
  /** Selection mode: every row shows its check box. */
  selecting?: boolean;
  /** Without it (visitors) rows cannot be selected. */
  onSelect?: (id: string, on: boolean) => void;
}) {
  const { preferences } = useApp();
  const subtitle = shown.find((f) => f.type === 'text');
  const number = shown.find((f) => f.type === 'number');
  const tagField = shown.find((f) => f.type === 'tags');
  const rating = mainRating(shown, preferences);
  const checks = !!onSelect && (selecting || selected.length > 0);
  return (
    <ul className="rows" aria-label="Liquids">
      {items.map((l) => {
        const consumed = isConsumed(l, preferences);
        const sub = subtitle && valueText(subtitle, valueOf(l, subtitle.id));
        const num = number && valueText(number, valueOf(l, number.id));
        const ids = tagField && (valueOf(l, tagField.id) as string[] | null | undefined);
        const isSelected = selected.includes(l.id);
        return (
          <li
            key={l.id}
            className={
              'row ' + (consumed ? 'is-consumed ' : '') + (checks && isSelected ? 'is-selected' : '')
            }
          >
            {checks && (
              <label className="check row__check">
                <input
                  type="checkbox"
                  aria-label={`${l.name} auswählen`}
                  checked={isSelected}
                  onChange={(e) => onSelect?.(l.id, e.target.checked)}
                />
              </label>
            )}
            {showImage && <LiquidImage liquid={l} tags={tags} size="thumb" />}
            <button type="button" className="row__open" data-open={l.id} onClick={() => onOpen(l)}>
              <span className="row__name label-type" title={l.name}>
                {l.name}
              </span>
              {(sub || num || ids?.length) && (
                <span className="row__sub">
                  {sub}
                  {num && <span className="num">{num}</span>}
                  {ids?.length ? <TagList ids={ids} tags={tags} max={2} /> : null}
                </span>
              )}
              {l.shelfLife && <ShelfMeter liquid={l} />}
            </button>
            <span className="row__end">
              {consumed && <Badge>Aufgebraucht</Badge>}
              {l.favorite && (
                <span className="fav-inline" role="img" aria-label="Favorit">
                  <Icon name="heartFilled" size="sm" />
                </span>
              )}
              {rating && (
                <Stars
                  value={Number(valueOf(l, rating.id)) || null}
                  max={rating.config.stars || 5}
                />
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
