import type { IResolvedTextSelection } from '../selection/types';
// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Muya } from '../muya';
import { injectStateSentinels, locateSentinelOffsets, mapCursorToSource } from '../selection/offsetCursor';
import { createTextSelectionState } from '../selection/state';
import { SelectionDirection, SelectionType } from '../selection/types';

// PARITY (gap PG2 / Phase G — G7): `getCursorOffset` is the READ inverse of
// `setCursorByOffset`. It maps the live WYSIWYG block-key caret back to a
// source-mode (CodeMirror) `{ line, ch }` index cursor so toggling
// WYSIWYG -> source opens at the same caret. Legacy muyajs computed this in
// `ContentState.getMuyaIndexCursor`; `@muyajs/core` shipped only the WRITE
// direction until this was re-added.

const bootedHosts: HTMLElement[] = [];
let originalVersion: string | undefined;
let hadVersion = false;

beforeEach(() => {
    hadVersion = 'MUYA_VERSION' in window;
    originalVersion = window.MUYA_VERSION;
    window.MUYA_VERSION = 'test';
});

afterEach(() => {
    while (bootedHosts.length) {
        const host = bootedHosts.pop()!;
        host.remove();
    }
    if (hadVersion)
        window.MUYA_VERSION = originalVersion as string;
    else
        delete (window as Partial<Window>).MUYA_VERSION;
});

function bootMuya(markdown: string): Muya {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const muya = new Muya(host, { markdown } as ConstructorParameters<typeof Muya>[1]);
    muya.init();
    bootedHosts.push(muya.domNode);
    return muya;
}

