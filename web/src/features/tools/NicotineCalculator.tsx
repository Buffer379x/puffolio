import { useState, type ChangeEvent, type CSSProperties } from 'react';
import { calculateNicotine, type NicotineInput, type NicotineResult } from './calculateNicotine';
import { Button, Field, UnitInput } from '../../ui/controls';
import { Notice, PageHeader, Panel } from '../../ui/display';
import { formatNumber } from '../../ui/format';

const empty: NicotineInput = { bottleMl: '', aromaMl: '', shotsMl: '', concentration: '' };
const LABELS: Record<keyof NicotineInput, string> = {
  bottleMl: 'Flaschenmenge',
  aromaMl: 'Aroma',
  shotsMl: 'Nikotinshots',
  concentration: 'Stärke der Shots',
};

/** Up to three decimals, the precision the calculation keeps, without trailing zeros. */
const num = (fixed: string) => formatNumber(Number(fixed), 3);
const ml = (fixed: string) => `${num(fixed)} ml`;

/**
 * Live calculation with the unchanged BigInt arithmetic of calculateNicotine. Its messages
 * name the field they belong to ("Aroma: …"), so each error is shown at its field.
 */
function evaluate(input: NicotineInput): {
  result?: NicotineResult;
  errors: Partial<Record<keyof NicotineInput, string>>;
} {
  // Aroma and shots may stay empty (0 ml); only the bottle is needed for a result.
  const filled = { ...input, aromaMl: input.aromaMl.trim() || '0', shotsMl: input.shotsMl.trim() || '0' };
  try {
    return { result: calculateNicotine(filled), errors: {} };
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Eingabe prüfen.';
    const errors: Partial<Record<keyof NicotineInput, string>> = {};
    const key = (Object.keys(LABELS) as (keyof NicotineInput)[]).find((k) =>
      message.startsWith(LABELS[k] + ':'),
    );
    if (key) errors[key] = message.slice(LABELS[key].length + 1).trim();
    else if (message.startsWith('Aroma und Nikotinshots')) errors.aromaMl = errors.shotsMl = message;
    else errors.bottleMl = message;
    return { errors };
  }
}

/** The mix as a filled bottle: base at the bottom, then aroma, then shots, in their shares. */
function MixBottle({
  parts,
  total,
  label,
}: {
  parts: { key: string; value: number; color: string }[];
  total: number;
  label: string;
}) {
  const body = 'M17 19h6l9 7a6 6 0 0 1 2 4.5V64a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6V30.5A6 6 0 0 1 8 26Z';
  const top = 24;
  const bottom = 70;
  let y = bottom;
  return (
    <svg className="mix-bottle" viewBox="0 0 40 72" role="img" aria-label={label}>
      <defs>
        <clipPath id="mix-clip">
          <path d={body} />
        </clipPath>
      </defs>
      <rect x="15" y="2" width="10" height="11" rx="2" fill="var(--text-2)" />
      <rect x="17" y="12" width="6" height="7" fill="var(--text-muted)" />
      <path d={body} fill="var(--surface-2)" />
      <g clipPath="url(#mix-clip)">
        {parts.map((p) => {
          const h = total ? ((bottom - top) * p.value) / total : 0;
          y -= h;
          return (
            <rect
              key={p.key}
              x="0"
              y={y}
              width="40"
              height={Math.max(0, h - (p.value ? 0.5 : 0))}
              fill={p.color}
            />
          );
        })}
      </g>
      <path d={body} fill="none" stroke="var(--border-strong)" strokeWidth="1" />
    </svg>
  );
}

