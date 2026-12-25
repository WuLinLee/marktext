import { expect, test } from '@playwright/test'
import type { Muya } from '@muyajs/core'
import type { ElectronApplication, Page } from 'playwright'
import {
  launchWithMarkdown,
  waitForMenuReady,
  enterSourceMode,
  exitSourceMode,
  sendIpcToRenderer,
  focusEditor,
  typeIntoEditor,
  getMarkdownContent,
  expectNoRendererErrors
} from './helpers'

// Phase G — G7 / G8 parity.
//
// G7: the WYSIWYG -> source-code handoff must open CodeMirror at the same caret.
// The engine now exposes `getCursorOffset()` (the READ inverse of
// `setCursorByOffset`); editor.vue emits the resulting `{ line, ch }` cursor as
// `muyaIndexCursor` on every selection/content change, and sourceCode.vue
// positions the CodeMirror caret from it.
//
// G8: switching the UI language mid-session must refresh the already-rendered
// inline placeholder hints. `Muya.locale()` now re-renders the block tree, so an
// empty paragraph's quick-insert hint updates immediately.

// Place a collapsed caret at character offset `ch` inside the first text node
// of the Nth (0-based) non-empty paragraph content span, then nudge the engine
// to commit its active block (the engine derives `activeContentBlock` from
// keyup/click on the editor root). Using an explicit text-node offset keeps the
// caret position deterministic in headless Chromium.
const placeCaretInParagraph = (
  page: Page,
  index: number,
  ch: number
): Promise<boolean> =>
  page.evaluate(
    ({ paragraphIndex, offset }) => {
      const root = document.querySelector('.editor-component') as HTMLElement | null
      if (!root) return false
      root.focus()
      const spans = Array.from(root.querySelectorAll('span.mu-paragraph-content'))
      const target = spans[paragraphIndex] as HTMLElement | undefined
      if (!target) return false
      // The engine wraps content text in nested inline spans, so walk the
      // descendant text nodes and find the one holding character `offset`.
      const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT)
      let remaining = offset
      let node = walker.nextNode()
      while (node) {
        const len = (node.textContent ?? '').length
        if (remaining <= len) break
        remaining -= len
        node = walker.nextNode()
      }
      if (!node) return false
      const range = document.createRange()
      range.setStart(node, Math.min(remaining, (node.textContent ?? '').length))
      range.collapse(true)
      const sel = window.getSelection()
      if (!sel) return false
      sel.removeAllRanges()
      sel.addRange(range)
      document.dispatchEvent(new Event('selectionchange'))
      root.dispatchEvent(
        new KeyboardEvent('keyup', { key: 'ArrowRight', bubbles: true, cancelable: true })
      )
      return true
    },
    { paragraphIndex: index, offset: ch }
  )

const getCmCursor = (page: Page): Promise<{ line: number; ch: number } | null> =>
  page.evaluate(() => {
    const cm = document.querySelector('.source-code .CodeMirror') as
      | (Element & { CodeMirror?: { getCursor(): { line: number; ch: number } } })
      | null
    return cm && cm.CodeMirror ? cm.CodeMirror.getCursor() : null
  })

type ContentElement = HTMLElement & { __MUYA_BLOCK__: { muya: Muya } }

const selectedKind = (page: Page): Promise<string | null> =>
  page.evaluate(() => {
    const content = document.querySelector('.editor-component .mu-content') as ContentElement | null
    return content?.__MUYA_BLOCK__.muya.getSelection()?.kind ?? null
  })

const isCmCursorVisible = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const cm = document.querySelector('.source-code .CodeMirror') as
      | (Element & {
        CodeMirror?: {
          getCursor(): { line: number; ch: number }
          cursorCoords(
            position: { line: number; ch: number },
            mode: 'window'
          ): { top: number; bottom: number }
        }
      })
      | null
    const container = document.querySelector<HTMLElement>('.source-code')
    if (!cm?.CodeMirror || !container) return false
    const coords = cm.CodeMirror.cursorCoords(cm.CodeMirror.getCursor(), 'window')
    const viewport = container.getBoundingClientRect()
    return coords.top >= viewport.top && coords.bottom <= viewport.bottom
  })

