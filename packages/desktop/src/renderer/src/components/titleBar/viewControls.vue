<template>
  <div class="view-controls-dock">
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
          <FolderOpened aria-hidden="true" />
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
        <!-- Preserve the editor selection before the click handler switches modes. -->
        <button
          type="button"
          class="plain-button title-view-button"
          :class="{ active: sourceCode }"
          :aria-label="t('menu.view.sourceCodeMode')"
          :aria-pressed="sourceCode"
          :disabled="sourceDisabled"
          @mousedown="keepEditorFocus"
          @click.stop="toggleSourceCode"
        >
          <EditPen aria-hidden="true" />
        </button>
      </icon-tooltip>
    </div>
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

const keepEditorFocus = (event: MouseEvent): void => {
  event.preventDefault()
}

const toggleSourceCode = (): void => {
  if (sourceDisabled.value) return
  preferencesStore.TOGGLE_VIEW_MODE('sourceCode')
  preferencesStore.DISPATCH_EDITOR_VIEW_STATE({ sourceCode: preferencesStore.sourceCode })
}
</script>

<style scoped>
.view-controls-dock {
  position: fixed;
  right: 8px;
  bottom: 8px;
  z-index: 120;
  width: 34px;
  height: 34px;
  -webkit-app-region: no-drag;
}

.title-view-controls {
  position: absolute;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 5px;
  border: 1px solid var(--floatBorderColor);
  border-radius: 10px;
  background: var(--floatBgColor);
  box-shadow: var(--floatShadow);
  opacity: 0;
  pointer-events: none;
  transform: translateX(6px);
  transition: opacity 0.12s ease, transform 0.12s ease;
  -webkit-app-region: no-drag;
}

.view-controls-dock:hover .title-view-controls,
.view-controls-dock:has(.title-view-button:focus-visible) .title-view-controls {
  opacity: 1;
  pointer-events: auto;
  transform: translateX(0);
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
    background: var(--themeColor20);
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
