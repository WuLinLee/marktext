import type Content from '../block/base/content';
import type { ScrollPage } from '../block/scrollPage';
import type { TState } from '../state/types';
import type { ITextSelectionState } from './types';
import diff from 'fast-diff';
import { contentPath } from './state';
import { SelectionType } from './types';

// Zero-based source-mode line and character coordinates.
export interface IIndexPosition {
    line: number;
    ch: number;
}

export interface IIndexCursor {
    anchor: IIndexPosition | null;
    focus: IIndexPosition | null;
}

// ASCII markers must survive Markdown parsing as literal text and be unlikely
// to occur in documents. Non-ASCII control/PUA markers may be stripped.
const ANCHOR_SENTINEL = 'mUyAcUrSoRzZqAnChOr9x7kPvWb';
const FOCUS_SENTINEL = 'mUyAcUrSoRzZqFoCuS4t2nDhGj';

function _clampOffset(offset: number, length: number): number {
    if (!Number.isInteger(offset))
        return 0;

    return Math.min(Math.max(offset, 0), length);
}

function _pipeOffsets(line: string): number[] {
    const offsets: number[] = [];
    let backslashes = 0;
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '\\') {
            backslashes++;
            continue;
        }
        if (char === '|' && backslashes % 2 === 0)
            offsets.push(i);
        backslashes = 0;
    }
    return offsets;
}

interface ITableCellSpan {
    start: number;
    end: number;
}

export interface ITableCursorPosition {
    tableIndex: number;
    row: number;
    column: number;
    offset: number;
}

export interface ITableCursorPositions {
    anchor: ITableCursorPosition | null;
    focus: ITableCursorPosition | null;
}

function _tableCellSpans(line: string): ITableCellSpan[] | null {
    const firstNonSpace = line.search(/\S/);
    const lastNonSpace = line.length - line.trimEnd().length - 1;
    const pipes = _pipeOffsets(line);
    if (
        firstNonSpace < 0
        || pipes.length < 2
        || pipes[0] !== firstNonSpace
        || pipes[pipes.length - 1] !== lastNonSpace
    )
        return null;

    return pipes.slice(1).map((pipe, index) => ({
        start: pipes[index]! + 1,
        end: pipe,
    }));
}

function _isTableDelimiterLine(line: string): boolean {
    const cells = _tableCellSpans(line);
    return !!cells && cells.length > 0 && cells.every(({ start, end }) =>
        /^:?-+:?$/.test(line.slice(start, end).trim()),
    );
}

function _isTableDataLine(lines: string[], lineIndex: number): boolean {
    const cells = _tableCellSpans(lines[lineIndex]!);
    if (!cells || _isTableDelimiterLine(lines[lineIndex]!))
        return false;

    if (lineIndex + 1 < lines.length && _isTableDelimiterLine(lines[lineIndex + 1]!))
        return true;

    for (let i = lineIndex - 1; i >= 0; i--) {
        if (!_tableCellSpans(lines[i]!))
            return false;
        if (_isTableDelimiterLine(lines[i]!))
            return true;
    }
    return false;
}

function _tableCellPosition(
    line: string,
    ch: number,
): { column: number; offset: number } | null {
    const cells = _tableCellSpans(line);
    if (!cells)
        return null;

    const matchedColumn = cells.findIndex(({ end }) => ch <= end);
    const column = matchedColumn < 0 ? cells.length - 1 : matchedColumn;
    const cell = cells[column]!;
    const rawCell = line.slice(cell.start, cell.end);
    const leadingWhitespace = rawCell.length - rawCell.trimStart().length;
    const content = rawCell.trim();
    const relative = Math.min(Math.max(ch - cell.start, 0), rawCell.length);
    return {
        column,
        offset: Math.min(
            Math.max(relative - leadingWhitespace, 0),
            content.length,
        ),
    };
}

/**
 * Resolve cursor endpoints directly to table row/cell coordinates in the
 * normalized Markdown. Unlike sentinel injection, this does not depend on
 * re-parsing formatting markers inside a table cell.
 */