describe('muya.getCursorOffset() (Phase G — G7)', () => {
    it('maps a collapsed caret in a paragraph to its {line, ch}', () => {
        const muya = bootMuya('first para\n\nsecond para\n\nthird para here\n');
        const third = muya.editor.scrollPage!.lastContentInDescendant()!;
        // Caret after "third " (offset 6) in the third paragraph.
        third.setCursor(6, 6, true);

        const cursor = muya.getCursorOffset();
        expect(cursor).not.toBeNull();
        // Lines: 0 first, 1 blank, 2 second, 3 blank, 4 third.
        expect(cursor!.anchor).toEqual({ line: 4, ch: 6 });
        expect(cursor!.focus).toEqual({ line: 4, ch: 6 });
        // The live document is untouched (no sentinel residue).
        expect(muya.getMarkdown()).not.toContain('mUyAcUrSoR');
    });

    it('maps a caret inside a heading (marker kept in content text)', () => {
        const muya = bootMuya('# Title\n\nbody text\n');
        const heading = muya.editor.scrollPage!.firstContentInDescendant()!;
        heading.setCursor(4, 4, true); // after "# Ti"

        const cursor = muya.getCursorOffset();
        expect(cursor).not.toBeNull();
        expect(cursor!.anchor).toEqual({ line: 0, ch: 4 });
    });

    it('round-trips with setCursorByOffset (set -> read returns the same offset)', () => {
        const muya = bootMuya('alpha\n\nbeta gamma\n\ndelta\n');
        const target = { line: 2, ch: 5 }; // inside "beta gamma" -> after "beta "
        const restored = muya.setCursorByOffset({ anchor: target, focus: target });
        expect(restored).toBe(true);

        const cursor = muya.getCursorOffset();
        expect(cursor).not.toBeNull();
        expect(cursor!.anchor).toEqual(target);
        expect(cursor!.focus).toEqual(target);
    });

    it('maps normalized serialization positions back to raw blank-line offsets', () => {
        const source = '| a |\n\n\n\n## heading\nbody\n';
        const normalized = '| a |\n\n## heading\nbody\n';
        const cursor = {
            anchor: { line: 2, ch: 3 },
            focus: { line: 2, ch: 7 },
        };
        expect(mapCursorToSource(normalized, source, cursor)).toEqual({
            anchor: { line: 4, ch: 3 },
            focus: { line: 4, ch: 7 },
        });
    });

    it('round-trips raw source coordinates across collapsed blank lines', () => {
        const source = '| a |\n\n\n\n## heading\nbody\n';
        const muya = bootMuya(source);
        const target = { line: 4, ch: 3 };
        expect(
            muya.setCursorByOffset({ anchor: target, focus: target }, source),
        ).toBe(true);
        expect(muya.getCursorOffset(source)).toEqual({ anchor: target, focus: target });
    });

    it('resolves a non-collapsed selection within a block to anchor/focus offsets', () => {
        // Asserted at the function level: happy-dom collapses a non-collapsed
        // DOM range across re-render, so we drive injectStateSentinels directly
        // (the resolver computes the sentinel-free anchor/focus offsets).
        const muya = bootMuya('hello world\n');
        const block = muya.editor.scrollPage!.firstContentInDescendant()!;
        const selection: IResolvedTextSelection = {
            anchor: { offset: 0, block, path: [0, 'text'] },
            focus: { offset: 5, block, path: [0, 'text'] },
            isCollapsed: false,
            isSelectionInSameBlock: true,
            direction: SelectionDirection.FORWARD,

        };
        const sentinelState = injectStateSentinels(
            muya.getState(),
            createTextSelectionState(selection.anchor, selection.focus),
        );
        expect(sentinelState).not.toBeNull();
        const md = muya.editor.jsonState.getMarkdownFromState(sentinelState!);
        const cursor = locateSentinelOffsets(md);
        expect(cursor).not.toBeNull();
        expect(cursor!.anchor).toEqual({ line: 0, ch: 0 });
        expect(cursor!.focus).toEqual({ line: 0, ch: 5 });
    });

    it('resolves a BACKWARD same-block selection (anchor after focus)', () => {
        const muya = bootMuya('hello world\n');
        const block = muya.editor.scrollPage!.firstContentInDescendant()!;
        const selection: IResolvedTextSelection = {
            anchor: { offset: 9, block, path: [0, 'text'] }, // after "hello wor"
            focus: { offset: 2, block, path: [0, 'text'] }, //  after "he"
            isCollapsed: false,
            isSelectionInSameBlock: true,
            direction: SelectionDirection.BACKWARD,

        };
        const sentinelState = injectStateSentinels(
            muya.getState(),
            createTextSelectionState(selection.anchor, selection.focus),
        );
        expect(sentinelState).not.toBeNull();
        const md = muya.editor.jsonState.getMarkdownFromState(sentinelState!);
        const cursor = locateSentinelOffsets(md);
        expect(cursor).not.toBeNull();
        // Sentinel-free offsets recovered regardless of injection order.
        expect(cursor!.anchor).toEqual({ line: 0, ch: 9 });
        expect(cursor!.focus).toEqual({ line: 0, ch: 2 });
    });

    it('maps an object-selected image to the start of its source syntax', () => {
        const muya = bootMuya('intro\n\n![alt](image.png)\n\ntail\n');
        const paragraph = muya.editor.scrollPage!.find(1)!;
        if (!paragraph.isParent())
            throw new Error('Expected image paragraph');
        const block = paragraph.firstContentInDescendant()!;
        expect(
            muya.setSelection({
                kind: SelectionType.IMAGE,
                path: block.path,
                range: { start: 0, end: block.text.length },
                raw: block.text,
            }),
        ).toBe(true);

        expect(muya.getCursorOffset()).toEqual({
            anchor: { line: 2, ch: 0 },
            focus: { line: 2, ch: 0 },
        });
    });

    it('maps a table rectangle to the top-left selected cell regardless of drag direction', () => {
        const muya = bootMuya('intro\n\n| a | b |\n| --- | --- |\n| c | d |\n\ntail\n');
        expect(
            muya.setSelection({
                kind: SelectionType.TABLE,
                tablePath: [1],
                anchor: { row: 1, column: 1 },
                focus: { row: 1, column: 0 },
            }),
        ).toBe(true);

        expect(muya.getCursorOffset()).toEqual({
            anchor: { line: 4, ch: 2 },
            focus: { line: 4, ch: 2 },
        });
    });

    it('maps a table rectangle whose selected cells were emptied without losing its row', () => {
        const muya = bootMuya('intro\n\n| a | b |\n| --- | --- |\n| c | d |\n\ntail\n');
        expect(
            muya.setSelection({
                kind: SelectionType.TABLE,
                tablePath: [1],
                anchor: { row: 1, column: 0 },
                focus: { row: 1, column: 1 },
            }),
        ).toBe(true);
        muya.transact(() => muya.editor.selection.table.emptySelectedCells());

        const cursor = muya.getCursorOffset();
        expect(cursor).not.toBeNull();
        expect(cursor!.anchor.line).toBe(4);
        expect(cursor!.focus.line).toBe(4);
    });

    it('returns null when there is no selection', () => {
        const muya = bootMuya('text\n');
        muya.setSelection(null);
        expect(muya.getCursorOffset()).toBeNull();
    });
});
