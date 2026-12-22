<template>
  <div class="favorites-panel" data-testid="favorites-panel">
    <div class="favorites-header">
      <span class="favorites-title">{{ t('sideBar.favorites.title') }}</span>
      <span v-if="favorites.length" class="favorites-count">{{ favorites.length }}</span>
    </div>
    <div class="favorites-body">
      <div v-if="!favorites.length" class="favorites-empty">
        <StarFilled aria-hidden="true" />
        <strong>{{ t('sideBar.favorites.empty') }}</strong>
        <span>{{ t('sideBar.favorites.hint') }}</span>
      </div>
      <div v-else class="favorites-list" role="list">
        <div
          v-for="item in favorites"
          :key="item.pathname"
          class="favorite-row"
          :class="{
            current: isCurrent(item),
            missing: favoritesStore.isMissing(item.pathname)
          }"
          role="button"
          tabindex="0"
          :title="item.pathname"
          data-testid="favorite-row"
          @click="openFavorite(item)"
          @keydown.enter.self="openFavorite(item)"
          @keydown.space.self.prevent="openFavorite(item)"
        >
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
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { Document, Folder, StarFilled } from '@element-plus/icons-vue'
import { useEditorStore } from '@/store/editor'
import FavoriteToggle from './FavoriteToggle.vue'
import type { FavoriteEntry } from '../model'
import { useFavoritesStore } from '../store'

const { t } = useI18n()
const favoritesStore = useFavoritesStore()
const editorStore = useEditorStore()
const { favorites } = storeToRefs(favoritesStore)
const { currentFile } = storeToRefs(editorStore)

const locationOf = (item: FavoriteEntry): string => {
  const parent = window.path.dirname(item.pathname)
  return parent === item.pathname ? item.pathname : parent
}

const isCurrent = (item: FavoriteEntry): boolean =>
  item.kind === 'file' &&
  !!currentFile.value &&
  window.fileUtils.isSamePathSync(currentFile.value.pathname, item.pathname)

const openFavorite = async(item: FavoriteEntry): Promise<void> => {
  if (!(await favoritesStore.checkAvailability(item))) return
  if (item.kind === 'folder') {
    window.electron.ipcRenderer.send('mt::project-add-folder', item.pathname)
  } else {
    window.electron.ipcRenderer.send('mt::open-file', item.pathname, {})
  }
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
  gap: 8px;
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
