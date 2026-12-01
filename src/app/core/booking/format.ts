import type { AppLocale } from '../i18n/catalogs';

export const BUSINESS_TIME_ZONE = 'America/Lima';

const NUMBER_LOCALE: Record<AppLocale, string> = { en: 'en-US', es: 'es-PE' };

const CURRENCY_PREFIX: Record<string, string> = { USD: 'US$', PEN: 'S/' };

/**
 * The one price format of the site, from an amount in minor units: `US$ 45`, `US$ 13.50`, `S/ 1,250`.
 * Decimals only when there are cents; the prefix is the same in both languages, as in Peru.
 */
export function formatMoney(cents: number, currency: string, locale: AppLocale): string {
  const whole = cents % 100 === 0;
  const amount = new Intl.NumberFormat(NUMBER_LOCALE[locale], {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100);
  return `${CURRENCY_PREFIX[currency] ?? currency}\u00a0${amount}`;
}

function lima(iso: string, options: Intl.DateTimeFormatOptions, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone: BUSINESS_TIME_ZONE, ...options }).format(
    new Date(iso),
  );
}

/** `YYYY-MM-DD` of an instant on the business calendar (America/Lima). */
export function limaDay(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(iso));
  const part = (type: string): string => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function limaTime(iso: string, locale: AppLocale): string {
  return lima(iso, { hour: '2-digit', minute: '2-digit', hour12: false }, NUMBER_LOCALE[locale]);
}

export function limaDateLong(iso: string, locale: AppLocale): string {
  return lima(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, NUMBER_LOCALE[locale]);
}

/** `Martes, 1 de diciembre de 2026`: for a date that starts a line (inside a sentence it stays lowercase). */
export function limaDateLine(iso: string, locale: AppLocale): string {
  const text = limaDateLong(iso, locale);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** `mar 15 dic` / `Tue, Dec 15` for the departure cards (no trailing dots). */
export function limaCardDay(iso: string, locale: AppLocale): string {
  const text = lima(iso, { weekday: 'short', day: 'numeric', month: 'short' }, NUMBER_LOCALE[locale]);
  return locale === 'es' ? text.replace(/[.,]/g, '') : text;
}

/** `YYYY-MM-DD` of a picker date, read in the visitor's local calendar. */
export function localDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** `YYYY-MM` for the month `offset` months after `from`. */
export function monthKey(from: Date, offset = 0): string {
  const shifted = new Date(from.getFullYear(), from.getMonth() + offset, 1);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}`;
}

/** `mm:ss` for a countdown. */
export function clock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * Fills `{percent}`, `{deposit}` and `{balance}` of a deposit sentence. The percent is read back from the API amounts
 * (the API applies its `depositPercent` setting), so the page never repeats that rule.
 */
export function depositText(template: string, totalCents: number, depositCents: number, money: (cents: number) => string): string {
  const percent = totalCents > 0 ? Math.round((depositCents * 100) / totalCents) : 0;
  return template
    .replace('{percent}', String(percent))
    .replace('{deposit}', money(depositCents))
    .replace('{balance}', money(totalCents - depositCents));
}
