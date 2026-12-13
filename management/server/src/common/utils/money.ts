// Money policy: amounts are stored as Numbers with exactly 2 decimals (PKR rupees.paisa).
// ALL arithmetic goes through these helpers, which compute in INTEGER paisa so 0.1 + 0.2 style drift
// can never accumulate, and always round half-up at the boundary.
export const toMinor = (v: unknown): number => Math.round((Number(v) + Number.EPSILON) * 100);
export const fromMinor = (m: number): number => Math.round(m) / 100;
export const round2 = (v: unknown): number => fromMinor(toMinor(v));

export const add = (...vals: unknown[]): number => fromMinor(vals.reduce<number>((s, v) => s + toMinor(v), 0));
export const sub = (a: unknown, b: unknown): number => fromMinor(toMinor(a) - toMinor(b));
export const sum = <T>(arr: T[], pick: (x: T) => unknown = (x) => x): number =>
  fromMinor(arr.reduce((s, x) => s + toMinor(pick(x)), 0));
/** amount x quantity */
export const mul = (amount: unknown, qty: unknown): number => fromMinor(Math.round(toMinor(amount) * Number(qty)));
/** percentage of an amount, e.g. pct(1000, 17) -> 170 */
export const pct = (amount: unknown, percent: unknown): number =>
  fromMinor(Math.round((toMinor(amount) * Number(percent)) / 100));
export const isMoney = (v: unknown): boolean =>
  typeof v === 'number' && Number.isFinite(v) && toMinor(v) / 100 === v;
