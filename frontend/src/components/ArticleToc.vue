<script setup lang="ts">
import type { TocItem } from '@/utils/toc'

defineProps<{
  items: TocItem[]
  activeIndex: number
  // 抽屉有自己的标题栏，传入 false 避免出现两个“目录”
  showTitle?: boolean
}>()

const emit = defineEmits<{
  select: [index: number]
}>()
</script>

<template>
  <nav class="article-toc" aria-label="文章目录">
    <div v-if="showTitle !== false" class="article-toc-title">目录</div>
    <div class="article-toc-list">
      <button
        v-for="(item, index) in items"
        :key="`${index}-${item.text}`"
        type="button"
        class="article-toc-link"
        :class="{
          'is-active': index === activeIndex,
          'is-sub': item.level === 3,
        }"
        :data-level="item.level"
        @click="emit('select', index)"
      >
        {{ item.text }}
      </button>
    </div>
  </nav>
</template>

<style scoped>
.article-toc {
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 40px);
  padding: 12px;
  background: #fff;
  border: 1px solid #e4e7ed;
  border-radius: 4px;
}

.article-toc-title {
  flex: none;
  padding: 4px 8px 10px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.article-toc-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

.article-toc-link {
  padding: 6px 8px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #606266;
  font-size: 13px;
  line-height: 1.4;
  text-align: left;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* h3 相对 h2 缩进一级 */
.article-toc-link.is-sub {
  padding-left: 24px;
  font-size: 12px;
  color: #909399;
}

.article-toc-link:hover {
  background: #f5f7fa;
}

.article-toc-link.is-active {
  color: #409eff;
  background: #ecf5ff;
  font-weight: 600;
}
</style>
