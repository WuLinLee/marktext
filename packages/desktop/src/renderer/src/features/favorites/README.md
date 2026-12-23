# Global favorites

This folder is a self-contained renderer feature. It owns the favorite model,
storage, state, row star button and sidebar panel.

## Upstream integration points

- `components/sideBar/treeFile.vue`, `treeFolder.vue` and `treeOpenedTab.vue` mount the star button.
- `components/sideBar/index.vue` mounts the Favorites sidebar view.
- `store/layout.ts`, the View menu, and platform keybinding maps expose the toggle.

No editor, export, theme or Markdown parsing code depends on this feature.

## Data

Favorites are stored under `marktext.favorites.v1` in renderer local storage.
Entries contain an absolute path, display name, kind (`file` or `folder`) and
creation timestamp. Storage events synchronize open windows. The list is not
keyed by workspace, so identically named files in different folders coexist.
Top-level entry order is the array order in this same record. Folder content
order is stored separately under `marktext.favorites.order.v1`, keyed by the
parent folder. It only affects ordering inside Favorites, not the file tree or
the files on disk.

## Updating from upstream

Merge `upstream/develop` into the feature branch and resolve only conflicts at
the integration points listed above. Do not rewrite the feature branch history.

## Interaction

- Click the star button in the sidebar footer to switch between Favorites and
  the file tree. The View menu also exposes the same toggle.
- Click a favorited folder to expand it inline. Open folders reuse MarkText's
  live project tree; other folders are read one level at a time from disk.
- Drag favorite entries to reorder them. Entries inside an expanded folder can
  be reordered only within that same parent folder and cannot be moved to the
  favorites root or another folder.
- Reordering persists across restarts and is scoped to the Favorites panel.
- Favorites intentionally has no keyboard shortcut. Every original MarkText
  shortcut and its default binding remains unchanged.
