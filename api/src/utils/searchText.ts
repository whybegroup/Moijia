export function flattenKeywordsJson(raw: string | null | undefined): string {
  if (!raw) return '';
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return '';
    return parsed
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
      .join(' ');
  } catch {
    return raw.replace(/[\[\]"]/g, ' ').replace(/,/g, ' ');
  }
}

export function stripHtml(html: string | null | undefined): string {
  return (html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function stripPostBody(body: string | null | undefined): string {
  const raw = body ?? '';
  const withoutImages = raw.replace(/!\[[^\]]*]\([^)]+\)/g, ' ');
  const withoutUrls = withoutImages.replace(/https?:\/\/\S+/g, ' ');
  return withoutUrls.replace(/\s+/g, ' ').trim();
}

export function ftsQuery(raw: string): string | null {
  const tokens = raw
    .toLowerCase()
    .replace(/["']/g, ' ')
    .split(/[^\p{L}\p{N}]+/u)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
  if (tokens.length === 0) return null;
  return tokens.map((t) => `"${t.replace(/"/g, '')}"*`).join(' AND ');
}

export function snippet(text: string | null | undefined, max = 140): string {
  const value = (text ?? '').replace(/\s+/g, ' ').trim();
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

export function normalizeSearchText(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}