export function locateTableCursorPositions(
    markdown: string,
    cursor: IIndexCursor,
): ITableCursorPositions | null {
    if (!cursor.anchor || !cursor.focus)
        return null;

    const lines = markdown.split('\n');
    let tableIndex = 0;
    let anchor: ITableCursorPosition | null = null;
    let focus: ITableCursorPosition | null = null;

    const locate = (lineIndex: number, ch: number, row: number) => {
        const position = _tableCellPosition(lines[lineIndex]!, _clampOffset(ch, lines[lineIndex]!.length));
        return position ? { tableIndex, row, ...position } : null;
    };

    for (let i = 0; i < lines.length; i++) {
        if (
            !_tableCellSpans(lines[i]!)
            || i + 1 >= lines.length
            || !_isTableDelimiterLine(lines[i + 1]!)
        )
            continue;

        if (cursor.anchor.line === i)
            anchor = locate(i, cursor.anchor.ch, 0);
        if (cursor.focus.line === i)
            focus = locate(i, cursor.focus.ch, 0);

        let row = 1;
        let lineIndex = i + 2;
        while (
            lineIndex < lines.length
            && _tableCellSpans(lines[lineIndex]!)
            && !_isTableDelimiterLine(lines[lineIndex]!)
        ) {
            if (cursor.anchor.line === lineIndex)
                anchor = locate(lineIndex, cursor.anchor.ch, row);
            if (cursor.focus.line === lineIndex)
                focus = locate(lineIndex, cursor.focus.ch, row);
            row++;
            lineIndex++;
        }
        tableIndex++;
        i = lineIndex - 1;
    }

    return anchor || focus ? { anchor, focus } : null;
}

// GFM ignores padding whitespace inside a cell. Place its marker in the
// trimmed cell text so parsing cannot drop it or move it into a separator.
function _tableInjectionOffset(line: string, ch: number): number | null {
    const cells = _tableCellSpans(line);
    if (!cells)
        return null;

    const position = _tableCellPosition(line, ch);
    if (!position)
        return null;
    const cell = cells[position.column]!;
    const rawCell = line.slice(cell.start, cell.end);
    const leadingWhitespace = rawCell.length - rawCell.trimStart().length;
    return cell.start + leadingWhitespace + position.offset;
}

function _sourceInjectionOffset(
    lines: string[],
    lineIndex: number,
    ch: number,
): number {
    const line = lines[lineIndex]!;
    const clamped = _clampOffset(ch, line.length);
    if (!_isTableDataLine(lines, lineIndex))
        return clamped;
    return _tableInjectionOffset(line, clamped) ?? clamped;
}

function _insertSentinels(
    line: string,
    insertions: { offset: number; sentinel: string }[],
): string {
    let result = '';
    let previous = 0;
    for (const { offset, sentinel } of insertions) {
        result += line.slice(previous, offset) + sentinel;
        previous = offset;
    }
    return result + line.slice(previous);
}

// Return null when either source line no longer exists.
export function injectSentinels(
    markdown: string,
    cursor: IIndexCursor,
): string | null {
    const { anchor, focus } = cursor;
    if (!anchor || !focus)
        return null;

    const lines = markdown.split('\n');
    const isValidLine = (line: number): boolean =>
        Number.isInteger(line) && line >= 0 && line < lines.length;

    if (!isValidLine(anchor.line) || !isValidLine(focus.line))
        return null;

    const anchorText = lines[anchor.line]!;
    const focusText = lines[focus.line]!;
    const anchorCh = _clampOffset(anchor.ch, anchorText.length);
    const focusCh = _clampOffset(focus.ch, focusText.length);

    if (anchor.line === focus.line) {
        const anchorOffset = _sourceInjectionOffset(lines, anchor.line, anchorCh);
        const focusOffset = _sourceInjectionOffset(lines, focus.line, focusCh);
        const anchorInsertion = { offset: anchorOffset, sentinel: ANCHOR_SENTINEL };
        const focusInsertion = { offset: focusOffset, sentinel: FOCUS_SENTINEL };
        const forward = anchorOffset === focusOffset
            ? anchorCh <= focusCh
            : anchorOffset < focusOffset;
        lines[anchor.line] = _insertSentinels(
            anchorText,
            forward ? [anchorInsertion, focusInsertion] : [focusInsertion, anchorInsertion],
        );
    }
    else {
        const anchorOffset = _sourceInjectionOffset(lines, anchor.line, anchorCh);
        const focusOffset = _sourceInjectionOffset(lines, focus.line, focusCh);
        lines[anchor.line] = _insertSentinels(
            anchorText,
            [{ offset: anchorOffset, sentinel: ANCHOR_SENTINEL }],
        );
        lines[focus.line] = _insertSentinels(
            focusText,
            [{ offset: focusOffset, sentinel: FOCUS_SENTINEL }],
        );
    }

    return lines.join('\n');
}

interface ISentinelHit {
    block: Content;
    offset: number;
}

// Find a marker without mutating the transient tree; offsets exclude that marker.
function _findSentinel(scrollPage: ScrollPage, sentinel: string): ISentinelHit | null {
    let hit: ISentinelHit | null = null;

    scrollPage.depthFirstTraverse((node) => {
        if (hit || !node.isContent())
            return;

        const idx = node.text.indexOf(sentinel);
        if (idx > -1)
            hit = { block: node, offset: idx };
    });

    return hit;
}

