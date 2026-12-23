<template>
  <div
    class="title-view-controls"
    role="toolbar"
    :aria-label="t('menu.view.view')"
  >
    <icon-tooltip
      :content="t('menu.view.toggleSidebar')"
      placement="left"
    >
      <button
        type="button"
        class="plain-button title-view-button"
        :class="{ active: filesActive }"
        :aria-label="t('menu.view.toggleSidebar')"
        :aria-pressed="filesActive"
        @click.stop="toggleLayout('showSideBar')"
      >
        <svg
          v-if="filesActive"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            fill="currentColor"
            d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z"
          />
        </svg>
        <FolderOpened
          v-else
          aria-hidden="true"
        />
      </button>
    </icon-tooltip>
    <icon-tooltip
      :content="t('menu.view.toggleFavorites')"
      placement="left"
    >
      <button
        type="button"
        class="plain-button title-view-button"
        :class="{ active: favoritesActive }"
        :aria-label="t('menu.view.toggleFavorites')"
        :aria-pressed="favoritesActive"
        @click.stop="toggleLayout('showFavorites')"
      >
        <StarFilled v-if="favoritesActive" aria-hidden="true" />
        <Star v-else aria-hidden="true" />
      </button>
    </icon-tooltip>
    <icon-tooltip
      :content="t('menu.view.sourceCodeMode')"
      placement="left"
    >
      <button
        type="button"
        class="plain-button title-view-button"
        :class="{ active: sourceCode }"
        :aria-label="t('menu.view.sourceCodeMode')"
        :aria-pressed="sourceCode"
        :disabled="sourceDisabled"
        @mousedown="handleSourceMouseDown"
        @click="handleSourceClick"
      >
        <svg
          v-if="sourceCode"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            fill="currentColor"
            d="M4 20h4l10.5-10.5-4-4L4 16v4Zm16.7-12.7a1 1 0 0 0 0-1.4l-2.6-2.6a1 1 0 0 0-1.4 0L15 5l4 4 1.7-1.7Z"
          />
        </svg>
        <EditPen
          v-else
          aria-hidden="true"
        />
      </button>
    </icon-tooltip>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { EditPen, FolderOpened, Star, StarFilled } from '@element-plus/icons-vue'
import { useLayoutStore } from '@/store/layout'
import { usePreferencesStore } from '@/store/preferences'
import { useEditorStore } from '@/store/editor'
import IconTooltip from '@/components/iconTooltip/index.vue'

const { t } = useI18n()
const layoutStore = useLayoutStore()
const preferencesStore = usePreferencesStore()
const editorStore = useEditorStore()
const { showSideBar, rightColumn } = storeToRefs(layoutStore)
const { sourceCode } = storeToRefs(preferencesStore)
const { currentFile } = storeToRefs(editorStore)

const filesActive = computed(() => showSideBar.value && rightColumn.value === 'files')
const favoritesActive = computed(() => showSideBar.value && rightColumn.value === 'favorites')
const sourceDisabled = computed(() =>
  !currentFile.value || !!currentFile.value.readOnly || !!currentFile.value.modeChanging
)

const toggleLayout = (entry: 'showSideBar' | 'showFavorites'): void => {
  layoutStore.TOGGLE_LAYOUT_ENTRY(entry)
  layoutStore.DISPATCH_LAYOUT_MENU_ITEMS()
}

const toggleSourceCode = (): void => {
  if (sourceDisabled.value) return
  preferencesStore.TOGGLE_VIEW_MODE('sourceCode')
  preferencesStore.DISPATCH_EDITOR_VIEW_STATE({ sourceCode: preferencesStore.sourceCode })
}

const handleSourceMouseDown = (event: MouseEvent): void => {
  if (event.button !== 0) return
  event.preventDefault()
  event.stopPropagation()
  toggleSourceCode()
}

const handleSourceClick = (event: MouseEvent): void => {
  event.stopPropagation()
  if (event.detail === 0) toggleSourceCode()
}
</script>

<style scoped>
.title-view-controls {
  position: fixed;
  right: 8px;
  bottom: 8px;
  z-index: 120;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  background: transparent;
  -webkit-app-region: no-drag;
}

.title-view-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 4px;
  color: var(--editorColor50);
  background: transparent;
  transition: color 0.15s ease, background-color 0.15s ease;

  &:hover:not(:disabled) {
    color: var(--editorColor);
    background: var(--sideBarItemHoverBgColor);
  }

  &.active {
    color: var(--themeColor);
    background: transparent;
  }

  &:focus-visible {
    outline: 1px solid var(--themeColor);
    outline-offset: -1px;
  }

  &:disabled {
    opacity: 0.35;
    cursor: default;
  }

  svg {
    width: 15px;
    height: 15px;
  }
}
</style>
