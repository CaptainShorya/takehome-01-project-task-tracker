// "Today" as a calendar date in the company's timezone (APP_TIMEZONE), docs/spec.md section 8.4.
// Overdue is decided against this value, passed to SQL as a parameter, never with SQL now().
import { config } from './config.js';

export function today(now = new Date()) {
  // The 'en-CA' locale formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: config.appTimezone }).format(now);
}