// Return sentinel-free paths and offsets, or null when neither endpoint resolves.
// Do not retain block references: the caller replaces the transient tree immediately.
export function resolveSentinelCursor(scrollPage: ScrollPage): ITextSelectionState | null {
    const anchorHit = _findSentinel(scrollPage, ANCHOR_SENTINEL);
    const focusHit = _findSentinel(scrollPage, FOCUS_SENTINEL);

    if (!anchorHit && !focusHit)
        return null;

    const anchor = anchorHit ?? focusHit!;
    const focus = focusHit ?? anchorHit!;

    let anchorOffset = anchor.offset;
    let focusOffset = focus.offset;

    // When both sentinels live in the same block, the second one's recorded
    // offset is shifted by the first sentinel's length. Normalize so both
    // offsets are expressed against the sentinel-free text.
    if (anchor.block === focus.block) {
        if (anchorOffset <= focusOffset)
            focusOffset = Math.max(focusOffset - ANCHOR_SENTINEL.length, anchorOffset);
        else
            anchorOffset = Math.max(anchorOffset - FOCUS_SENTINEL.length, focusOffset);
    }

    return {
        kind: SelectionType.TEXT,
        anchor: {
            offset: anchorOffset,
            path: contentPath(anchor.block),
        },
        focus: {
            offset: focusOffset,
            path: contentPath(focus.block),
        },
    };
}

// Mutate the supplied state at a text path with a clamped offset.
// Return false when the path has no string text; callers must supply a throwaway clone.
function _injectSentinelAtPath(
    state: TState[],
    path: readonly (string | number)[],
    offset: number,
    sentinel: string,
): boolean {
    if (path.length === 0)
        return false;

    let node: unknown = state;
    for (let i = 0; i < path.length - 1; i++) {
        if (node == null || typeof node !== 'object')
            return false;
        node = (node as Record<string | number, unknown>)[path[i]!];
    }

    const key = path[path.length - 1]!;
    if (node == null || typeof node !== 'object')
        return false;

    const holder = node as Record<string | number, unknown>;
    const text = holder[key];
    if (typeof text !== 'string')
        return false;

    const at = _clampOffset(offset, text.length);
    holder[key] = text.substring(0, at) + sentinel + text.substring(at);

    return true;
}

// Insert markers into the supplied cloned state at the selection endpoints.
// Return null when neither endpoint resolves to text.
export function injectStateSentinels(
    state: TState[],
    selection: ITextSelectionState,
): TState[] | null {
    const anchorPath = selection.anchor.path;
    const focusPath = selection.focus.path;
    const anchorOffset = selection.anchor.offset;
    const focusOffset = selection.focus.offset;

    const sameBlock
        = anchorPath.length === focusPath.length
            && anchorPath.every((seg, i) => seg === focusPath[i]);

    const inject = (
        path: readonly (string | number)[],
        offset: number,
        sentinel: string,
    ): boolean => _injectSentinelAtPath(state, path, offset, sentinel);

    if (!sameBlock) {
        const anchorOk = inject(anchorPath, anchorOffset, ANCHOR_SENTINEL);
        const focusOk = inject(focusPath, focusOffset, FOCUS_SENTINEL);

        return anchorOk || focusOk ? state : null;
    }

    // Same block: inject the earlier offset first (unshifted), then the later
    // one shifted by the first sentinel's length.
    let ok: boolean;
    if (anchorOffset <= focusOffset) {
        ok = inject(anchorPath, anchorOffset, ANCHOR_SENTINEL);
        ok = inject(focusPath, focusOffset + ANCHOR_SENTINEL.length, FOCUS_SENTINEL) || ok;
    }
    else {
        ok = inject(focusPath, focusOffset, FOCUS_SENTINEL);
        ok = inject(anchorPath, anchorOffset + FOCUS_SENTINEL.length, ANCHOR_SENTINEL) || ok;
    }

    return ok ? state : null;
}

// Scan without allocating a line array for large documents.
function _lineColAt(markdown: string, idx: number): IIndexPosition {
    let line = 0;
    for (let i = 0; i < idx; i++) {
        if (markdown.charCodeAt(i) === 10 /* \n */)
            line++;
    }
    const lastNewline = markdown.lastIndexOf('\n', idx - 1);

    return { line, ch: idx - (lastNewline + 1) };
}