const getWysiwygTextCursor = (page: Page): Promise<{
  anchorText: string
  anchorOffset: number
  focusText: string
  focusOffset: number
} | null> =>
  page.evaluate(() => {
    const content = document.querySelector('.editor-component .mu-content') as ContentElement | null
    const selection = content?.__MUYA_BLOCK__.muya.getSelection()
    if (!selection || selection.kind !== 'text') return null
    return {
      anchorText: selection.context.anchorBlock.text,
      anchorOffset: selection.anchor.offset,
      focusText: selection.context.focusBlock.text,
      focusOffset: selection.focus.offset
    }
  })

const isWysiwygCursorVisible = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const content = document.querySelector('.editor-component .mu-content') as ContentElement | null
    const root = document.querySelector<HTMLElement>('.editor-component')
    const selection = content?.__MUYA_BLOCK__.muya.getSelection()
    const coords = selection?.context.cursorCoords ?? selection?.context.selectionCoords
    if (!root || !coords) return false
    const viewport = root.getBoundingClientRect()
    return coords.top >= viewport.top && coords.bottom <= viewport.bottom
  })

const sourceLineOf = (markdown: string, snippet: string): number => {
  const index = markdown.indexOf(snippet)
  if (index < 0) throw new Error(`Missing fixture snippet: ${snippet}`)
  return markdown.slice(0, index).split('\n').length - 1
}

test.describe('Parity G7 — WYSIWYG -> source caret sync', () => {
  let app: ElectronApplication
  let page: Page

  test.beforeAll(async() => {
    const launched = await launchWithMarkdown(
      'first para\n\nsecond para\n\nthird para here\n'
    )
    app = launched.app
    page = launched.page
    await waitForMenuReady(app)
  })

  test.afterAll(async() => {
    if (app) await app.close()
  })

  test('G7: source mode opens at the line/column the WYSIWYG caret was on', async() => {
    expect(await placeCaretInParagraph(page, 2, 6)).toBe(true)
    await page.waitForTimeout(200)

    await enterSourceMode(page, app)
    await page.waitForTimeout(300)

    const cursor = await getCmCursor(page)
    expect(cursor).toEqual({ line: 4, ch: 6 })
  })
})

test.describe('Parity G7 — object selection source caret sync', () => {
  const filler = Array.from(
    { length: 80 },
    (_, index) => `Filler paragraph ${index + 1}.`
  ).join('\n\n')

  test('a table rectangle opens at the selected cell and remains visible', async() => {
    const markdown = `${filler}\n\n| a1 | b1 |\n| --- | --- |\n| a2 | b2 |\n`
    const { app, page } = await launchWithMarkdown(markdown, {
      suppressErrorDialog: true,
      preferences: { language: 'en', autoSave: false }
    })
    try {
      const table = page.locator('.editor-component table')
      await table.scrollIntoViewIfNeeded()
      const cells = table.locator('td.mu-table-cell')
      const start = await cells.nth(2).boundingBox()
      const end = await cells.nth(3).boundingBox()
      if (!start || !end) throw new Error('Table cells are not visible')
      await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
      await page.mouse.down()
      await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 8 })
      await page.mouse.up()
      await expect.poll(() => selectedKind(page)).toBe('table')

      await enterSourceMode(page, app)
      await expect
        .poll(() => getCmCursor(page))
        .toEqual({ line: sourceLineOf(markdown, '| a2 | b2 |'), ch: 2 })
      await expect.poll(() => isCmCursorVisible(page)).toBe(true)
      await expectNoRendererErrors(app)
    } finally {
      await app.close()
    }
  })

  test('an image selection opens at its markdown syntax and remains visible', async() => {
    const image = '![alt](data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMjAiIGhlaWdodD0iNDgiPjxyZWN0IHdpZHRoPSIxMjAiIGhlaWdodD0iNDgiIGZpbGw9IiMzNjc3YzgiLz48L3N2Zz4=)'
    const markdown = `${filler}\n\n${image}\n\nAfter image.\n`
    const { app, page } = await launchWithMarkdown(markdown, {
      suppressErrorDialog: true,
      preferences: { language: 'en', autoSave: false }
    })
    try {
      const renderedImage = page
        .locator('.editor-component .mu-inline-image .mu-image-container img')
        .first()
      await renderedImage.scrollIntoViewIfNeeded()
      await expect(renderedImage).toBeVisible()
      await renderedImage.click()
      await expect.poll(() => selectedKind(page)).toBe('image')

      await enterSourceMode(page, app)
      await expect
        .poll(() => getCmCursor(page))
        .toEqual({ line: sourceLineOf(markdown, '![alt]'), ch: 0 })
      await expect.poll(() => isCmCursorVisible(page)).toBe(true)
      await expectNoRendererErrors(app)
    } finally {
      await app.close()
    }
  })
})

