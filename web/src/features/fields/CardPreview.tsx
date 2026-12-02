import { useApp } from '../../app/state';
import { cardLayout } from '../liquids/cardLayout';
import { LiquidCard } from '../liquids/LiquidCard';
import { useHeadingLevel } from '../settings/headingLevel';
import { cardOrder, previewLiquid } from './previewLiquid';
const ignore = () => undefined;
/**
 * The real card with sample values. Field changes save at once, so it follows by itself.
 * Beside the matrix it stays in view while the list scrolls and scrolls itself when taller
 * than the window (settings.css).
 */
export function CardPreview() {
  const { fields, preferences } = useApp();
  const H = useHeadingLevel() === 2 ? 'h2' : 'h3';
  const layout = cardLayout(fields, preferences);
  const today = new Date().toLocaleDateString('sv');
  const { liquid, tags } = previewLiquid(fields, preferences, today);
  const hidden = fields.filter(
    (f) => !f.archived && f.visibility.grid && !preferences.gridFields.includes(f.id),
  );
  return (
    <section className="card-preview" aria-labelledby="card-preview-title">
      <H id="card-preview-title" className="card-preview__title">
        Kachelvorschau
      </H>
      <div className="card-preview__card liquid-grid" inert>
        <LiquidCard liquid={liquid} layout={layout} tags={tags} onOpen={ignore} onFavorite={ignore} />
      </div>
      <p className="field__hint">
        Beispielkachel mit einem Wert in jedem Feld. Ändert sich mit jedem Häkchen.
      </p>
      {hidden.length > 0 && (
        <p className="field__hint">
          In der Sammlung unter „Anzeige“ ausgeblendet: {hidden.map((f) => f.label).join(', ')}
        </p>
      )}
      <details className="card-preview__order">
        <summary id="card-preview-order">Reihenfolge</summary>
        <ol aria-labelledby="card-preview-order">
          {cardOrder(layout).map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ol>
      </details>
    </section>
  );
}
