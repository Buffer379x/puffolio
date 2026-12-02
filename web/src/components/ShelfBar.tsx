import type { Liquid } from '../app/types';
import { ShelfMeter } from '../ui/display';
/** Older name of the shelf meter for callers of 0.4.1: the four steps of `ShelfMeter`. */
export function ShelfBar({ liquid }: { liquid: Liquid }) {
  return <ShelfMeter liquid={liquid} />;
}
