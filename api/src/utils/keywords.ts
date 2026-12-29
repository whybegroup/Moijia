import { httpError } from './httpError';

export const KEYWORD_MAX = 10;
export const KEYWORD_LEN = 40;

export function parseKeywords(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && !!item.trim());
  } catch {
    return [];
  }
}

export function normalizeKeywords(input: unknown, entity: 'group' | 'event'): string[] {
  if (input == null) return [];
  if (!Array.isArray(input)) {
    throw httpError(400, 'Keywords must be a list');
  }
  const keywords: string[] = [];
  const seen = new Set<string>();
  for (const item of input) {
    if (typeof item !== 'string') throw httpError(400, 'Keywords must be text');
    const value = item.replace(/\s+/g, ' ').trim();
    if (!value) continue;
    if (value.length > KEYWORD_LEN) throw httpError(400, 'Keyword is too long');
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    keywords.push(value);
  }
  if (keywords.length > KEYWORD_MAX) {
    throw httpError(400, `A${entity === 'event' ? 'n event' : ' group'} can have at most 10 keywords`);
  }
  return keywords;
}

export function keywordsJsonFromInput(input: unknown, entity: 'group' | 'event'): string | null {
  const keywords = normalizeKeywords(input, entity);
  return keywords.length ? JSON.stringify(keywords) : null;
}
