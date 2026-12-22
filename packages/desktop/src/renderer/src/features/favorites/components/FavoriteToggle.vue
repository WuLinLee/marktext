<template>
  <button
    type="button"
    class="favorite-toggle"
    :class="{ active: starred }"
    :aria-label="label"
    :aria-pressed="starred"
    :title="label"
    data-testid="favorite-toggle"
    @click.stop.prevent="toggle"
    @dblclick.stop
    @mousedown.stop
  >
    <StarFilled v-if="starred" />
    <Star v-else />
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Star, StarFilled } from '@element-plus/icons-vue'
import type { FavoriteKind } from '../model'
import { useFavoritesStore } from '../store'

const props = defineProps<{
  pathname: string
  name: string
  kind: FavoriteKind
}>()

const { t } = useI18n()
const favoritesStore = useFavoritesStore()
const starred = computed(() => favoritesStore.isFavorite(props.pathname))
const label = computed(() =>
  t(starred.value ? 'sideBar.favorites.remove' : 'sideBar.favorites.add')
)

const toggle = (): void => {
  favoritesStore.toggleFavorite(props.pathname, props.kind, props.name)
}
</script>

<style scoped>
.favorite-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 22px;
  height: 22px;
  margin: 0 0 0 auto;
  padding: 0;
  border: 0;
  border-radius: 4px;
  color: var(--sideBarIconColor);
  background: transparent;
  opacity: 0.62;
  cursor: pointer;
  transition:
    opacity 0.12s ease,
    background-color 0.12s ease,
    color 0.12s ease;

  &:hover,
  &:focus-visible {
    opacity: 1;
    background: var(--sideBarItemHoverBgColor);
  }

  &:focus-visible {
    outline: 1px solid var(--themeColor);
    outline-offset: -1px;
  }

  &.active {
    color: var(--themeColor);
    opacity: 1;
  }

  svg {
    width: 14px;
    height: 14px;
    fill: currentColor;
  }
}
</style>
