<template>
  <div class="favorites-panel" data-testid="favorites-panel">
    <div class="favorites-header">
      <span class="favorites-title">{{ t('sideBar.favorites.title') }}</span>
      <span v-if="favorites.length" class="favorites-count">{{ favorites.length }}</span>
    </div>
    <div
      ref="favoritesBody"
      class="favorites-body"
    >
      <div v-if="!favorites.length" class="favorites-empty">
        <StarFilled aria-hidden="true" />
        <strong>{{ t('sideBar.favorites.empty') }}</strong>
        <span>{{ t('sideBar.favorites.hint') }}</span>
      </div>
      <div
        v-else
        ref="favoritesList"
        class="favorites-list"
        role="list"
      >
        <div
          v-for="item in favorites"
          :key="item.pathname"
          class="favorite-root-item"
          :data-favorite-order-id="item.pathname"
        >
          <div
            class="favorite-row"
            :class="{
              current: isCurrent(item),
              missing: favoritesStore.isMissing(item.pathname),
              expanded: isFolderExpanded(item)
            }"
            role="button"
            tabindex="0"
            :title="item.pathname"
            :aria-expanded="item.kind === 'folder' ? isFolderExpanded(item) : undefined"
            data-testid="favorite-row"
            @click="openFavorite(item)"
            @keydown.enter.self="openFavorite(item)"
            @keydown.space.self.prevent="openFavorite(item)"
          >
            <el-icon
              v-if="item.kind === 'folder'"
              class="favorite-expand-icon"
              :class="{ expanded: isFolderExpanded(item) }"
              aria-hidden="true"
            >
              <ArrowRight />
            </el-icon>
            <span
              v-else
              class="favorite-expand-spacer"
            />
            <el-icon class="favorite-kind-icon" aria-hidden="true">
              <Folder v-if="item.kind === 'folder'" />
              <Document v-else />
            </el-icon>
            <span class="favorite-copy">
              <span class="favorite-name">{{ item.name }}</span>
              <span class="favorite-location">
                {{
                  favoritesStore.isMissing(item.pathname)
                    ? t('sideBar.favorites.missing')
                    : locationOf(item)
                }}
              </span>
            </span>
            <favorite-toggle :pathname="item.pathname" :name="item.name" :kind="item.kind" />
          </div>
          <div
            v-if="isFolderExpanded(item)"
            class="favorite-folder-expansion"
          >
            <div
              v-if="isFolderLoading(item)"
              class="favorite-expansion-status"
            >
              {{ t('sideBar.tree.loadingFolder') }}
            </div>
            <div
              v-else-if="hasFolderError(item)"
              class="favorite-expansion-status"
            >
              {{ t('sideBar.tree.unavailableFolder') }}
            </div>
            <favorite-folder-node
              v-else
              :folder="resolvedFolder(item)"
              :depth="1"
              :scroll-container="favoritesBody"
              contents-only
              @open-file="openTreeFile"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { ArrowRight, Document, Folder, StarFilled } from '@element-plus/icons-vue'
import { useEditorStore } from '@/store/editor'
import { useProjectStore } from '@/store/project'
import FavoriteToggle from './FavoriteToggle.vue'
import FavoriteFolderNode from './FavoriteFolderNode.vue'
import type { FavoriteEntry } from '../model'
import { favoriteKey, useFavoritesStore } from '../store'
import { loadFavoriteFolder } from '../fsTree'
import type { TreeFolderNode } from '@/components/sideBar/types'
import { useDragReorder } from '@/components/useTabReorder'

const { t } = useI18n()
const favoritesStore = useFavoritesStore()
const editorStore = useEditorStore()
const projectStore = useProjectStore()
const { favorites } = storeToRefs(favoritesStore)
const { currentFile } = storeToRefs(editorStore)

const expandedFolders = reactive(new Set<string>())
const folderLoading = reactive(new Set<string>())
const folderErrors = reactive<Record<string, boolean>>({})
const folderCache = reactive<Record<string, TreeFolderNode>>({})
const favoritesBody = ref<HTMLElement | null>(null)
const favoritesList = ref<HTMLElement | null>(null)

useDragReorder(favoritesList, favoritesBody, {
  direction: 'vertical',
  itemAttribute: 'data-favorite-order-id',
  canMove: (element, handle) => {
    const row = handle?.closest('.favorite-row')
    return !!row && row.parentElement === element
  },
  onDrop: (fromId, toId) => {
    favoritesStore.reorderFavorites(fromId, toId)
  }
})

const syntheticFolder = (item: FavoriteEntry): TreeFolderNode => ({
  pathname: item.pathname,
  name: item.name,
  isDirectory: true,
  isFile: false,
  isMarkdown: false,
  folders: [],
  files: []
})

const resolvedFolder = (item: FavoriteEntry): TreeFolderNode => {
  const projectFolder = projectStore.FIND_TREE_NODE(item.pathname)
  if (projectFolder?.isDirectory) return projectFolder
  return folderCache[favoriteKey(item.pathname)] ?? syntheticFolder(item)
}

