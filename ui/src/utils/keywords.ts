export const KEYWORD_MAX = 10;
export const KEYWORD_LEN = 40;

export function normalizeKeyword(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, KEYWORD_LEN);
}

export function addKeywords(current: string[], raw: string): string[] {
  const next = [...current];
  const seen = new Set(current.map((keyword) => keyword.toLowerCase()));
  for (const part of raw.split(',')) {
    const value = normalizeKeyword(part);
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key) || next.length >= KEYWORD_MAX) continue;
    seen.add(key);
    next.push(value);
  }
  return next;
}
