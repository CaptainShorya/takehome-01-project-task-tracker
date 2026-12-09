// "Today" as a calendar date in the company's timezone (APP_TIMEZONE), docs/spec.md section 8.4.
// Overdue is decided against this value, passed to SQL as a parameter, never with SQL now().
// Every function takes the current moment as an argument, so tests can pin the clock.
import { config } from './config.js';

export function today(now = new Date()) {
  // The 'en-CA' locale formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: config.appTimezone }).format(now);
}

/** A calendar date ('YYYY-MM-DD') plus a number of days. Plain calendar arithmetic, no timezone involved. */
export function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The Monday of the ISO week containing `date` (weeks run Monday to Sunday). */
export function weekStartOf(date) {
  const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(date, -((dayOfWeek + 6) % 7));
}

/** Everything the dashboard needs to know about "now": today, this week's Monday and Sunday. */
export function weekInfo(now = new Date()) {
  const todayDate = today(now);
  const weekStart = weekStartOf(todayDate);
  return { today: todayDate, weekStart, weekEnd: addDays(weekStart, 6), timezone: config.appTimezone };
}
