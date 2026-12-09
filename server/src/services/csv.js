// Writes rows as a CSV file Excel opens correctly (docs/spec.md section 4.7).

// A cell that starts with one of these can be run as a formula by Excel, so it gets a ' in front.
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value) {
  let text = String(value ?? '');
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** UTF-8 with a byte order mark (so Excel reads accents correctly), CRLF line ends, RFC 4180 quoting. */
export function toCsv(header, rows) {
  return `﻿${[header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}
