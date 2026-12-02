import type { Liquid } from '../app/types';

const nf = (digits = 0) =>
  new Intl.NumberFormat('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: digits });
/** A count or measure for display ("1.234", "3,5"). Field values use features/fields/values. */
export const formatNumber = (n: number, digits = 1) => nf(digits).format(n);
export const plural = (n: number, one: string, many: string) =>
  `${formatNumber(n, 1)} ${n === 1 ? one : many}`;

/** Initials on the drawn bottle's label: the first letters of the first two words. */
export function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toLocaleUpperCase('de') || '?'
  );
}

export type ShelfStep = 'good' | 'fair' | 'low' | 'expired';
export interface Shelf {
  percent: number;
  until: string;
  step: ShelfStep;
  label: string;
}

/** The four shelf steps shared by every meter and the overview chart (DESIGN_SYSTEM.md). */
export function shelfStep(percent: number, expired: boolean): ShelfStep {
  if (expired) return 'expired';
  return percent < 20 ? 'low' : percent < 50 ? 'fair' : 'good';
}

/** The server derives the remaining shelf life; this only names its step. */
export function shelfOf(liquid: Liquid): Shelf | null {
  const life = liquid.shelfLife;
  if (!life) return null;
  const step = shelfStep(life.percent, life.expired);
  return {
    percent: life.percent,
    until: life.expiresOn,
    step,
    label: step === 'expired' ? 'Abgelaufen' : `${life.percent} %`,
  };
}

export const SHELF_STEPS: { step: ShelfStep; label: string; token: string }[] = [
  { step: 'good', label: 'Mindestens 50 %', token: 'var(--shelf-good)' },
  { step: 'fair', label: '20 bis 49 %', token: 'var(--shelf-fair)' },
  { step: 'low', label: 'Unter 20 %', token: 'var(--shelf-low)' },
  { step: 'expired', label: 'Abgelaufen', token: 'var(--shelf-expired)' },
];
