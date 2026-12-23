export type ModeViewportTarget = 'source' | 'rendered'

interface PendingModeViewportAnchor {
  documentId: string
  target: ModeViewportTarget
  ratio: number
}

let pendingModeViewportAnchor: PendingModeViewportAnchor | null = null

const clampRatio = (value: number): number => Math.min(1, Math.max(0, value))
// Keep the caret clear of the viewport edges when the previous ratio was clipped.
const clampVisibleRatio = (value: number): number => Math.min(0.92, Math.max(0.04, value))

/** Converts a cursor's viewport Y coordinate into a 0..1 position within a scroll container. */
export const getViewportRatio = (
  cursorViewportY: number,
  containerViewportTop: number,
  viewportHeight: number
): number | null => {
  if (
    !Number.isFinite(cursorViewportY) ||
    !Number.isFinite(containerViewportTop) ||
    !Number.isFinite(viewportHeight) ||
    viewportHeight <= 0
  ) {
    return null
  }
  return clampRatio((cursorViewportY - containerViewportTop) / viewportHeight)
}

/** Returns the alternate scroll container's `scrollTop` for the same cursor viewport position. */
export const getViewportAnchoredScrollTop = (
  cursorContentY: number,
  viewportHeight: number,
  scrollHeight: number,
  ratio: number
): number | null => {
  if (
    !Number.isFinite(cursorContentY) ||
    !Number.isFinite(viewportHeight) ||
    !Number.isFinite(scrollHeight) ||
    !Number.isFinite(ratio) ||
    viewportHeight <= 0
  ) {
    return null
  }
  const maxScrollTop = Math.max(0, scrollHeight - viewportHeight)
  return Math.min(maxScrollTop, Math.max(0, cursorContentY - viewportHeight * clampRatio(ratio)))
}

/** One-shot handoff between the rendered and source-mode view components. */
export const rememberModeViewportAnchor = (
  documentId: string,
  target: ModeViewportTarget,
  ratio: number
): void => {
  pendingModeViewportAnchor = Number.isFinite(ratio)
    ? { documentId, target, ratio: clampVisibleRatio(ratio) }
    : null
}

export const takeModeViewportAnchor = (
  documentId: string,
  target: ModeViewportTarget
): number | null => {
  if (
    !pendingModeViewportAnchor ||
    pendingModeViewportAnchor.documentId !== documentId ||
    pendingModeViewportAnchor.target !== target
  ) {
    return null
  }
  const { ratio } = pendingModeViewportAnchor
  pendingModeViewportAnchor = null
  return ratio
}

export const clearModeViewportAnchor = (): void => {
  pendingModeViewportAnchor = null
}
