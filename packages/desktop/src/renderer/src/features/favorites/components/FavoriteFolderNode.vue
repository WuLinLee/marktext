<template>
  <div
    class="favorite-folder-node"
    :class="{ 'contents-only': contentsOnly }"
  >
    <div
      v-if="!contentsOnly"
      class="favorite-tree-row folder"
      :style="{ paddingLeft: `${depth * 14 + 18}px` }"
      role="button"
      tabindex="0"
      :aria-expanded="expanded"
      :title="folder.pathname"
      @click="toggle"
      @keydown.enter.self="toggle"
      @keydown.space.self.prevent="toggle"
    >
      <el-icon
        class="folder-arrow"
        :class="{ expanded }"
        :size="12"
        aria-hidden="true"
      >
        <ArrowRight />
      </el-icon>
      <el-icon
        class="folder-kind-icon"
        aria-hidden="true"
      >
        <Folder />
      </el-icon>
      <span class="favorite-tree-name">{{ folder.name }}</span>
    </div>

    <div
      v-if="contentsOnly || expanded"
      ref="childrenContainer"
      class="favorite-folder-children"
    >
      <div
        v-if="loading"
        class="favorite-tree-status"
        :style="{ paddingLeft: `${depth * 14 + 18}px` }"
      >
        {{ t('sideBar.tree.loadingFolder') }}
      </div>
      <div
        v-else-if="loadError"
        class="favorite-tree-status"
        :style="{ paddingLeft: `${depth * 14 + 18}px` }"
      >
        {{ t('sideBar.tree.unavailableFolder') }}
      </div>
      <template v-else>
        <template
          v-for="child in orderedChildren"
          :key="child.pathname"
        >
          <favorite-folder-node
            v-if="child.isDirectory"
            :folder="child"
            :depth="depth + 1"
            :scroll-container="scrollContainer ?? null"
            :data-favorite-order-id="child.pathname"
            @open-file="emit('open-file', $event)"
          />
          <div
            v-else
            class="favorite-tree-row file"
            :style="{ paddingLeft: `${depth * 14 + 36}px` }"
            role="button"
            tabindex="0"
            :title="child.pathname"
            :data-favorite-order-id="child.pathname"
            @click="emit('open-file', child.pathname)"
            @keydown.enter.self="emit('open-file', child.pathname)"
            @keydown.space.self.prevent="emit('open-file', child.pathname)"
          >
            <el-icon
              class="folder-kind-icon"
              aria-hidden="true"
            >
              <Document />
            </el-icon>
            <span class="favorite-tree-name">{{ child.name }}</span>
          </div>
        </template>
        <div
          v-if="!orderedChildren.length"
          class="favorite-tree-status"
          :style="{ paddingLeft: `${depth * 14 + 18}px` }"
        >
          {{ t('sideBar.tree.emptyProject') }}
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowRight, Document, Folder } from '@element-plus/icons-vue'
import { useProjectStore } from '@/store/project'
import type { TreeFolderNode } from '@/components/sideBar/types'
import { loadFavoriteFolder } from '../fsTree'
import { favoriteKey, useFavoritesStore } from '../store'
import { orderFavoriteChildren } from '../model'
import { useDragReorder } from '@/components/useTabReorder'

const props = defineProps<{
  folder: TreeFolderNode
  depth: number
  contentsOnly?: boolean
  scrollContainer?: HTMLElement | null
}>()

const emit = defineEmits<{
  'open-file': [pathname: string]
}>()

const { t } = useI18n()
const projectStore = useProjectStore()
const favoritesStore = useFavoritesStore()
const expanded = ref(false)
const loading = ref(false)
const loadError = ref(false)
const externalFolder = ref<TreeFolderNode | null>(null)
const childrenContainer = ref<HTMLElement | null>(null)

const projectFolder = computed<TreeFolderNode | undefined>(() => {
  // Reading treeVersion keeps this binding live when the project watcher updates children.
  void projectStore.treeVersion
  const node = projectStore.FIND_TREE_NODE(props.folder.pathname)
  return node?.isDirectory ? node : undefined
})

const resolved = computed<TreeFolderNode>(() =>
  projectFolder.value ?? externalFolder.value ?? props.folder
)
const orderedChildren = computed(() => {
  const folder = resolved.value
  return orderFavoriteChildren(
    folder.folders,
    folder.files,
    favoritesStore.folderOrders[favoriteKey(folder.pathname)],
    favoriteKey
  )
})

useDragReorder(childrenContainer, toRef(props, 'scrollContainer'), {
  direction: 'vertical',
  itemAttribute: 'data-favorite-order-id',
  canMove: (element, handle) => {
    const row = handle?.closest('.favorite-tree-row')
    return !!row && (row === element || row.parentElement === element)
  },
  onDrop: (fromId, toId) => {
    favoritesStore.reorderFavoriteFolderChildren(
      resolved.value.pathname,
      orderedChildren.value.map((child) => child.pathname),
      fromId,
      toId
    )
  }
})

const loadExternal = async(): Promise<void> => {
  loading.value = true
  loadError.value = false
  try {
    externalFolder.value = await loadFavoriteFolder(props.folder.pathname)
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
}

const toggle = (): void => {
  if (expanded.value) {
    expanded.value = false
    return
  }
  expanded.value = true
  if (!projectFolder.value && !externalFolder.value) void loadExternal()
}

watch(() => props.folder.pathname, () => {
  expanded.value = false
  loadError.value = false
  externalFolder.value = null
})
</script>

<style scoped>
.favorite-folder-node {
  min-width: 0;
}

.favorite-tree-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-height: 28px;
  padding-right: 8px;
  box-sizing: border-box;
  color: var(--sideBarColor);
  font-size: 12.5px;
  cursor: default;
  user-select: none;
  outline: none;

  &:hover {
    background: var(--sideBarItemHoverBgColor);
  }

  &:focus-visible {
    box-shadow: inset 0 0 0 1px var(--themeColor);
  }
}

.folder-arrow {
  flex: 0 0 auto;
  color: var(--sideBarIconColor);
  transition: transform 0.16s ease;

  &.expanded {
    transform: rotate(90deg);
  }
}

.folder-kind-icon {
  flex: 0 0 auto;
  width: 14px;
  height: 14px;
  color: var(--sideBarIconColor);
}

.favorite-tree-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.favorite-tree-status {
  padding-top: 4px;
  padding-bottom: 4px;
  padding-right: 8px;
  font-size: 12px;
  color: var(--sideBarTextColor);
  opacity: 0.74;
}
</style>
