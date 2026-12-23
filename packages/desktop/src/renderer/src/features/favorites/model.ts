export type FavoriteKind = 'file' | 'folder'

export interface FavoriteEntry {
  pathname: string
  name: string
  kind: FavoriteKind
  addedAt: number
}

export const FAVORITES_STORAGE_KEY = 'marktext.favorites.v1'
export const FAVORITES_ORDER_STORAGE_KEY = 'marktext.favorites.order.v1'

export type FavoriteFolderOrders = Record<string, string[]>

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

export const decodeFavoriteFolderOrders = (raw: string | null): FavoriteFolderOrders => {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; folders?: unknown }
    if (
      parsed.version !== 1 ||
      !parsed.folders ||
      typeof parsed.folders !== 'object' ||
      Array.isArray(parsed.folders)
    ) {
      return {}
    }
    const result: FavoriteFolderOrders = {}
    for (const [folder, paths] of Object.entries(parsed.folders as Record<string, unknown>)) {
      if (!folder || !Array.isArray(paths)) continue
      const seen = new Set<string>()
      const sanitized = paths.filter((path): path is string => {
        if (typeof path !== 'string' || !path || seen.has(path)) return false
        seen.add(path)
        return true
      })
      if (sanitized.length) result[folder] = sanitized
    }
    return result
  } catch {
    return {}
  }
}

export const encodeFavoriteFolderOrders = (orders: FavoriteFolderOrders): string =>
  JSON.stringify({ version: 1, folders: orders })

export const reorderPathList = (
  paths: string[],
  fromPath: string,
  toPath: string | null,
  keyOf: (pathname: string) => string
): string[] => {
  const fromIndex = paths.findIndex((pathname) => keyOf(pathname) === keyOf(fromPath))
  if (fromIndex < 0) return paths
  let targetIndex: number
  if (toPath == null) {
    targetIndex = paths.length - 1
  } else {
    const toIndex = paths.findIndex((pathname) => keyOf(pathname) === keyOf(toPath))
    if (toIndex < 0) return paths
    targetIndex = fromIndex < toIndex ? toIndex - 1 : toIndex
  }
  if (targetIndex === fromIndex) return paths
  const next = [...paths]
  const [item] = next.splice(fromIndex, 1)
  if (item === undefined) return paths
  next.splice(targetIndex, 0, item)
  return next
}

export interface FavoriteOrderableNode {
  pathname: string
}

export const orderFavoriteChildren = <T extends FavoriteOrderableNode>(
  folders: T[],
  files: T[],
  order: readonly string[] | undefined,
  keyOf: (pathname: string) => string
): T[] => {
  const children = [...folders, ...files]
  if (!order?.length) return children
  const ranks = new Map(order.map((pathname, index) => [keyOf(pathname), index]))
  return children
    .map((child, index) => ({ child, index, rank: ranks.get(keyOf(child.pathname)) }))
    .sort((a, b) => {
      if (a.rank == null && b.rank == null) return a.index - b.index
      if (a.rank == null) return 1
      if (b.rank == null) return -1
      return a.rank - b.rank
    })
    .map(({ child }) => child)
}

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
