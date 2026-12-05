// Display formatting. Values stay unrounded in state; rounding happens only here.

const rp = new Intl.NumberFormat('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const chf = new Intl.NumberFormat('de-CH', { maximumFractionDigits: 0 });
const chfCents = new Intl.NumberFormat('de-CH', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const integer = new Intl.NumberFormat('de-CH', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('de-CH', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export const NOT_AVAILABLE = 'keine Daten';

/** "29.51" */
export function formatRpValue(value: number): string {
  return rp.format(value);
}

/** "29.51 Rp./kWh" */
export function formatRp(value: number | null | undefined): string {
  return value === null || value === undefined ? NOT_AVAILABLE : `${rp.format(value)} Rp./kWh`;
}

/** "CHF 1’343" (whole francs) or "CHF 111.96" with cents. */
export function formatChf(value: number, cents = false): string {
  return `CHF ${(cents ? chfCents : chf).format(value)}`;
}

/** "+CHF 73" / "−CHF 12" for differences. */
export function formatChfDelta(value: number): string {
  const sign = value > 0.5 ? '+' : value < -0.5 ? '−' : '±';
  return `${sign}CHF ${chf.format(Math.abs(value))}`;
}

/** "+5.8 %" / "−3.2 %" */
export function formatPercentDelta(value: number | null): string {
  if (value === null) return NOT_AVAILABLE;
  const rounded = Math.round(value * 10) / 10;
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '±';
  return `${sign}${oneDecimal.format(Math.abs(rounded))} %`;
}

/** "+1.62 Rp." for price differences */
export function formatRpDelta(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '±';
  return `${sign}${rp.format(Math.abs(rounded))} Rp.`;
}

/** "45 %" */
export function formatShare(value: number): string {
  return `${integer.format(Math.round(value * 100))} %`;
}

/** "4’500 kWh" */
export function formatKwh(value: number): string {
  return `${integer.format(value)} kWh`;
}

const TIME_ZONE = 'Europe/Zurich';
const dateTime = new Intl.DateTimeFormat('de-CH', {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const dateOnly = new Intl.DateTimeFormat('de-CH', {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
});

/** "5.12.2026, 08:49" */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

/** "5.12.2026" from "2026-12-05" */
export function formatDate(isoDate: string): string {
  return dateOnly.format(new Date(`${isoDate}T12:00:00Z`));
}
