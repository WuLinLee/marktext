export type FavoriteKind = 'file' | 'folder'

export interface FavoriteEntry {
  pathname: string
  name: string
  kind: FavoriteKind
  addedAt: number
}

export const FAVORITES_STORAGE_KEY = 'marktext.favorites.v1'

const isFavoriteKind = (value: unknown): value is FavoriteKind =>
  value === 'file' || value === 'folder'

export const sanitizeFavorites = (value: unknown): FavoriteEntry[] => {
  if (!Array.isArray(value)) return []
  const result: FavoriteEntry[] = []
  const seen = new Set<string>()
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const candidate = item as Partial<FavoriteEntry>
    if (
      typeof candidate.pathname !== 'string' ||
      !candidate.pathname.trim() ||
      typeof candidate.name !== 'string' ||
      !candidate.name.trim() ||
      !isFavoriteKind(candidate.kind) ||
      seen.has(candidate.pathname)
    ) {
      continue
    }
    seen.add(candidate.pathname)
    result.push({
      pathname: candidate.pathname,
      name: candidate.name,
      kind: candidate.kind,
      addedAt:
        typeof candidate.addedAt === 'number' && Number.isFinite(candidate.addedAt)
          ? candidate.addedAt
          : 0
    })
  }
  return result
}

export const decodeFavorites = (raw: string | null): FavoriteEntry[] => {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; items?: unknown }
    return parsed.version === 1 ? sanitizeFavorites(parsed.items) : []
  } catch {
    return []
  }
}

export const encodeFavorites = (items: FavoriteEntry[]): string =>
  JSON.stringify({ version: 1, items: sanitizeFavorites(items) })

export const addFavoriteEntry = (
  items: FavoriteEntry[],
  candidate: FavoriteEntry,
  keyOf: (pathname: string) => string
): FavoriteEntry[] => {
  const candidateKey = keyOf(candidate.pathname)
  return items.some((item) => keyOf(item.pathname) === candidateKey) ? items : [...items, candidate]
}

export const removeFavoriteEntry = (
  items: FavoriteEntry[],
  pathname: string,
  keyOf: (pathname: string) => string
): FavoriteEntry[] => {
  const targetKey = keyOf(pathname)
  return items.filter((item) => keyOf(item.pathname) !== targetKey)
}