export function NicotineCalculator() {
  const [input, setInput] = useState<NicotineInput>(empty);
  const [touched, setTouched] = useState<Partial<Record<keyof NicotineInput, boolean>>>({});
  const started = !!input.bottleMl.trim();
  const { result, errors } = started ? evaluate(input) : { result: undefined, errors: {} };
  const set = (k: keyof NicotineInput) => (e: ChangeEvent<HTMLInputElement>) =>
    setInput({ ...input, [k]: e.target.value });
  const blur = (k: keyof NicotineInput) => () => setTouched({ ...touched, [k]: true });
  // An error shows once the field has content or was left; empty fields never shout.
  const err = (k: keyof NicotineInput) =>
    touched[k] || input[k].trim() ? (errors as Record<string, string>)[k] : undefined;
  const total = result ? Number(result.finalMl) : 0;
  const parts = result
    ? [
        { key: 'base', label: 'Base', fixed: result.baseMl, color: 'var(--series-1)' },
        { key: 'aroma', label: 'Aroma', fixed: input.aromaMl.trim() || '0', color: 'var(--series-2)' },
        { key: 'shots', label: 'Nikotinshots', fixed: input.shotsMl.trim() || '0', color: 'var(--series-3)' },
      ].map((p) => ({ ...p, fixed: p.fixed.replace(',', '.'), value: Number(p.fixed.replace(',', '.')) }))
    : [];
  return (
    <div className="calculator">
      <PageHeader
        title="Nikotinrechner"
        meta="Wie viel Base in die Flasche gehört und wie stark die Mischung wird."
      />
      <div className="calculator__grid">
        <Panel title="Mischung">
          <form className="stack-4" onSubmit={(e) => e.preventDefault()} noValidate>
            <Field
              label="Flaschenmenge"
              hint="Fertige Menge, einschließlich Aroma und Shots."
              error={err('bottleMl')}
            >
              {(b) => (
                <UnitInput
                  {...b}
                  unit="ml"
                  value={input.bottleMl}
                  onChange={set('bottleMl')}
                  onBlur={blur('bottleMl')}
                />
              )}
            </Field>
            <Field label="Aroma" error={err('aromaMl')}>
              {(b) => (
                <UnitInput
                  {...b}
                  unit="ml"
                  value={input.aromaMl}
                  onChange={set('aromaMl')}
                  onBlur={blur('aromaMl')}
                  placeholder="0"
                />
              )}
            </Field>
            <div className="calculator__pair">
              <Field label="Nikotinshots" error={err('shotsMl')}>
                {(b) => (
                  <UnitInput
                    {...b}
                    unit="ml"
                    value={input.shotsMl}
                    onChange={set('shotsMl')}
                    onBlur={blur('shotsMl')}
                    placeholder="0"
                  />
                )}
              </Field>
              <Field label="Stärke der Shots" error={err('concentration')}>
                {(b) => (
                  <UnitInput
                    {...b}
                    unit="mg/ml"
                    value={input.concentration}
                    onChange={set('concentration')}
                    onBlur={blur('concentration')}
                  />
                )}
              </Field>
            </div>
            <div className="inline-list">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setInput(empty);
                  setTouched({});
                }}
              >
                Zurücksetzen
              </Button>
            </div>
          </form>
        </Panel>
        <Panel
          title="Ergebnis"
          subtitle={result ? 'Rechnet beim Tippen mit.' : undefined}
          className="calculator__result"
        >
          <div role="status" aria-live="polite" aria-atomic="false">
            {result ? (
              <div className="stack-5">
                <div className="calc-hero">
                  <div className="calc-hero__item">
                    <span className="stat__label">Base hinzufügen</span>
                    <span className="calc-hero__value num">
                      {num(result.baseMl)}
                      <span className="stat__unit">ml</span>
                    </span>
                  </div>
                  <div className="calc-hero__item">
                    <span className="stat__label">Nikotinstärke</span>
                    <span className="calc-hero__value num">
                      {num(result.strengthMgMl)}
                      <span className="stat__unit">mg/ml</span>
                    </span>
                  </div>
                </div>
                <div className="calc-mix">
                  <MixBottle
                    parts={parts}
                    total={total}
                    label={`Anteile: ${parts.map((p) => `${p.label} ${ml(p.fixed)}`).join(', ')}`}
                  />
                  <div className="legend calc-legend">
                    {parts.map((p) => (
                      <div key={p.key} className="legend__row">
                        <span
                          className="legend__swatch"
                          style={{ '--swatch': p.color } as CSSProperties}
                        />
                        <span>{p.label}</span>
                        <span className="legend__value">
                          {ml(p.fixed)}
                          <span className="muted">
                            {' '}
                            ({formatNumber(total ? (p.value / total) * 100 : 0, 0)} %)
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <dl className="facts">
                  <div className="facts__item">
                    <dt>Fertige Menge</dt>
                    <dd className="num">{ml(result.finalMl)}</dd>
                  </div>
                  <div className="facts__item">
                    <dt>Nikotin gesamt</dt>
                    <dd className="num">{num(result.totalNicotineMg)}&nbsp;mg</dd>
                  </div>
                </dl>
              </div>
            ) : (
              <Notice tone="neutral" title="Noch kein Ergebnis">
                {!started
                  ? 'Flaschenmenge, Aroma, Shots und ihre Stärke eingeben.'
                  : (Object.keys(errors) as (keyof NicotineInput)[]).some((k) => err(k))
                    ? 'Die markierten Felder links korrigieren.'
                    : `${(Object.keys(errors) as (keyof NicotineInput)[]).map((k) => LABELS[k]).join(' und ')} eingeben.`}
              </Notice>
            )}
          </div>
          <details className="calc-help">
            <summary>So wird gerechnet</summary>
            <p>
              Die Flaschenmenge ist die fertige Menge. Base = Flaschenmenge − Aroma − Shots.
              Nikotinstärke = Shots × Stärke der Shots ÷ Flaschenmenge. Aroma und Base gelten als
              nikotinfrei, alle Shots haben dieselbe Stärke. Gerechnet wird mit drei
              Nachkommastellen; Volumenänderungen beim Mischen bleiben unberücksichtigt.
            </p>
          </details>
        </Panel>
      </div>
    </div>
  );
}
