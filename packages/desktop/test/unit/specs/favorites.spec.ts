import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import {
  FAVORITES_STORAGE_KEY,
  decodeFavorites,
  encodeFavorites,
  type FavoriteEntry
} from '@/features/favorites/model'
import { useFavoritesStore } from '@/features/favorites/store'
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

  it('adds favorites without changing any original shortcut binding', () => {
    for (const bindings of [windowsKeybindings, linuxKeybindings]) {
      expect(bindings.get('file.open-folder')).toBe('Ctrl+Shift+O')
      expect(bindings.get('paragraph.order-list')).toBe('Ctrl+G')
      expect(bindings.get('view.toggle-favorites')).toBe('Ctrl+Shift+A')
    }
    expect(linuxKeybindings.get('paragraph.loose-list-item')).toBe('Ctrl+Shift+L')
    expect(darwinKeybindings.get('view.toggle-favorites')).toBe('Command+Shift+A')
  })
})
