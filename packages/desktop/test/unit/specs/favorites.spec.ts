import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import {
  FAVORITES_ORDER_STORAGE_KEY,
  FAVORITES_STORAGE_KEY,
  decodeFavoriteFolderOrders,
  decodeFavorites,
  encodeFavoriteFolderOrders,
  encodeFavorites,
  orderFavoriteChildren,
  reorderPathList,
  type FavoriteEntry
} from '@/features/favorites/model'
import { useFavoritesStore } from '@/features/favorites/store'
import { loadFavoriteFolder } from '@/features/favorites/fsTree'
import { resolveFileSideBarToggle } from '@/features/favorites/sideBarToggle'
import windowsKeybindings from '../../../src/main/keyboard/keybindingsWindows'
import linuxKeybindings from '../../../src/main/keyboard/keybindingsLinux'
import darwinKeybindings from '../../../src/main/keyboard/keybindingsDarwin'

const originalProcess = process

const installRendererStubs = (): void => {
  Object.defineProperty(window, 'path', {
    configurable: true,
    value: {
      normalize: (value: string) => value.replace(/[\\/]+/g, '\\'),
      basename: (value: string) => value.split(/[\\/]/).pop() ?? value
    }
  })
  const rendererProcess = Object.create(originalProcess) as NodeJS.Process
  Object.defineProperty(rendererProcess, 'platform', { value: 'win32' })
  Object.defineProperty(window, 'process', {
    configurable: true,
    value: rendererProcess
  })
}

describe('favorites model', () => {
  it('rejects corrupt data and sanitizes persisted entries', () => {
    expect(decodeFavorites('{')).toEqual([])
    expect(decodeFavorites('{"version":2,"items":[]}')).toEqual([])
    const entries = decodeFavorites(
      JSON.stringify({
        version: 1,
        items: [
          { pathname: 'D:\\notes\\a\\README.md', name: 'README.md', kind: 'file', addedAt: 10 },
          { pathname: 'D:\\notes\\a\\README.md', name: 'duplicate', kind: 'file', addedAt: 11 },
          { pathname: 'D:\\notes\\docs', name: 'docs', kind: 'folder' },
          { pathname: '', name: 'invalid', kind: 'file' },
          { pathname: 'D:\\notes\\x', name: 'x', kind: 'other' }
        ]
      })
    )
    expect(entries).toEqual([
      { pathname: 'D:\\notes\\a\\README.md', name: 'README.md', kind: 'file', addedAt: 10 },
      { pathname: 'D:\\notes\\docs', name: 'docs', kind: 'folder', addedAt: 0 }
    ])
    expect(decodeFavorites(encodeFavorites(entries))).toEqual(entries)
  })

  it('sanitizes persisted folder ordering and preserves unknown children last', () => {
    expect(decodeFavoriteFolderOrders('{')).toEqual({})
    expect(decodeFavoriteFolderOrders('{"version":2,"folders":[]}')).toEqual({})
    expect(
      decodeFavoriteFolderOrders(
        JSON.stringify({
          version: 1,
          folders: {
            root: ['b.md', 'b.md', '', 42, 'a.md'],
            invalid: 'not-an-array'
          }
        })
      )
    ).toEqual({ root: ['b.md', 'a.md'] })

    const orders = { root: ['b.md', 'a.md'] }
    expect(decodeFavoriteFolderOrders(encodeFavoriteFolderOrders(orders))).toEqual(orders)
  })

  it('orders folder children by saved order and appends new entries in default order', () => {
    const folders = [
      { pathname: '/x/folder-a' },
      { pathname: '/x/folder-b' }
    ]
    const files = [
      { pathname: '/x/file-a.md' },
      { pathname: '/x/file-b.md' }
    ]
    const keyOf = (pathname: string): string => pathname
    expect(
      orderFavoriteChildren(
        folders,
        files,
        ['/x/file-b.md', '/x/folder-b', '/x/file-a.md'],
        keyOf
      ).map((item) => item.pathname)
    ).toEqual(['/x/file-b.md', '/x/folder-b', '/x/file-a.md', '/x/folder-a'])
  })

  it('moves a path before the drop sibling or to the end and rejects unknown sources', () => {
    const paths = ['a', 'b', 'c', 'd']
    const keyOf = (pathname: string): string => pathname
    expect(reorderPathList(paths, 'a', 'c', keyOf)).toEqual(['b', 'a', 'c', 'd'])
    expect(reorderPathList(paths, 'd', 'b', keyOf)).toEqual(['a', 'd', 'b', 'c'])
    expect(reorderPathList(paths, 'a', null, keyOf)).toEqual(['b', 'c', 'd', 'a'])
    expect(reorderPathList(paths, 'missing', 'b', keyOf)).toBe(paths)
  })
})

