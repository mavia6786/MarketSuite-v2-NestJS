// Shop owners think in local calendar months, the server may run in UTC.
// TZ_OFFSET_MINUTES: minutes ahead of UTC (Pakistan = 300).
export const OFFSET = Number(process.env.TZ_OFFSET_MINUTES ?? 300);

/** [start, end) of a local calendar month, as real instants */
export function monthRange(year: number, month: number) {
  return {
    start: new Date(Date.UTC(year, month - 1, 1) - OFFSET * 60000),
    end: new Date(Date.UTC(year, month, 1) - OFFSET * 60000),
  };
}

/** local {year, month, day} of an instant */
export function localParts(date: Date | string | number) {
  const d = new Date(new Date(date).getTime() + OFFSET * 60000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** 'YYYY-MM-DD' (or Date) -> UTC midnight of that calendar day (timezone-safe key for attendance/advances) */
export function toDay(date: Date | string): Date {
  const str = typeof date === 'string' ? date.slice(0, 10) : new Date(date).toISOString().slice(0, 10);
  const [y, m, d] = str.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** UTC range for a calendar month of "day keyed" records */
export function dayRange(year: number, month: number) {
  return { start: new Date(Date.UTC(year, month - 1, 1)), end: new Date(Date.UTC(year, month, 1)) };
}

export const daysInMonth = (year: number, month: number): number => new Date(year, month, 0).getDate();
