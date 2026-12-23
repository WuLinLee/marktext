import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  FAVORITES_ORDER_STORAGE_KEY,
  FAVORITES_STORAGE_KEY,
  addFavoriteEntry,
  decodeFavoriteFolderOrders,
  decodeFavorites,
  encodeFavoriteFolderOrders,
  encodeFavorites,
  removeFavoriteEntry,
  reorderPathList,
  type FavoriteFolderOrders,
  type FavoriteEntry,
  type FavoriteKind
} from './model'

export const normalizeFavoritePath = (pathname: string): string => {
  if (!pathname) return ''
  try {
    return window.path.normalize(pathname)
  } catch {
    return pathname
  }
}

export const favoriteKey = (pathname: string): string => {
  const normalized = normalizeFavoritePath(pathname)
  return window.process?.platform === 'win32' ? normalized.toLowerCase() : normalized
}

const readStoredFavorites = (): FavoriteEntry[] => {
  try {
    return decodeFavorites(window.localStorage.getItem(FAVORITES_STORAGE_KEY))
  } catch {
    return []
  }
}

const readStoredFolderOrders = (): FavoriteFolderOrders => {
  try {
    return decodeFavoriteFolderOrders(window.localStorage.getItem(FAVORITES_ORDER_STORAGE_KEY))
  } catch {
    return {}
  }
}

export const useFavoritesStore = defineStore('favorites', () => {
  const favorites = ref<FavoriteEntry[]>(readStoredFavorites())
  const folderOrders = ref<FavoriteFolderOrders>(readStoredFolderOrders())
  const missingKeys = ref<Record<string, boolean>>({})

  // Browser storage events are emitted in the other windows sharing this profile.
  window.addEventListener('storage', (event) => {
    if (event.key === FAVORITES_STORAGE_KEY) {
      favorites.value = decodeFavorites(event.newValue)
      missingKeys.value = {}
    } else if (event.key === FAVORITES_ORDER_STORAGE_KEY) {
      folderOrders.value = decodeFavoriteFolderOrders(event.newValue)
    }
  })

  function persist(): void {
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, encodeFavorites(favorites.value))
    } catch {
      // Favorites remain available for this session if storage is unavailable.
    }
  }

  function persistFolderOrders(): void {
    try {
      window.localStorage.setItem(
        FAVORITES_ORDER_STORAGE_KEY,
        encodeFavoriteFolderOrders(folderOrders.value)
      )
    } catch {
      // Folder order remains available for this session if storage is unavailable.
    }
  }

  function isFavorite(pathname: string): boolean {
    const key = favoriteKey(pathname)
    return favorites.value.some((item) => favoriteKey(item.pathname) === key)
  }

  function addFavorite(pathname: string, kind: FavoriteKind, name?: string): boolean {
    const normalized = normalizeFavoritePath(pathname)
    if (!normalized) return false
    const next = addFavoriteEntry(
      favorites.value,
      {
        pathname: normalized,
        name: name?.trim() || window.path.basename(normalized) || normalized,
        kind,
        addedAt: Date.now()
      },
      favoriteKey
    )
    if (next === favorites.value) return false
    favorites.value = next
    persist()
    return true
  }

  function removeFavorite(pathname: string): boolean {
    const next = removeFavoriteEntry(favorites.value, pathname, favoriteKey)
    if (next.length === favorites.value.length) return false
    favorites.value = next
    delete missingKeys.value[favoriteKey(pathname)]
    persist()
    return true
  }

  function reorderFavorites(fromPath: string, toPath: string | null): boolean {
    const currentPaths = favorites.value.map((item) => item.pathname)
    const reordered = reorderPathList(currentPaths, fromPath, toPath, favoriteKey)
    if (reordered === currentPaths) return false
    const byKey = new Map(favorites.value.map((item) => [favoriteKey(item.pathname), item]))
    const next = reordered
      .map((pathname) => byKey.get(favoriteKey(pathname)))
      .filter((item): item is FavoriteEntry => item !== undefined)
    if (next.length !== favorites.value.length) return false
    favorites.value = next
    persist()
    return true
  }

  function reorderFavoriteFolderChildren(
    parentPath: string,
    orderedPaths: string[],
    fromPath: string,
    toPath: string | null
  ): boolean {
    const next = reorderPathList(orderedPaths, fromPath, toPath, favoriteKey)
    if (next === orderedPaths) return false
    folderOrders.value = {
      ...folderOrders.value,
      [favoriteKey(parentPath)]: next.map(normalizeFavoritePath)
    }
    persistFolderOrders()
    return true
  }

  /** Returns true when the path was added and false when it was removed. */
  function toggleFavorite(pathname: string, kind: FavoriteKind, name?: string): boolean {
    if (isFavorite(pathname)) {
      removeFavorite(pathname)
      return false
    }
    return addFavorite(pathname, kind, name)
  }

  function isMissing(pathname: string): boolean {
    return !!missingKeys.value[favoriteKey(pathname)]
  }

  function setMissing(pathname: string, missing: boolean): void {
    const key = favoriteKey(pathname)
    if (missing) missingKeys.value[key] = true
    else delete missingKeys.value[key]
  }

  async function checkAvailability(entry: FavoriteEntry): Promise<boolean> {
    let exists: boolean
    try {
      exists = await window.fileUtils.pathExists(entry.pathname)
    } catch {
      exists = false
    }
    setMissing(entry.pathname, !exists)
    return exists
  }

  async function refreshAvailability(): Promise<void> {
    await Promise.all(favorites.value.map(checkAvailability))
  }

  return {
    favorites,
    folderOrders,
    missingKeys,
    isFavorite,
    addFavorite,
    removeFavorite,
    reorderFavorites,
    reorderFavoriteFolderChildren,
    toggleFavorite,
    isMissing,
    setMissing,
    checkAvailability,
    refreshAvailability
  }
})