describe('global favorites store', () => {
  beforeEach(() => {
    installRendererStubs()
    window.localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    Object.defineProperty(window, 'process', { configurable: true, value: originalProcess })
  })

  it('keeps same-named files from different folders as separate global entries', () => {
    const store = useFavoritesStore()
    expect(store.addFavorite('D:\\notes\\a\\README.md', 'file')).toBe(true)
    expect(store.addFavorite('D:\\notes\\b\\readme.md', 'file')).toBe(true)
    expect(store.favorites.map((item: FavoriteEntry) => item.pathname)).toEqual([
      'D:\\notes\\a\\README.md',
      'D:\\notes\\b\\readme.md'
    ])
    expect(store.isFavorite('D:\\notes\\a\\README.md')).toBe(true)
    expect(store.isFavorite('D:\\notes\\b\\readme.md')).toBe(true)
    expect(store.removeFavorite('D:\\notes\\a\\README.md')).toBe(true)
    expect(store.favorites).toHaveLength(1)
    expect(store.isFavorite('D:\\notes\\b\\readme.md')).toBe(true)
  })

  it('uses case-insensitive identity on Windows without collapsing different directories', () => {
    const store = useFavoritesStore()
    store.addFavorite('D:\\Notes\\README.md', 'file')
    expect(store.isFavorite('d:\\notes\\readme.md')).toBe(true)
    expect(store.addFavorite('d:\\notes\\readme.md', 'file')).toBe(false)
    expect(store.toggleFavorite('d:\\notes\\readme.md', 'file')).toBe(false)
    expect(store.favorites).toEqual([])
  })

  it('persists files and folders globally and tracks missing paths', async() => {
    const pathExists = vi.fn(async(pathname: string) => pathname.endsWith('README.md'))
    Object.defineProperty(window, 'fileUtils', {
      configurable: true,
      value: { pathExists }
    })
    const store = useFavoritesStore()
    store.addFavorite('D:\\notes\\a\\README.md', 'file')
    store.addFavorite('D:\\notes\\archive', 'folder')
    await store.refreshAvailability()

    expect(store.isMissing('D:\\notes\\a\\README.md')).toBe(false)
    expect(store.isMissing('D:\\notes\\archive')).toBe(true)
    const saved = JSON.parse(window.localStorage.getItem(FAVORITES_STORAGE_KEY) ?? '{}')
    expect(saved.version).toBe(1)
    expect(saved.items).toHaveLength(2)
    expect(saved.items.map((item: FavoriteEntry) => item.kind)).toEqual(['file', 'folder'])
  })

  it('persists top-level favorite order including folders', () => {
    const store = useFavoritesStore()
    store.addFavorite('D:\\notes\\a.md', 'file')
    store.addFavorite('D:\\notes\\docs', 'folder')
    store.addFavorite('D:\\notes\\b.md', 'file')

    expect(store.reorderFavorites('D:\\notes\\b.md', 'D:\\notes\\a.md')).toBe(true)
    expect(store.favorites.map((item) => item.pathname)).toEqual([
      'D:\\notes\\b.md',
      'D:\\notes\\a.md',
      'D:\\notes\\docs'
    ])

    setActivePinia(createPinia())
    expect(useFavoritesStore().favorites.map((item) => item.pathname)).toEqual([
      'D:\\notes\\b.md',
      'D:\\notes\\a.md',
      'D:\\notes\\docs'
    ])
  })

  it('persists folder child order only inside that parent folder', () => {
    const store = useFavoritesStore()
    const current = ['D:\\notes\\docs', 'D:\\notes\\a.md', 'D:\\notes\\b.md']
    expect(
      store.reorderFavoriteFolderChildren(
        'D:\\notes',
        current,
        'D:\\notes\\b.md',
        'D:\\notes\\docs'
      )
    ).toBe(true)
    expect(store.folderOrders['d:\\notes']).toEqual([
      'D:\\notes\\b.md',
      'D:\\notes\\docs',
      'D:\\notes\\a.md'
    ])
    expect(
      store.reorderFavoriteFolderChildren(
        'D:\\notes',
        current,
        'D:\\other\\outside.md',
        'D:\\notes\\docs'
      )
    ).toBe(false)
    expect(store.folderOrders['d:\\other']).toBeUndefined()
    expect(JSON.parse(window.localStorage.getItem(FAVORITES_ORDER_STORAGE_KEY) ?? '{}')).toEqual({
      version: 1,
      folders: {
        'd:\\notes': ['D:\\notes\\b.md', 'D:\\notes\\docs', 'D:\\notes\\a.md']
      }
    })
  })
})

