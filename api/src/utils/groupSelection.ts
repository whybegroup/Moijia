/** Parse a stored JSON string array of group ids. */
export function parseGroupIdsJson(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
  } catch {
    return [];
  }
}

export function serializeGroupIdsJson(groupIds: string[]): string {
  return JSON.stringify(groupIds);
}

/** Alphanumeric, case-insensitive order by name. */
export function sortGroupsByName<T extends { id: string; name: string }>(groups: T[]): T[] {
  return [...groups].sort(
    (a, b) =>
      a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' }) ||
      a.id.localeCompare(b.id)
  );
}

/**
 * Split owned groups into those kept and removed after a downgrade.
 * A saved selection is honored exactly. Without one, the first `limit` groups stay,
 * honoring any order saved before reordering was removed.
 */
export function partitionKeptGroups<T extends { id: string; name: string }>(
  groups: T[],
  keptJson: string | null | undefined,
  legacyOrderJson: string | null | undefined,
  limit: number
): { keep: T[]; remove: T[] } {
  const sorted = sortGroupsByName(groups);
  if (sorted.length <= limit) return { keep: sorted, remove: [] };
  let kept: Set<string>;
  if (keptJson != null) {
    const chosen = new Set(parseGroupIdsJson(keptJson));
    kept = new Set(sorted.filter((g) => chosen.has(g.id)).slice(0, limit).map((g) => g.id));
  } else {
    const rank = new Map(parseGroupIdsJson(legacyOrderJson).map((id, i) => [id, i]));
    const ranked = [...sorted].sort(
      (a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || 0
    );
    kept = new Set(ranked.slice(0, limit).map((g) => g.id));
  }
  return {
    keep: sorted.filter((g) => kept.has(g.id)),
    remove: sorted.filter((g) => !kept.has(g.id)),
  };
}
