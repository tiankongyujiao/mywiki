<script setup lang="ts">
import { MdPreview } from 'md-editor-v3'
import 'md-editor-v3/lib/preview.css'

defineProps<{ content?: string | null }>()

// MdPreview 的渲染有防抖，父组件靠这个事件拿到“标题已经进 DOM”的时机
const emit = defineEmits<{ rendered: [] }>()
</script>

<template>
  <!-- 与编辑页共用 main.ts 的全局 Markdown 配置；.markdown-body 是 e2e 的稳定定位点 -->
  <div class="markdown-body">
    <MdPreview
      :model-value="content || ''"
      :on-html-changed="() => emit('rendered')"
    />
  </div>
</template>

<style scoped>
.markdown-body :deep(.md-editor-preview-wrapper) {
  padding: 0;
}
</style>