test.describe('Parity G7 — source caret returns to padded table cells', () => {
  test('a caret after padded header text returns to that cell and stays visible', async() => {
    const filler = Array.from(
      { length: 80 },
      (_, index) => `Filler paragraph ${index + 1}.`
    ).join('\n\n')
    const table = [
      `| ${'文档'.padEnd(50)} | ${'用途'.padEnd(70)} | ${'何时阅读'.padEnd(60)} | ${'状态'.padEnd(40)} |`,
      `| ${'-'.repeat(50)} | ${'-'.repeat(70)} | ${'-'.repeat(60)} | ${'-'.repeat(40)} |`,
      `| ${'正文'.padEnd(50)} | ${'说明'.padEnd(70)} | ${'阅读'.padEnd(60)} | ${'状态'.padEnd(40)} |`
    ].join('\n')
    const markdown = `${filler}\n\n${table}\n\nTail after table.\n`
    const { app, page } = await launchWithMarkdown(markdown, {
      suppressErrorDialog: true,
      preferences: { language: 'en', autoSave: false }
    })
    try {
      await enterSourceMode(page, app)
      const position = await page.evaluate(() => {
        const element = document.querySelector('.source-code .CodeMirror') as
          | (Element & {
            CodeMirror?: {
              getValue(): string
              focus(): void
              setCursor(position: { line: number; ch: number }): void
            }
          })
          | null
        const cm = element?.CodeMirror
        if (!cm) return null
        const lines = cm.getValue().split('\n')
        const line = lines.findIndex(value => value.includes('| 文档'))
        if (line < 0) return null
        const ch = lines[line]!.indexOf('文档') + '文档'.length
        cm.focus()
        cm.setCursor({ line, ch })
        return { line, ch }
      })
      expect(position).not.toBeNull()
      await page.waitForTimeout(150)

      await exitSourceMode(page, app)
      await expect.poll(() => getWysiwygTextCursor(page)).toEqual({
        anchorText: '文档',
        anchorOffset: 2,
        focusText: '文档',
        focusOffset: 2
      })
      await expect.poll(() => isWysiwygCursorVisible(page)).toBe(true)
      await expectNoRendererErrors(app)
    } finally {
      await app.close()
    }
  })
})

test.describe('Parity G8 — language switch refreshes inline hints', () => {
  test('G8: an empty paragraph\'s quick-insert hint updates on language change', async() => {
    const { app, page } = await launchWithMarkdown('\n', { preferences: { language: 'en' } })
    await waitForMenuReady(app)

    const hintFor = (): Promise<string | null> =>
      page.evaluate(() => {
        const p = document.querySelector('.editor-component span.mu-paragraph-content')
        return p ? p.getAttribute('empty-hint') : null
      })

    const enHint = await hintFor()
    expect(enHint).toBeTruthy()

    // Mirror the real main-process order: AppMenu registers its
    // `broadcast-preferences-changed` listener before WindowManager, so
    // `language-changed` reaches the renderer BEFORE the `mt::user-preference`
    // that syncs the preferences store. The handler must therefore read the
    // locale from the event payload, not from the still-stale `language.value`.
    await sendIpcToRenderer(app, 'language-changed', 'zh-CN')
    await sendIpcToRenderer(app, 'mt::user-preference', { language: 'zh-CN' })
    await expect.poll(hintFor).not.toBe(enHint)

    const zhHint = await hintFor()
    expect(zhHint).toBeTruthy()
    expect(zhHint).not.toBe(enHint)

    await app.close()
  })
})