describe('favorites shortcut integration', () => {
  const duplicates = (bindings: Map<string, string>): string[] => {
    const seen = new Map<string, string>()
    const result: string[] = []
    for (const [id, accelerator] of bindings) {
      if (!accelerator) continue
      const existing = seen.get(accelerator)
      if (existing) result.push(`${accelerator}: ${existing}, ${id}`)
      else seen.set(accelerator, id)
    }
    return result
  }

  it('keeps every platform keybinding map free of duplicate accelerators', () => {
    expect(duplicates(windowsKeybindings)).toEqual([])
    expect(duplicates(linuxKeybindings)).toEqual([])
    expect(duplicates(darwinKeybindings)).toEqual([])
  })

  it('adds no favorites keyboard shortcut and changes no original binding', () => {
    for (const bindings of [windowsKeybindings, linuxKeybindings]) {
      expect(bindings.get('file.open-folder')).toBe('Ctrl+Shift+O')
      expect(bindings.get('paragraph.order-list')).toBe('Ctrl+G')
      expect(bindings.has('view.toggle-favorites')).toBe(false)
    }
    expect(linuxKeybindings.get('paragraph.loose-list-item')).toBe('Ctrl+Shift+L')
    expect(darwinKeybindings.has('view.toggle-favorites')).toBe(false)
  })
})

describe('favorite folder browsing', () => {
  it('lists child folders and supported files one level at a time', async() => {
    installRendererStubs()
    Object.defineProperty(window, 'path', {
      configurable: true,
      value: {
        normalize: (value: string) => value.replace(/[\\/]+/g, '\\'),
        basename: (value: string) => value.split(/[\\/]/).pop() ?? value,
        join: (...parts: string[]) => parts.join('\\')
      }
    })
    const stats: Record<string, { isDirectory: boolean; isFile: boolean }> = {
      'D:\\notes\\.git': { isDirectory: true, isFile: false },
      'D:\\notes\\src': { isDirectory: true, isFile: false },
      'D:\\notes\\README.md': { isDirectory: false, isFile: true },
      'D:\\notes\\photo.png': { isDirectory: false, isFile: true }
    }
    Object.defineProperty(window, 'fileUtils', {
      configurable: true,
      value: {
        readdir: vi.fn(async() => ['src', 'README.md', 'photo.png', '.git', 'node_modules', 'bundle.asar']),
        stat: vi.fn(async(pathname: string) => {
          const entry = stats[pathname]
          if (!entry) throw new Error('missing')
          return entry
        }),
        hasMarkdownExtension: (name: string) => /\.(?:md|markdown|mkd|txt)$/i.test(name)
      }
    })

    const folder = await loadFavoriteFolder('D:\\notes')
    expect(folder.folders.map(item => item.name)).toEqual(expect.arrayContaining(['.git', 'src']))
    expect(folder.folders).toHaveLength(2)
    expect(folder.files.map(item => item.name)).toEqual(['README.md'])
    expect(folder.files[0]).toEqual(expect.objectContaining({ pathname: 'D:\\notes\\README.md', isMarkdown: true }))
  })
})

describe('sidebar and favorites view switching', () => {
  it('keeps Ctrl+J bound to the file tree and uses the star button path for Favorites', () => {
    // Ctrl+J from Favorites returns to the files view instead of hiding it.
    expect(resolveFileSideBarToggle(true, 'favorites')).toEqual({
      rightColumn: 'files',
      showSideBar: true
    })

    // Ctrl+J from Search also returns to the original files tree.
    expect(resolveFileSideBarToggle(true, 'search')).toEqual({
      rightColumn: 'files',
      showSideBar: true
    })

    // The next Ctrl+J performs the original Files-sidebar hide.
    expect(resolveFileSideBarToggle(true, 'files')).toEqual({
      rightColumn: 'files',
      showSideBar: false
    })

    // Ctrl+J while hidden always restores the files tree, regardless of the remembered view.
    expect(resolveFileSideBarToggle(false, 'favorites')).toEqual({
      rightColumn: 'files',
      showSideBar: true
    })
  })
})
