const TEHRAN_OFFSET_MS = 3.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SLA_MINUTES = 2 * 60;
const OPEN_HOUR = 9;
const CLOSE_HOUR = 17;

// getUTCDay(): 0=Sun, 1=Mon, 2=Tue, 3=Wed, 6=Sat
const OPEN_WEEKDAYS = new Set([6, 0, 1, 2, 3]);

const HOLIDAYS = new Set([
  '2026-03-21', '2026-03-22', '2026-03-23', '2026-03-24',
  '2026-04-01', '2026-04-02', '2026-04-14', '2026-05-28',
  '2026-06-04', '2026-06-05', '2026-06-26', '2026-06-27',
  '2026-08-06', '2026-08-14', '2026-08-16', '2026-08-23',
  '2026-09-01', '2026-11-15', '2026-12-24', '2027-01-07',
  '2027-01-25', '2027-02-11', '2027-03-01', '2027-03-11',
  '2027-03-12', '2027-03-20',
]);

/**
 * Business minutes remaining until the 2-business-hour SLA breaks
 * (Tehran Sat-Wed 09:00-17:00, minus holidays). Truncated toward zero;
 * 0 or negative means overdue.
 */
export function businessMinutesLeft(receivedAt: string, nowMs: number): number {
  const startMs = Date.parse(receivedAt);
  if (Number.isNaN(startMs)) {
    return 0;
  }
  if (nowMs <= startMs) {
    return SLA_MINUTES;
  }
  const startDay = Math.floor((startMs + TEHRAN_OFFSET_MS) / DAY_MS) * DAY_MS;
  const endDay = Math.floor((nowMs + TEHRAN_OFFSET_MS) / DAY_MS) * DAY_MS;
  let elapsedMs = 0;
  for (let day = startDay; day <= endDay; day += DAY_MS) {
    const date = new Date(day);
    const key = date.toISOString().slice(0, 10);
    if (!OPEN_WEEKDAYS.has(date.getUTCDay()) || HOLIDAYS.has(key)) {
      continue;
    }
    const open = day + OPEN_HOUR * 60 * 60 * 1000 - TEHRAN_OFFSET_MS;
    const close = day + CLOSE_HOUR * 60 * 60 * 1000 - TEHRAN_OFFSET_MS;
    const lo = Math.max(startMs, open);
    const hi = Math.min(nowMs, close);
    if (hi > lo) {
      elapsedMs += hi - lo;
    }
  }
  return Math.trunc(SLA_MINUTES - elapsedMs / 60_000);
}
