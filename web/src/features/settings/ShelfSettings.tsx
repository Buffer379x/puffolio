import { useState } from 'react';
import { useApp, useAction, useDirty } from '../../app/state';
import type { Liquid, Preferences } from '../../app/types';
import { ErrorMessage } from '../../components/ui';
import { Button, Field, Input, Select } from '../../ui/controls';
import { Panel, ShelfMeter } from '../../ui/display';
import { SHELF_STEPS } from '../../ui/format';
import { useToast } from '../../ui/overlays';
import { formatDate } from '../fields/values';
import { useHeadingLevel } from './headingLevel';

interface Draft {
  amount: string;
  unit: 'years' | 'months';
  purchase: string;
  shelfOverride: string;
  /** "<status field id>|<option id>", or empty. */
  consumed: string;
}

function fromPreferences(p: Preferences): Draft {
  const stored = p.shelfLifeMonths || 0;
  const yearly = stored % 12 === 0;
  return {
    amount: stored ? String(yearly ? stored / 12 : stored) : '0',
    unit: yearly ? 'years' : 'months',
    purchase: p.roles.purchase || '',
    shelfOverride: p.roles.shelfOverride || '',
    consumed: p.consumedOption ? (p.roles.status || '') + '|' + p.consumedOption : '',
  };
}

/** Months from the draft, or undefined when it is not a whole number from 0 to 1200. */
export function draftMonths(amount: string, unit: 'years' | 'months') {
  const raw = amount.trim();
  if (!/^\d+$/.test(raw)) return undefined;
  const months = Number(raw) * (unit === 'years' ? 12 : 1);
  return months <= 1200 ? months : undefined;
}

const addMonths = (iso: string, months: number) => {
  const d = new Date(iso + 'T12:00:00');
  d.setMonth(d.getMonth() + months);
  return d.toLocaleDateString('sv');
};

// ShelfMeter reads the liquid only for a default; the example passes its own values.
const sample = {} as Liquid;

/**
 * Default storage time, the date it counts from, the per-liquid override and the status that
 * means used up. One draft, saved together.
 */
export function ShelfSettings() {
  const level = useHeadingLevel();
  const { fields, preferences, savePreferences } = useApp();
  const toast = useToast();
  const initial = fromPreferences(preferences);
  const [d, setD] = useState<Draft>(initial);
  const a = useAction();
  const dirty = JSON.stringify(d) !== JSON.stringify(initial);
  useDirty(dirty);
  const months = draftMonths(d.amount, d.unit);
  const dates = fields.filter((f) => !f.archived && f.type === 'date');
  const numbers = fields.filter((f) => !f.archived && f.type === 'number');
  const statusOptions = fields
    .filter((f) => !f.archived && f.type === 'select')
    .flatMap((f) =>
      (f.config.options || []).map((o) => ({ value: f.id + '|' + o.id, label: `${f.label}: ${o.label}` })),
    );
  const today = new Date().toLocaleDateString('sv');
  const until = months ? addMonths(today, months) : today;
  const purchaseField = dates.find((f) => f.id === d.purchase);
  const save = () =>
    void a.run(async () => {
      if (months === undefined) return;
      const [status, option] = d.consumed.split('|');
      await savePreferences({
        shelfLifeMonths: months,
        roles: {
          ...preferences.roles,
          purchase: d.purchase,
          shelfOverride: d.shelfOverride,
          status: status || '',
        },
        consumedOption: option || '',
      });
      toast('Haltbarkeit gespeichert');
    });
  return (
    <Panel
      title="Regeln"
      headingLevel={level}
      footer={
        <>
          {dirty && <Button onClick={() => setD(initial)}>Verwerfen</Button>}
          <Button
            variant="primary"
            type="submit"
            form="shelf-form"
            disabled={!dirty || months === undefined}
            loading={a.busy}
          >
            Speichern
          </Button>
        </>
      }
    >
      <form
        id="shelf-form"
        className="stack-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (dirty && !a.busy) save();
        }}
      >
        <div className="form-grid">
          <Field
            label="Standardhaltedauer"
            hint={
              months === undefined
                ? undefined
                : d.shelfOverride
                  ? '0 schaltet den Standard ab; eigene Haltedauern gelten weiter.'
                  : '0 schaltet die Haltbarkeit ab.'
            }
            error={months === undefined ? 'Ganze Zahl eingeben, höchstens 100 Jahre.' : undefined}
          >
            {(b) => (
              <span className="field__row">
                <Input
                  {...b}
                  className="num shelf-amount"
                  inputMode="numeric"
                  value={d.amount}
                  onChange={(e) => setD({ ...d, amount: e.target.value })}
                />
                <Select
                  aria-label="Einheit der Haltedauer"
                  className="shelf-unit"
                  value={d.unit}
                  onChange={(e) => setD({ ...d, unit: e.target.value as Draft['unit'] })}
                >
                  <option value="years">Jahre</option>
                  <option value="months">Monate</option>
                </Select>
              </span>
            )}
          </Field>
          <Field label="Gerechnet ab" hint="Datumsfeld, an dem die Haltbarkeit beginnt.">
            {(b) => (
              <Select {...b} value={d.purchase} onChange={(e) => setD({ ...d, purchase: e.target.value })}>
                <option value="">Nicht zugeordnet</option>
                {dates.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Eigene Haltedauer je Liquid" hint="Zahlenfeld in Monaten; überschreibt den Standard.">
            {(b) => (
              <Select
                {...b}
                value={d.shelfOverride}
                onChange={(e) => setD({ ...d, shelfOverride: e.target.value })}
              >
                <option value="">Keine</option>
                {numbers.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                    {f.config.unit ? ` (${f.config.unit})` : ''}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Gilt als aufgebraucht" hint="Diese Liquids zeigen keine Haltbarkeit mehr.">
            {(b) => (
              <Select {...b} value={d.consumed} onChange={(e) => setD({ ...d, consumed: e.target.value })}>
                <option value="">Nie</option>
                {statusOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <div className="shelf-example">
          <p className="shelf-example__label">So sieht es aus</p>
          <p className="section-text">
            {months === undefined
              ? 'Mit einer gültigen Dauer steht hier ein Beispiel.'
              : !purchaseField
                ? 'Ohne Datumsfeld zeigt kein Liquid eine Haltbarkeit.'
                : !months
                  ? d.shelfOverride
                    ? 'Ohne Standard zeigen nur Liquids mit eigener Haltedauer eine Haltbarkeit.'
                    : 'Die Haltbarkeit ist abgeschaltet. Kacheln, Liste und Übersicht zeigen keine.'
                  : `Ein heute gekauftes Liquid ist bis ${formatDate(until)} haltbar.`}
          </p>
          <div className="shelf-example__steps">
            {SHELF_STEPS.map((st, i) => {
              const percent = [80, 35, 12, 0][i];
              return (
                <div key={st.step} className="shelf-example__step">
                  <ShelfMeter
                    liquid={sample}
                    shelf={{
                      step: st.step,
                      percent,
                      until,
                      label: st.step === 'expired' ? 'Abgelaufen' : `${percent} %`,
                    }}
                  />
                  <span className="field__hint">{st.label}</span>
                </div>
              );
            })}
          </div>
        </div>
        <ErrorMessage error={a.error} />
      </form>
    </Panel>
  );
}
