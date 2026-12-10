const TZ = "Asia/Kolkata";

export function nowIst(): Date {
  return new Date(new Date().toLocaleString("en-US", { timeZone: TZ }));
}

export function istDateKey(date = nowIst()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Calendar date in India for a real UTC instant. */
export function istKeyFromInstant(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function istMidnight(dateKey: string) {
  return new Date(`${dateKey}T00:00:00+05:30`);
}

/** Weekday for a YYYY-MM-DD service date, independent of the server timezone. */
export function weekdayKey(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12)).toLocaleDateString("en-US", {
    weekday: "long",
    timeZone: "UTC",
  }).toUpperCase();
}

export function istMonthKey(date: Date = nowIst()) {
  const ist = new Date(date.toLocaleString("en-US", { timeZone: TZ }));
  return `${ist.getFullYear()}-${String(ist.getMonth() + 1).padStart(2, "0")}`;
}

export function parseIstDateTime(dateKey: string, hours: number, minutes: number) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const asIst = new Date(Date.UTC(y, m - 1, d, hours - 5, minutes - 30, 0));
  return asIst;
}

export function addDaysKey(dateKey: string, days: number) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function monthRangeIst(year: number, month: number) {
  const start = new Date(Date.UTC(year, month - 1, 1, -5, -30, 0));
  const end = new Date(Date.UTC(year, month, 1, -5, -30, 0));
  return { start, end };
}

export function formatIst(date: Date, opts?: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: TZ,
    dateStyle: "medium",
    timeStyle: "short",
    ...opts,
  }).format(date);
}

export { TZ as IST_TIMEZONE };