const isFolderExpanded = (item: FavoriteEntry): boolean =>
  item.kind === 'folder' && expandedFolders.has(favoriteKey(item.pathname))

const isFolderLoading = (item: FavoriteEntry): boolean =>
  item.kind === 'folder' && folderLoading.has(favoriteKey(item.pathname))

const hasFolderError = (item: FavoriteEntry): boolean =>
  item.kind === 'folder' && !!folderErrors[favoriteKey(item.pathname)]

const locationOf = (item: FavoriteEntry): string => {
  const parent = window.path.dirname(item.pathname)
  return parent === item.pathname ? item.pathname : parent
}

const isCurrent = (item: FavoriteEntry): boolean =>
  item.kind === 'file' &&
  !!currentFile.value &&
  window.fileUtils.isSamePathSync(currentFile.value.pathname, item.pathname)

const toggleFavoriteFolder = async(item: FavoriteEntry): Promise<void> => {
  const key = favoriteKey(item.pathname)
  if (expandedFolders.has(key)) {
    expandedFolders.delete(key)
    return
  }
  expandedFolders.add(key)
  delete folderErrors[key]
  if (projectStore.FIND_TREE_NODE(item.pathname)?.isDirectory || folderCache[key]) return
  folderLoading.add(key)
  try {
    folderCache[key] = await loadFavoriteFolder(item.pathname)
  } catch {
    folderErrors[key] = true
  } finally {
    folderLoading.delete(key)
  }
}

const openFavorite = async(item: FavoriteEntry): Promise<void> => {
  if (!(await favoritesStore.checkAvailability(item))) return
  if (item.kind === 'folder') {
    await toggleFavoriteFolder(item)
  } else {
    openTreeFile(item.pathname)
  }
}

const openTreeFile = (pathname: string): void => {
  window.electron.ipcRenderer.send('mt::open-file', pathname, {})
}

const refresh = (): void => {
  void favoritesStore.refreshAvailability()
}

onMounted(() => {
  refresh()
  window.addEventListener('focus', refresh)
})

onBeforeUnmount(() => {
  window.removeEventListener('focus', refresh)
})
</script>

<style scoped>
.favorites-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  color: var(--sideBarColor);
}

.favorites-header {
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  height: 32px;
  padding: 0 10px 0 12px;
  border-bottom: 1px solid var(--itemBgColor);
}

.favorites-title {
  flex: 1;
  font-size: 13px;
  color: var(--sideBarTitleColor);
}

.favorites-count {
  min-width: 18px;
  padding: 0 5px;
  border-radius: 9px;
  font-size: 11px;
  line-height: 18px;
  text-align: center;
  color: var(--sideBarTextColor);
  background: var(--sideBarItemHoverBgColor);
}

.favorites-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.favorites-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 9px;
  padding: 46px 24px 24px;
  text-align: center;
  color: var(--sideBarTextColor);

  svg {
    width: 28px;
    height: 28px;
    color: var(--sideBarIconColor);
    opacity: 0.55;
  }

  strong {
    font-size: 13px;
    font-weight: 500;
    color: var(--sideBarTitleColor);
  }

  span {
    font-size: 12px;
    line-height: 1.6;
    opacity: 0.78;
  }
}

.favorites-list {
  padding: 4px 0;
}

.favorite-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 3px 7px 3px 11px;
  cursor: default;
  outline: none;

  &:hover {
    background: var(--sideBarItemHoverBgColor);
  }

  &:focus-visible {
    box-shadow: inset 0 0 0 1px var(--themeColor);
  }

  &.current {
    background: var(--themeColor20);

    .favorite-name {
      color: var(--sideBarTitleColor);
    }
  }

  &.missing {
    .favorite-kind-icon,
    .favorite-copy {
      opacity: 0.55;
    }

    .favorite-location {
      color: var(--colorWarning, #d19a66);
    }
  }
}

.favorite-expand-icon,
.favorite-expand-spacer {
  flex: 0 0 auto;
  width: 12px;
  height: 12px;
}

.favorite-expand-icon {
  color: var(--sideBarIconColor);
  transition: transform 0.16s ease;

  &.expanded {
    transform: rotate(90deg);
  }
}

.favorite-expansion-status {
  padding: 4px 10px 4px 41px;
  font-size: 12px;
  color: var(--sideBarTextColor);
  opacity: 0.74;
}

.favorite-kind-icon {
  flex: 0 0 auto;
  width: 15px;
  height: 15px;
  color: var(--sideBarIconColor);
}

.favorite-copy {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  gap: 1px;
}

.favorite-name,
.favorite-location {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.favorite-name {
  font-size: 13px;
  line-height: 18px;
  color: var(--sideBarColor);
}

.favorite-location {
  font-size: 11px;
  line-height: 14px;
  color: var(--sideBarTextColor);
  opacity: 0.68;
}
</style>