// ---------------------------------------------------------------------------
// Coverage backfill (checklist item 270). Typing `#`/`##` to create an ATX
// heading converts the paragraph to an AtxHeading block, which appends a
// HeadingCopyLink attachment whose constructor calls
// `muya.i18n.t('Copy anchor link to this heading')`. Two converged migration
// bugs (#4424 / #4427) crashed that single i18n.t call under a NON-en locale.
// The engine layer pins the crash class comprehensively in
// packages/muya/src/__tests__/headingLocaleCrash.spec.ts (boots all 9 locales,
// types `# Heading`, asserts the translated copy-anchor aria-label, no throw).
//
// This desktop-e2e adds only the integration confirmation: through the REAL
// Electron renderer + Vue shell, switch the app locale to zh-CN (the same
// `language-changed` + `mt::user-preference` sequence the G8 test uses, which
// routes through editor.vue handleLanguageChanged -> muya.locale(zhCN) and
// re-renders the block tree), then drive the live "type `# x`" input path and
// confirm the heading renders with the right text and the renderer does NOT
// crash. Launch with suppressErrorDialog so the renderer-error counter is
// installed and expectNoRendererErrors is meaningful.
// ---------------------------------------------------------------------------

test.describe('Heading creation under zh-CN does not crash the renderer (item 270)', () => {
  let app: ElectronApplication
  let page: Page

  test.beforeAll(async() => {
    const launched = await launchWithMarkdown('\n', { suppressErrorDialog: true })
    app = launched.app
    page = launched.page
    await waitForMenuReady(app)

    // Switch the UI language to zh-CN before any heading is created so the
    // HeadingCopyLink attachment is built under the non-en locale that used to
    // crash. Mirror the real main-process order (language-changed precedes the
    // preferences sync), same as the G8 test above.
    await sendIpcToRenderer(app, 'language-changed', 'zh-CN')
    await sendIpcToRenderer(app, 'mt::user-preference', { language: 'zh-CN' })
    await page.waitForTimeout(400)
  })

  test.afterAll(async() => {
    if (app) await app.close()
  })

  test('typing `# Hello` renders an h1 with the right text under zh-CN', async() => {
    await focusEditor(page)
    // The leading `#` + space is the ATX-heading markdown shortcut; the engine
    // converts the empty paragraph to an atx-heading on input.
    await typeIntoEditor(page, '# Hello')

    const h1 = page.locator('.editor-component h1')
    await expect(h1).toHaveCount(1, { timeout: 5000 })
    await expect(h1.first()).toContainText('Hello')

    const markdown = await getMarkdownContent(page, app)
    expect(markdown).toContain('# Hello')

    // The whole point of the guard: building HeadingCopyLink via muya.i18n.t
    // under zh-CN must not surface a renderer error.
    await expectNoRendererErrors(app)
  })

  test('typing `## H2` renders an h2 with the right text under zh-CN', async() => {
    // Continue in the same zh-CN session: caret at end of the h1, press Enter
    // to open a fresh empty paragraph, then type the level-2 ATX shortcut.
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(150)
    await typeIntoEditor(page, '## H2')

    const h2 = page.locator('.editor-component h2')
    await expect(h2).toHaveCount(1, { timeout: 5000 })
    await expect(h2.first()).toContainText('H2')

    const markdown = await getMarkdownContent(page, app)
    expect(markdown).toContain('## H2')

    await expectNoRendererErrors(app)
  })
})