function _offsetAtLineCol(markdown: string, position: IIndexPosition): number {
    const line = Number.isFinite(position.line) ? Math.max(Math.floor(position.line), 0) : 0;
    let lineStart = 0;
    for (let current = 0; current < line; current++) {
        const newline = markdown.indexOf('\n', lineStart);
        if (newline === -1)
            return markdown.length;
        lineStart = newline + 1;
    }
    const lineEnd = markdown.indexOf('\n', lineStart);
    const lineLength = (lineEnd === -1 ? markdown.length : lineEnd) - lineStart;
    const ch = Number.isFinite(position.ch) ? Math.floor(position.ch) : 0;
    return lineStart + Math.min(Math.max(ch, 0), lineLength);
}

function _mapCursorBetweenMarkdown(
    fromMarkdown: string,
    toMarkdown: string,
    cursor: IIndexCursor,
): IIndexCursor {
    if (fromMarkdown === toMarkdown)
        return cursor;

    const changes = diff(fromMarkdown, toMarkdown);
    const mapOffset = (target: number): number => {
        const bounded = Math.min(Math.max(target, 0), fromMarkdown.length);
        let fromOffset = 0;
        let toOffset = 0;
        for (const [operation, text] of changes) {
            const length = text.length;
            if (operation === 0) {
                if (bounded < fromOffset + length)
                    return toOffset + bounded - fromOffset;
                fromOffset += length;
                toOffset += length;
            }
            else if (operation === -1) {
                if (bounded < fromOffset + length)
                    return toOffset;
                fromOffset += length;
            }
            else if (operation === 1) {
                toOffset += length;
            }
        }
        return toOffset;
    };
    const mapPosition = (position: IIndexPosition | null): IIndexPosition | null => {
        if (!position)
            return null;
        const targetOffset = mapOffset(_offsetAtLineCol(fromMarkdown, position));
        return _lineColAt(toMarkdown, targetOffset);
    };

    return {
        anchor: mapPosition(cursor.anchor),
        focus: mapPosition(cursor.focus),
    };
}

/**
 * Translate a cursor from the normalized Markdown produced by the WYSIWYG
 * serializer back to the original source text. Consecutive blank lines (and
 * other whitespace normalized by the serializer) make raw offsets differ.
 */
export function mapCursorToSource(
    normalizedMarkdown: string,
    sourceMarkdown: string,
    cursor: IIndexCursor,
): IIndexCursor {
    return _mapCursorBetweenMarkdown(normalizedMarkdown, sourceMarkdown, cursor);
}

/**
 * Translate a source-mode cursor into the normalized Markdown parsed by the
 * WYSIWYG engine. Source files may contain whitespace or spacing that the
 * serializer does not preserve at the same offsets.
 */
export function mapCursorFromSource(
    sourceMarkdown: string,
    normalizedMarkdown: string,
    cursor: IIndexCursor,
): IIndexCursor {
    return _mapCursorBetweenMarkdown(sourceMarkdown, normalizedMarkdown, cursor);
}

function _findOffsetInMarkdown(
    markdown: string,
    sentinel: string,
): IIndexPosition | null {
    const idx = markdown.indexOf(sentinel);
    if (idx === -1)
        return null;

    return _lineColAt(markdown, idx);
}

// Resolve both markers to sentinel-free line/ch coordinates.
// Return null if a required marker was lost during serialization.
export function locateSentinelOffsets(markdown: string): IIndexCursor | null {
    const anchorRaw = _findOffsetInMarkdown(markdown, ANCHOR_SENTINEL);
    const focusRaw = _findOffsetInMarkdown(markdown, FOCUS_SENTINEL);

    if (!anchorRaw && !focusRaw)
        return null;

    const anchorIdx = markdown.indexOf(ANCHOR_SENTINEL);
    const focusIdx = markdown.indexOf(FOCUS_SENTINEL);

    const cleanLineCh = (
        raw: IIndexPosition | null,
        ownIdx: number,
        otherIdx: number,
        otherLen: number,
    ): IIndexPosition | null => {
        if (!raw)
            return null;
        // Only same-line earlier sentinels shift `ch`; earlier-line ones don't.
        if (otherIdx !== -1 && otherIdx < ownIdx) {
            const otherLine = _lineColAt(markdown, otherIdx).line;
            if (otherLine === raw.line)
                return { line: raw.line, ch: raw.ch - otherLen };
        }

        return raw;
    };

    const anchor = cleanLineCh(anchorRaw, anchorIdx, focusIdx, FOCUS_SENTINEL.length);
    const focus = cleanLineCh(focusRaw, focusIdx, anchorIdx, ANCHOR_SENTINEL.length);

    return {
        anchor: anchor ?? focus,
        focus: focus ?? anchor,
    };
}
