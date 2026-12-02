import type { Field, Liquid, Tag } from '../../app/types';
import { Badge, LiquidImage, ShelfMeter } from '../../ui/display';
import { Icon } from '../../ui/icons';
import type { MenuItem } from '../../ui/overlays';
import { ActionsMenu, FavoriteToggle } from './LiquidCard';
import { CellValue, isConsumed, valueOf, valueText } from './cells';
import { useApp } from '../../app/state';

export const sortableTypes = ['text', 'number', 'rating', 'date', 'boolean'];

/**
 * The desktop list: a dense table, numbers right-aligned, one menu of actions per row.
 * The whole row opens the detail with the pointer; the name button is the keyboard target.
 */
export function LiquidTable({
  items,
  subtitle,
  columns,
  showImage,
  showShelf,
  tags = [],
  sort,
  direction,
  selected,
  onSelect,
  onSelectAll,
  onSort,
  onOpen,
  onFavorite,
  actionsFor,
  compact,
}: {
  items: Liquid[];
  /** The first text field, shown under the name instead of a column of its own. */
  subtitle?: Field;
  columns: Field[];
  showImage: boolean;
  showShelf: boolean;
  tags?: Tag[];
  sort: string;
  direction: string;
  selected: string[];
  /** Without it (visitors) there are no check boxes. */
  onSelect?: (id: string, checked: boolean) => void;
  onSelectAll?: (checked: boolean) => void;
  onSort: (key: string) => void;
  onOpen: (liquid: Liquid) => void;
  onFavorite?: (liquid: Liquid) => void;
  actionsFor?: (liquid: Liquid) => MenuItem[];
  /** Lower rows ("Kompakte Zeilen"). */
  compact?: boolean;
}) {
  const { preferences } = useApp();
  const statusField = preferences.roles.status;
  const selectable = !!onSelect;
  const header = (key: string | undefined, label: string, field?: Field) => {
    const active = !!key && sort === key;
    return (
      <th
        key={field?.id ?? label}
        scope="col"
        className={
          key === 'name'
            ? 'table__namehead'
            : field?.type === 'number'
              ? 'num'
              : key === 'shelf'
                ? 'table__shelf'
                : undefined
        }
        data-type={field?.type}
        aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : undefined}
      >
        {key ? (
          <button
            type="button"
            className="table__sort"
            data-active={active}
            onClick={() => onSort(key)}
          >
            {label}
            {active && <Icon name={direction === 'asc' ? 'chevronUp' : 'chevronDown'} size="sm" />}
          </button>
        ) : (
          label
        )}
      </th>
    );
  };
  const all = items.length > 0 && items.every((l) => selected.includes(l.id));
  const some = !all && items.some((l) => selected.includes(l.id));
  return (
    <div className="table-wrap">
      <table className={'table' + (compact ? ' table--compact' : '')}>
        <caption className="visually-hidden">Liquids, {items.length} Einträge</caption>
        <thead>
          <tr>
            {selectable && (
              <th className="table__check" scope="col">
                <label className="check">
                  <input
                    type="checkbox"
                    aria-label="Alle auf dieser Seite auswählen"
                    checked={all}
                    ref={(el) => {
                      if (el) el.indeterminate = some;
                    }}
                    onChange={(e) => onSelectAll?.(e.target.checked)}
                  />
                </label>
              </th>
            )}
            {header('name', 'Liquid')}
            {columns.map((f) =>
              header(sortableTypes.includes(f.type) ? 'field:' + f.id : undefined, f.label, f),
            )}
            {showShelf && header('shelf', 'Haltbarkeit')}
            <th className="table__actions" scope="col">
              <span className="visually-hidden">Aktionen</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((l) => {
            const consumed = isConsumed(l, preferences);
            const isSelected = selected.includes(l.id);
            const sub = subtitle && valueText(subtitle, valueOf(l, subtitle.id));
            return (
              <tr
                key={l.id}
                aria-selected={(selectable && isSelected) || undefined}
                className={consumed ? 'is-consumed' : undefined}
                onClick={(e) => {
                  if (
                    (e.target as HTMLElement).closest(
                      'button, a, input, label, select, [role="menu"]',
                    )
                  )
                    return;
                  onOpen(l);
                }}
              >
                {selectable && (
                  <td className="table__check">
                    <label className="check">
                      <input
                        type="checkbox"
                        aria-label={`${l.name} auswählen`}
                        checked={isSelected}
                        onChange={(e) => onSelect?.(l.id, e.target.checked)}
                      />
                    </label>
                  </td>
                )}
                <th scope="row" className="table__rowhead">
                  <span className="cell-liquid">
                    {showImage && <LiquidImage liquid={l} tags={tags} size="sm" />}
                    <span className="cell-liquid__text">
                      <button
                        type="button"
                        className="cell-liquid__name"
                        data-open={l.id}
                        onClick={() => onOpen(l)}
                      >
                        {l.name}
                      </button>
                      {sub && <span className="cell-liquid__sub">{sub}</span>}
                    </span>
                    {consumed && !columns.some((f) => f.id === statusField) && (
                      <Badge>Aufgebraucht</Badge>
                    )}
                  </span>
                </th>
                {columns.map((f) => (
                  <td key={f.id} className={f.type === 'number' ? 'num' : undefined} data-type={f.type}>
                    <CellValue field={f} liquid={l} tags={tags} status={f.id === statusField} />
                  </td>
                ))}
                {showShelf && (
                  <td className="table__shelf">
                    {l.shelfLife ? (
                      <ShelfMeter liquid={l} />
                    ) : (
                      <span className="muted">
                        <span aria-hidden="true">—</span>
                        <span className="visually-hidden">Keine Haltbarkeit</span>
                      </span>
                    )}
                  </td>
                )}
                <td className="table__actions">
                  {onFavorite || actionsFor ? (
                    <span className="row-actions">
                      {onFavorite && (
                        <FavoriteToggle
                          liquid={l}
                          onToggle={() => onFavorite(l)}
                          className={
                            'btn btn--ghost btn--icon btn--sm fav-toggle' +
                            (l.favorite ? '' : ' reveal-row')
                          }
                        />
                      )}
                      {actionsFor && (
                        <ActionsMenu
                          liquid={l}
                          items={actionsFor(l)}
                          className="btn btn--ghost btn--icon btn--sm"
                        />
                      )}
                    </span>
                  ) : (
                    l.favorite && (
                      <span className="fav-inline" role="img" aria-label="Favorit">
                        <Icon name="heartFilled" size="sm" />
                      </span>
                    )
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
