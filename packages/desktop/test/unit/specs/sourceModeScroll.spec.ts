import { afterEach, describe, expect, it } from 'vitest'
import {
  clearModeViewportAnchor,
  getViewportAnchoredScrollTop,
  getViewportRatio,
  rememberModeViewportAnchor,
  takeModeViewportAnchor
} from '@/util/sourceModeScroll'

afterEach(() => clearModeViewportAnchor())

describe('source-mode viewport anchor math', () => {
  it('captures the cursor position as a fraction of the visible viewport', () => {
    expect(getViewportRatio(540, 140, 1000)).toBe(0.4)
  })

  it('clamps cursors outside the visible viewport and rejects invalid geometry', () => {
    expect(getViewportRatio(100, 140, 1000)).toBe(0)
    expect(getViewportRatio(1600, 140, 1000)).toBe(1)
    expect(getViewportRatio(540, 140, 0)).toBeNull()
    expect(getViewportRatio(Number.NaN, 140, 1000)).toBeNull()
  })

  it('computes a scroll offset that restores the same viewport ratio', () => {
    expect(getViewportAnchoredScrollTop(5000, 1000, 10000, 0.4)).toBe(4600)
    expect(getViewportAnchoredScrollTop(5000, 1000, 10000, 0)).toBe(5000)
    expect(getViewportAnchoredScrollTop(5000, 1000, 10000, 1)).toBe(4000)
  })

  it('clamps near document boundaries and rejects invalid geometry', () => {
    expect(getViewportAnchoredScrollTop(200, 1000, 10000, 0.4)).toBe(0)
    expect(getViewportAnchoredScrollTop(9800, 1000, 10000, 0.4)).toBe(9000)
    expect(getViewportAnchoredScrollTop(5000, 1000, 800, 0.4)).toBe(0)
    expect(getViewportAnchoredScrollTop(5000, 0, 10000, 0.4)).toBeNull()
  })
})

describe('mode viewport handoff', () => {
  it('consumes an anchor only for the matching document and target mode', () => {
    rememberModeViewportAnchor('doc-a', 'source', 0.35)
    expect(takeModeViewportAnchor('doc-a', 'rendered')).toBeNull()
    expect(takeModeViewportAnchor('doc-b', 'source')).toBeNull()
    expect(takeModeViewportAnchor('doc-a', 'source')).toBe(0.35)
    expect(takeModeViewportAnchor('doc-a', 'source')).toBeNull()
  })

  it('lets a newer transition replace a stale pending anchor', () => {
    rememberModeViewportAnchor('doc-a', 'source', 0.25)
    rememberModeViewportAnchor('doc-a', 'rendered', 0.75)
    expect(takeModeViewportAnchor('doc-a', 'source')).toBeNull()
    expect(takeModeViewportAnchor('doc-a', 'rendered')).toBe(0.75)
  })

  it('keeps copied ratios away from viewport edges and rejects non-finite ratios', () => {
    rememberModeViewportAnchor('doc-a', 'source', 1)
    expect(takeModeViewportAnchor('doc-a', 'source')).toBe(0.92)
    rememberModeViewportAnchor('doc-a', 'rendered', 0)
    expect(takeModeViewportAnchor('doc-a', 'rendered')).toBe(0.04)
    rememberModeViewportAnchor('doc-a', 'source', Number.NaN)
    expect(takeModeViewportAnchor('doc-a', 'source')).toBeNull()
  })
})
