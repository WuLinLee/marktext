import type { TreeFileNode, TreeFolderNode } from '@/components/sideBar/types'

const isIgnoredName = (name: string): boolean =>
  name === 'node_modules' || name.toLowerCase().endsWith('.asar')

const nameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Reads one folder level with the same visible file kinds as MarkText's project tree. */
export const loadFavoriteFolder = async(pathname: string): Promise<TreeFolderNode> => {
  const normalized = window.path.normalize(pathname)
  const names = (await window.fileUtils.readdir(normalized)).filter((name) => !isIgnoredName(name))
  const folders: TreeFolderNode[] = []
  const files: TreeFileNode[] = []
  await Promise.all(names.map(async(name) => {
    const childPath = window.path.join(normalized, name)
    try {
      const stat = await window.fileUtils.stat(childPath)
      if (stat.isDirectory) {
        folders.push({
          pathname: childPath,
          name,
          isDirectory: true,
          isFile: false,
          isMarkdown: false,
          folders: [],
          files: []
        })
      } else if (stat.isFile && window.fileUtils.hasMarkdownExtension(name)) {
        files.push({
          pathname: childPath,
          name,
          isDirectory: false,
          isFile: true,
          isMarkdown: true
        })
      }
    } catch {
      // The entry may disappear while this folder is being read.
    }
  }))
  folders.sort((a, b) => nameCollator.compare(a.name, b.name))
  files.sort((a, b) => nameCollator.compare(a.name, b.name))
  return {
    pathname: normalized,
    name: window.path.basename(normalized) || normalized,
    isDirectory: true,
    isFile: false,
    isMarkdown: false,
    folders,
    files
  }
}
