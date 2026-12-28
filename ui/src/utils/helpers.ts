import { Colors } from '../constants/theme';

// ── Date formatting ───────────────────────────────────────────────────────────
// Event/API instants are UTC ISO strings (`…Z`). `formatLocalDateInput` / `fmtTime` interpret in the
// system timezone. For explicit naming, see `utils/datetimeUtc.ts`.

/** Local calendar `YYYY-MM-DD` from a `Date` or from a UTC ISO string (displays in system TZ). */
export function formatLocalDateInput(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d;
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Same as {@link formatLocalDateInput} but with `/` separators (e.g. `2026/04/11`). */
export function formatLocalDateYmdSlashes(d: Date | string): string {
  return formatLocalDateInput(d).replace(/-/g, '/');
}

const DAYS_SHORT  = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const DAYS_FULL   = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const MONTHS_S    = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONTHS_F    = ['January','February','March','April','May','June','July','August','September','October','November','December'];

export function fmtTime(d: Date): string {
  let h = d.getHours(), m = d.getMinutes();
  const ap = h < 12 ? 'AM' : 'PM';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2,'0')} ${ap}`;
}

export function fmtDateFull(d: Date): string {
  return `${DAYS_FULL[d.getDay()]}, ${MONTHS_F[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function fmtDateShort(d: Date): string {
  return `${MONTHS_S[d.getMonth()]} ${d.getDate()}`;
}

export function fmtMonthShort(d: Date): string {
  return MONTHS_S[d.getMonth()].toUpperCase();
}

export function fmtMonthFull(d: Date): string {
  return MONTHS_F[d.getMonth()];
}

export function dayShort(d: Date): string { return DAYS_SHORT[d.getDay()]; }
export function dayFull(d: Date): string  { return DAYS_FULL[d.getDay()]; }

export function dDiff(d: Date): number {
  return Math.ceil(
    (new Date(d.toDateString()).getTime() - new Date(new Date().toDateString()).getTime()) / 86400000
  );
}

export function isToday(d: Date): boolean {
  const t = new Date();
  return d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth() && d.getDate() === t.getDate();
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function timeAgo(d: Date): string {
  const m = Math.floor((Date.now() - d.getTime()) / 60000);
  if (m < 1)    return 'just now';
  if (m < 60)   return `${m}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h`;
  return `${Math.floor(m / 1440)}d`;
}

/**
 * Format stored filter datetime (`YYYY-MM-DD HH:mm`, local wall time) for chip display:
 * 12-hour clock, AM/PM, **zero-padded hour and minute** (`09:05 PM`) so labels share stable width.
 */
export function formatFilterDatetimeTwelveHour(storage: string): string {
  const t = storage.trim();
  if (!t) return storage;
  const [datePart, timePart] = t.split(' ');
  if (!datePart || !timePart) return storage;
  const dp = datePart.split('-');
  if (dp.length !== 3) return storage;
  const [ys, ms, ds] = dp;
  const y = Number(ys);
  const mo = Number(ms);
  const d = Number(ds);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return storage;
  const [hs, mins] = timePart.split(':');
  const hh = Number(hs) || 0;
  const mm = Number(mins) || 0;
  const dt = new Date(y, mo - 1, d, hh, mm, 0, 0);
  if (Number.isNaN(dt.getTime())) return storage;
  const ampm = dt.getHours() >= 12 ? 'PM' : 'AM';
  let h12 = dt.getHours() % 12;
  if (h12 === 0) h12 = 12;
  const hStr = String(h12).padStart(2, '0');
  const mmStr = String(dt.getMinutes()).padStart(2, '0');
  return `${datePart} ${hStr}:${mmStr} ${ampm}`;
}

// ── Color helpers ────────────────────────────────────────────────────────────
/** Convert HSL to hex. h 0–360, s and l 0–100. */
export function hslToHex(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const x = a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round((l - x) * 255);
  };
  const r = f(0), g = f(8), b = f(4);
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}

/** Parse input to #RRGGBB or null if invalid. */
export function normalizeHex(input: string): string | null {
  const m = /^#?([a-f\d]{6})$/i.exec((input || '').trim());
  return m ? '#' + m[1].toLowerCase() : null;
}

// ── Group theme from name (when user-specific color not set) ──────────────────
/** Hash group name to a hue and return a stable hex color (any hue, fixed saturation/lightness). */
export function getDefaultGroupThemeFromName(groupName: string): string {
  const hash = [...(groupName || '')].reduce((acc, c) => acc + c.charCodeAt(0) * 31, 0);
  const hue = Math.abs(hash) % 360;
  return hslToHex(hue, 65, 55);
}

// ── Group helpers ─────────────────────────────────────────────────────────────
export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const raw = (hex || '').trim();
  const short = /^#?([a-f\d])([a-f\d])([a-f\d])$/i.exec(raw);
  if (short) {
    return {
      r: parseInt(short[1] + short[1], 16),
      g: parseInt(short[2] + short[2], 16),
      b: parseInt(short[3] + short[3], 16),
    };
  }
  const long = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})?$/i.exec(raw);
  if (!long) return null;
  return {
    r: parseInt(long[1], 16),
    g: parseInt(long[2], 16),
    b: parseInt(long[3], 16),
  };
}

