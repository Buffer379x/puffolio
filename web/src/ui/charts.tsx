import { useState, type CSSProperties } from 'react';
import { formatNumber } from './format';

/*
 * Charts without a library. Rules (docs/DESIGN_SYSTEM.md, "Diagramme"):
 * - color follows the entity (tag palette color, shelf step, fixed series order), never rank
 * - every chart has a legend or direct labels with numbers, plus a table for screen readers
 * - thin marks, 4 px rounded data ends, 2 px surface gaps, hairline grid, text in text colors
 */
export interface Datum {
  key: string;
  label: string;
  value: number;
  color: string;
  onSelect?: () => void;
}

function SrTable({ caption, rows, unit = 'Anzahl' }: { caption: string; rows: { label: string; value: number }[]; unit?: string }) {
  return (
    <div className="visually-hidden">
    <table>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Kategorie</th>
          <th scope="col">{unit}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <th scope="row">{r.label}</th>
            <td>{r.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

/** Horizontal bars: the default for comparing a handful of categories (tags, options). */
/** `tags`: user tag colors are pastels; on light surfaces bars and swatches are deepened like tag dots. */
export function BarList({ data, caption, tags }: { data: Datum[]; caption: string; tags?: boolean }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className={'chart ' + (tags ? 'chart--tags' : '')}>
      <div className="bar-list" aria-hidden="true">
        {data.map((d) => {
          const Row = d.onSelect ? 'button' : 'div';
          return (
            <Row key={d.key} className="bar-list__row" onClick={d.onSelect} {...(d.onSelect ? { type: 'button', tabIndex: -1 } : {})}>
              <span className="bar-list__label">
                <span className="legend__swatch" style={{ '--swatch': d.color } as CSSProperties} />
                {d.label}
              </span>
              <span className="bar-list__track">
                <span className="bar-list__bar" style={{ width: (d.value / max) * 100 + '%', '--swatch': d.color } as CSSProperties} />
              </span>
              <span className="bar-list__value">{d.value}</span>
            </Row>
          );
        })}
      </div>
      <SrTable caption={caption} rows={data} />
      {data.some((d) => d.onSelect) && (
        <ul className="visually-hidden">
          {data.map((d) => (
            <li key={d.key}>
              <button type="button" onClick={d.onSelect}>
                {d.label} filtern ({d.value})
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Ring with the total in the middle and a legend with values. For parts of a whole. */
export function Donut({ data, caption, centerLabel }: { data: Datum[]; caption: string; centerLabel: string }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const [hover, setHover] = useState<string>();
  const r = 42;
  const c = 2 * Math.PI * r;
  const gap = data.length > 1 ? 2.2 : 0;
  let offset = 0;
  return (
    <div className="chart donut">
      <svg viewBox="0 0 100 100" className="donut__svg" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--chart-grid)" strokeWidth="11" />
        {data.map((d) => {
          const len = total ? (d.value / total) * c : 0;
          const seg = (
            <circle
              key={d.key}
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke={d.color}
              strokeWidth={hover === d.key ? 13 : 11}
              strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 50 50)"
              onPointerEnter={() => setHover(d.key)}
              onPointerLeave={() => setHover(undefined)}
              style={{ transition: 'stroke-width var(--duration-fast)' }}
            />
          );
          offset += len;
          return seg;
        })}
        <text x="50" y="49" textAnchor="middle" className="donut__total">
          {hover ? data.find((d) => d.key === hover)?.value : total}
        </text>
        <text x="50" y="62" textAnchor="middle" className="donut__label">
          {hover ? data.find((d) => d.key === hover)?.label : centerLabel}
        </text>
      </svg>
      <div className="legend">
        {data.map((d) => {
          const Row = d.onSelect ? 'button' : 'div';
          return (
            <Row key={d.key} className="legend__row" onClick={d.onSelect} onPointerEnter={() => setHover(d.key)} onPointerLeave={() => setHover(undefined)} {...(d.onSelect ? { type: 'button' } : {})}>
              <span className="legend__swatch" style={{ '--swatch': d.color } as CSSProperties} />
              <span>{d.label}</span>
              <span className="legend__value">{d.value}</span>
            </Row>
          );
        })}
      </div>
      <SrTable caption={caption} rows={data} />
    </div>
  );
}

/** Columns for counts over an ordered axis (months, star values). One series, no legend box. */
export function Columns({ data, caption, height = 132, summary }: { data: { key: string; label: string; value: number; tick?: boolean }[]; caption: string; height?: number; summary?: string }) {
  const [hover, setHover] = useState<number>();
  const max = Math.max(1, ...data.map((d) => d.value));
  const ticks = max <= 4 ? Array.from({ length: max + 1 }, (_, i) => i) : [0, Math.round(max / 2), max];
  const w = 100 / data.length;
  return (
    <div className="chart columns" style={{ '--chart-h': height + 'px' } as CSSProperties}>
      {summary && <p className="columns__summary">{summary}</p>}
      <div className="columns__plot" aria-hidden="true">
        <div className="columns__ticks">
          {ticks
            .slice()
            .reverse()
            .map((t) => (
              <span key={t} style={{ bottom: (t / max) * 100 + '%' }}>
                {t}
              </span>
            ))}
        </div>
        <div className="columns__area">
          {ticks.map((t) => (
            <span key={t} className="columns__grid" style={{ bottom: (t / max) * 100 + '%' }} />
          ))}
          {data.map((d, i) => (
            <span
              key={d.key}
              className="columns__slot"
              style={{ left: i * w + '%', width: w + '%' }}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(undefined)}
            >
              <span className={'columns__bar ' + (d.value ? '' : 'columns__bar--zero')} style={{ height: d.value ? (d.value / max) * 100 + '%' : '2px' }} />
              {hover === i && (
                <span className="chart__tip" style={{ left: '50%', bottom: (d.value / max) * 100 + '%', top: 'auto', transform: 'translate(-50%, -8px)' }}>
                  {d.label}: <strong>{formatNumber(d.value)}</strong>
                </span>
              )}
            </span>
          ))}
        </div>
        <div className="columns__labels">
          {data.map((d, i) => (
            <span key={d.key} style={{ left: i * w + w / 2 + '%' }}>
              {d.tick === false ? '' : d.label}
            </span>
          ))}
        </div>
      </div>
      <SrTable caption={caption} rows={data} />
    </div>
  );
}

/** One stacked bar of the four shelf steps, with a legend that carries the numbers. */
export function StackBar({ data, caption }: { data: Datum[]; caption: string }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  return (
    <div className="chart">
      <div className="stack-bar" aria-hidden="true">
        {data
          .filter((d) => d.value)
          .map((d) => (
            <span key={d.key} className="stack-bar__seg" style={{ width: (d.value / total) * 100 + '%', '--swatch': d.color } as CSSProperties} title={`${d.label}: ${d.value}`} />
          ))}
      </div>
      <div className="legend" style={{ marginTop: 'var(--space-3)' }}>
        {data.map((d) => {
          const Row = d.onSelect ? 'button' : 'div';
          return (
            <Row key={d.key} className="legend__row" onClick={d.onSelect} {...(d.onSelect ? { type: 'button' } : {})}>
              <span className="legend__swatch" style={{ '--swatch': d.color } as CSSProperties} />
              <span>{d.label}</span>
              <span className="legend__value">{d.value}</span>
            </Row>
          );
        })}
      </div>
      <SrTable caption={caption} rows={data} />
    </div>
  );
}
