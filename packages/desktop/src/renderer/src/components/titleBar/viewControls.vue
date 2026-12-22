<template>
  <div
    class="title-view-controls"
    role="toolbar"
    :aria-label="t('menu.view.view')"
  >
    <icon-tooltip :content="t('menu.view.toggleSidebar')">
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
    <icon-tooltip :content="t('menu.view.toggleFavorites')">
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
    <icon-tooltip :content="t('menu.view.toggleTableOfContents')">
      <button
        type="button"
        class="plain-button title-view-button"
        :class="{ active: showToc }"
        :aria-label="t('menu.view.toggleTableOfContents')"
        :aria-pressed="showToc"
        @click.stop="toggleLayout('showToc')"
      >
        <List aria-hidden="true" />
      </button>
    </icon-tooltip>
    <icon-tooltip :content="t('menu.view.sourceCodeMode')">
      <button
        type="button"
        class="plain-button title-view-button"
        :class="{ active: sourceCode }"
        :aria-label="t('menu.view.sourceCodeMode')"
        :aria-pressed="sourceCode"
        :disabled="sourceDisabled"
        @click.stop="toggleSourceCode"
      >
        <EditPen aria-hidden="true" />
      </button>
    </icon-tooltip>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { EditPen, FolderOpened, List, Star, StarFilled } from '@element-plus/icons-vue'
import { useLayoutStore } from '@/store/layout'
import { usePreferencesStore } from '@/store/preferences'
import { useEditorStore } from '@/store/editor'
import IconTooltip from '@/components/iconTooltip/index.vue'

const { t } = useI18n()
const layoutStore = useLayoutStore()
const preferencesStore = usePreferencesStore()
const editorStore = useEditorStore()
const { showSideBar, rightColumn, showToc } = storeToRefs(layoutStore)
const { sourceCode } = storeToRefs(preferencesStore)
const { currentFile } = storeToRefs(editorStore)

const filesActive = computed(() => showSideBar.value && rightColumn.value === 'files')
const favoritesActive = computed(() => showSideBar.value && rightColumn.value === 'favorites')
const sourceDisabled = computed(() =>
  !currentFile.value || !!currentFile.value.readOnly || !!currentFile.value.modeChanging
)

const toggleLayout = (entry: 'showSideBar' | 'showFavorites' | 'showToc'): void => {
  layoutStore.TOGGLE_LAYOUT_ENTRY(entry)
  layoutStore.DISPATCH_LAYOUT_MENU_ITEMS()
}

const toggleSourceCode = (): void => {
  if (sourceDisabled.value) return
  preferencesStore.TOGGLE_VIEW_MODE('sourceCode')
  preferencesStore.DISPATCH_EDITOR_VIEW_STATE({ sourceCode: preferencesStore.sourceCode })
}
</script>

<style scoped>
.title-view-controls {
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  gap: 2px;
  height: 100%;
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