function toHex2(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
}

/**
 * Opaque #RRGGBB tint of `hex` over the current surface.
 * Android drops `rgba()` / `#RRGGBBAA` on borders, headers, and gesture-handler buttons.
 */
export function groupColorWithOpacity(hex: string, opacity: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex || '#EC4899';
  const base = hexToRgb(Colors.surface) ?? { r: 255, g: 255, b: 255 };
  const t = Math.max(0, Math.min(1, opacity));
  return `#${toHex2(rgb.r * t + base.r * (1 - t))}${toHex2(rgb.g * t + base.g * (1 - t))}${toHex2(rgb.b * t + base.b * (1 - t))}`;
}

/** Border radius for group avatar wrapper - matches My Groups (12 for 44px). */
export function groupAvatarBorderRadius(size: number): number {
  return Math.round(size * 12 / 44);
}

export function getGroupColor(colorHex?: string) {
  const hex = colorHex || '#EC4899';
  return {
    dot: hex,
    cal: hex,
    row: groupColorWithOpacity(hex, 0.08),
    label: groupColorWithOpacity(hex, 0.15),
    fill: groupColorWithOpacity(hex, 0.05),
    text: hex,
  };
}

// ── Avatar color ──────────────────────────────────────────────────────────────
export function avatarColor(name: string): string {
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0) * 41, 0) % 360;
  return `hsl(${hue}, 45%, 58%)`;
}

// ── Unique ID ─────────────────────────────────────────────────────────────────
export function uid(): string {
  return Math.random().toString(36).slice(2, 9);
}

// ── Days in month ─────────────────────────────────────────────────────────────
export function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

export function firstDayOfMonth(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

// ── RSVP / waitlist ─────────────────────────────────────────────────────────
type RsvpForWaitlistOrder = { userId: string; status: string; createdAt: string };

/** 1-based queue position; order matches server waitlist promotion (FIFO by createdAt). */
export function getMyWaitlistPosition(
  rsvps: RsvpForWaitlistOrder[] | undefined,
  meId: string | undefined,
): number | null {
  if (!meId || !rsvps?.length) return null;
  const waitlisted = rsvps.filter((r) => r.status === 'waitlist');
  if (!waitlisted.some((r) => r.userId === meId)) return null;
  const t = (r: RsvpForWaitlistOrder) => {
    const ms = new Date(r.createdAt).getTime();
    return Number.isFinite(ms) ? ms : 0;
  };
  const sorted = [...waitlisted].sort((a, b) => {
    const d = t(a) - t(b);
    if (d !== 0) return d;
    return a.userId.localeCompare(b.userId);
  });
  const idx = sorted.findIndex((r) => r.userId === meId);
  return idx >= 0 ? idx + 1 : null;
}

/** Shorten labels for breadcrumb-style UI (e.g. poll title in the trail). */
export function breadcrumbTruncate(label: string, maxChars = 200): string {
  const t = label.trim();
  if (t.length <= maxChars) return t;
  return `${t.slice(0, maxChars)}...`;
}

function toMillis(value: Date | string | number): number {
  if (value instanceof Date) return value.getTime();
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : NaN;
}

export function formatCreatedAtLabel(value: Date | string | number): string {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** True when `updatedAt` is meaningfully after `createdAt` (ignores create-time clock skew). */
export function isContentEdited(
  createdAt?: Date | string | number | null,
  updatedAt?: Date | string | number | null,
  slackMs = 1000,
): boolean {
  if (createdAt == null || updatedAt == null) return false;
  const created = toMillis(createdAt);
  const updated = toMillis(updatedAt);
  if (!Number.isFinite(created) || !Number.isFinite(updated)) return false;
  return updated - created > slackMs;
}
