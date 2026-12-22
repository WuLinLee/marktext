export interface FileSideBarToggleResult {
  showSideBar: boolean
  rightColumn: 'files'
}

/** Ctrl+J always controls the original file tree, never Favorites or Search. */
export const resolveFileSideBarToggle = (
  showSideBar: boolean,
  rightColumn: string
): FileSideBarToggleResult => ({
  showSideBar: !(showSideBar && rightColumn === 'files'),
  rightColumn: 'files'
})
