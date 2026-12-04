<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Document, Top } from '@element-plus/icons-vue'
import { articleApi, type Article, type Comment } from '../../api'
import { useAuthStore } from '@/stores/auth'
import MarkdownViewer from '../../components/MarkdownViewer.vue'
import ArticleToc from '../../components/ArticleToc.vue'
import type { TocItem } from '../../utils/toc'

const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()
const loading = ref(false)
const article = ref<Article>()

// 目录与阅读辅助：目录数据来自渲染后的正文 DOM，而不是再解析一遍 Markdown
const bodyRef = ref<HTMLElement | null>(null)
const mainEl = ref<HTMLElement | null>(null)
const tocItems = ref<TocItem[]>([])
const activeIndex = ref(-1)
const drawerVisible = ref(false)
const backTopVisible = ref(false)
const isNarrow = ref(false)

const tocVisible = computed(() => tocItems.value.length >= 2)
const sidebarVisible = computed(() => tocVisible.value && !isNarrow.value)
const triggerVisible = computed(() => tocVisible.value && isNarrow.value)

// 高亮判定线与点击落点分开：点击落点略高于判定线，
// 避免 subpixel 布局让目标标题停在 20.1px 这种“差一点点”的位置。
const ACTIVE_OFFSET = 20
const CLICK_OFFSET = 12

let mediaQuery: MediaQueryList | null = null
let scrollFrame = 0

const syncNarrow = (event: MediaQueryListEvent | MediaQueryList) => {
  isNarrow.value = event.matches
}


// 评论
const comments = ref<Comment[]>([])
const commentPage = ref(1)
const commentTotal = ref(0)
const commentContent = ref('')
const submitting = ref(false)
const COMMENT_SIZE = 10

const fetchComments = async (page = 1) => {
  commentPage.value = page
  const data = await articleApi.listComments(route.params.id as string, {
    page,
    size: COMMENT_SIZE,
  })
  comments.value = data.records
  commentTotal.value = Number(data.total) || 0
}

const submitComment = async () => {
  if (!commentContent.value.trim()) {
    ElMessage.warning('评论内容不能为空')
    return
  }
  submitting.value = true
  try {
    await articleApi.createComment(route.params.id as string, {
      content: commentContent.value,
    })
    ElMessage.success('评论成功')
    commentContent.value = ''
    await fetchComments(1)
  } finally {
    submitting.value = false
  }
}

const goLogin = () => {
  router.push({
    path: '/login',
    query: { redirect: `/articles/${route.params.id}` },
  })
}

// 是否有权限删除该评论：评论作者或文章作者
const canDeleteComment = (comment: Comment): boolean => {
  if (!authStore.isLogin || !authStore.user) return false
  const uid = String(authStore.user.id)
  return String(comment.userId) === uid || String(article.value?.userId) === uid
}

const handleDeleteComment = async (comment: Comment) => {
  await ElMessageBox.confirm(`确定删除该评论吗？`, '提示', {
    type: 'warning',
  })
  // 无权限时后端返回 403，request 拦截器会统一提示
  await articleApi.deleteComment(route.params.id as string, comment.id)
  ElMessage.success('删除成功')
  await fetchComments()
}

const backToList = () => router.push('/articles')

const goEdit = () => router.push(`/articles/${article.value?.id}/edit`)

const handleDelete = async () => {
  if (!article.value) return
  await ElMessageBox.confirm(`确定删除文章「${article.value.title}」吗？`, '提示', {
    type: 'warning',
  })
  // 无权限时后端返回 403，request 拦截器会统一提示
  await articleApi.remove(article.value.id)
  ElMessage.success('删除成功')
  router.push('/articles')
}

const fetchDetail = async () => {
  loading.value = true
  try {
    article.value = await articleApi.getById(route.params.id as string)
  } finally {
    loading.value = false
  }
}

const formatTime = (t: unknown): string => {
  if (!t) return '-'
  if (Array.isArray(t)) {
    const [y, mo, d, h = 0, mi = 0, s = 0] = t as number[]
    const dt = new Date(y, (mo ?? 1) - 1, d, h, mi, s)
    return Number.isNaN(dt.getTime()) ? String(t) : dt.toLocaleString('zh-CN')
  }
  const dt = new Date(t as string)
  return Number.isNaN(dt.getTime()) ? String(t) : dt.toLocaleString('zh-CN')
}

// 从渲染后的正文 DOM 收集 h2/h3。MdCatalog 只能限制“最大层级”，
// 做不到只收 h2–h3，所以目录列表自己维护。
const collectToc = () => {
  const container = bodyRef.value
  if (!container) {
    tocItems.value = []
    activeIndex.value = -1
    return
  }
  tocItems.value = Array.from(container.querySelectorAll<HTMLElement>('h2, h3'))
    .map((element) => ({
      text: (element.textContent ?? '').trim(),
      level: Number(element.tagName.slice(1)) as 2 | 3,
      element,
    }))
    .filter((item) => item.text.length > 0)
  updateActive()
}

// 高亮规则：在 el-main 顶部偏移 20px 处，高亮最后一个越过的标题；
// 还没到第一个标题时不高亮任何项。
const updateActive = () => {
  const main = mainEl.value
  if (!main || tocItems.value.length === 0) {
    activeIndex.value = -1
    return
  }
  // 已经滚到底：最后标题可能永远到不了顶部阈值，直接高亮最后一条
  if (main.scrollTop + main.clientHeight >= main.scrollHeight - 2) {
    activeIndex.value = tocItems.value.length - 1
    return
  }
  const threshold = main.getBoundingClientRect().top + ACTIVE_OFFSET
  let current = -1
  tocItems.value.forEach((item, index) => {
    if (item.element.getBoundingClientRect().top <= threshold) current = index
  })
  activeIndex.value = current
}

const handleScroll = () => {
  // 滚动事件频率高，用 rAF 合并到每帧最多算一次
  if (scrollFrame) return
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0
    const main = mainEl.value
    if (!main) return
    backTopVisible.value = main.scrollTop > 300
    updateActive()
  })
}

const scrollToItem = (index: number) => {
  const main = mainEl.value
  const item = tocItems.value[index]
  if (!main || !item) return
  const offset = item.element.getBoundingClientRect().top - main.getBoundingClientRect().top
  main.scrollTo({
    top: Math.max(main.scrollTop + offset - CLICK_OFFSET, 0),
    behavior: 'smooth',
  })
}

const onDrawerSelect = (index: number) => {
  // 先关抽屉再滚动；抽屉是覆盖层，不阻塞 el-main 滚动
  drawerVisible.value = false
  scrollToItem(index)
}

const scrollToTop = () => {
  mainEl.value?.scrollTo({ top: 0, behavior: 'smooth' })
}

// 正文渲染完成（MdPreview 有防抖）后再收集标题。
// onHtmlChanged 在 HTML 字符串算好时就触发，DOM patch 要等下一个 flush。
const onRendered = async () => {
  await nextTick()
  collectToc()
}

onMounted(() => {
  mainEl.value = document.querySelector<HTMLElement>('.el-main')
  mainEl.value?.addEventListener('scroll', handleScroll, { passive: true })

  mediaQuery = window.matchMedia('(max-width: 1279px)')
  syncNarrow(mediaQuery)
  mediaQuery.addEventListener('change', syncNarrow)
  window.addEventListener('resize', updateActive)

  fetchDetail()
  fetchComments()
})

onBeforeUnmount(() => {
  mainEl.value?.removeEventListener('scroll', handleScroll)
  mediaQuery?.removeEventListener('change', syncNarrow)
  window.removeEventListener('resize', updateActive)
  if (scrollFrame) cancelAnimationFrame(scrollFrame)
})
</script>

<template>
  <div class="detail-layout">
    <div class="detail-main">
      <el-card v-loading="loading" shadow="never">
        <template #header>
          <div class="header">
            <span class="title">{{ article?.title }}</span>
            <div>
              <el-button v-if="article?.canEdit" type="primary" @click="goEdit">编辑</el-button>
              <el-button v-if="article?.canDelete" type="danger" @click="handleDelete">删除</el-button>
              <el-button @click="backToList">返回列表</el-button>
            </div>
          </div>
        </template>

        <div class="reading-column">
          <!-- 轻量信息行：替代原先带边框的 el-descriptions，和正文一起收在 820px 阅读栏 -->
          <div class="article-meta">
            <span>{{ article?.username || '-' }}</span>
            <span class="meta-divider">·</span>
            <span>创建于 {{ formatTime(article?.createdAt) }}</span>
            <span class="meta-divider">·</span>
            <span>更新于 {{ formatTime(article?.updatedAt) }}</span>
            <template v-if="article?.categoryName">
              <span class="meta-divider">·</span>
              <el-tag size="small" type="info">{{ article.categoryName }}</el-tag>
            </template>
            <template v-if="article?.tags?.length">
              <span class="meta-divider">·</span>
              <el-tag v-for="t in article.tags" :key="t" size="small">{{ t }}</el-tag>
            </template>
          </div>

          <!-- bodyRef 供目录收集渲染后的 h2/h3 -->
          <div ref="bodyRef" class="article-body">
            <MarkdownViewer :content="article?.content" @rendered="onRendered" />
          </div>
        </div>
      </el-card>

      <el-card shadow="never" class="comment-card">
        <template #header>评论</template>

        <div class="reading-column">
          <!-- 未登录：引导登录后发表评论 -->
          <div v-if="!authStore.isLogin" class="comment-login">
            <el-button type="primary" plain @click="goLogin">登录后发表评论</el-button>
          </div>

          <!-- 已登录：发表评论 -->
          <div v-else class="comment-form">
            <el-input
              v-model="commentContent"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              placeholder="写下你的评论..."
            />
            <div class="comment-submit">
              <el-button type="primary" :loading="submitting" @click="submitComment">
                发表评论
              </el-button>
            </div>
          </div>

          <el-empty v-if="!comments.length" description="暂无评论" />
          <div v-else class="comment-list">
            <div v-for="c in comments" :key="c.id" class="comment-item">
              <div class="comment-meta">
                <span class="comment-user">{{ c.username || '匿名' }}</span>
                <span class="comment-time">{{ formatTime(c.createdAt) }}</span>
                <el-button
                  v-if="canDeleteComment(c)"
                  type="danger"
                  link
                  size="small"
                  @click="handleDeleteComment(c)"
                >
                  删除
                </el-button>
              </div>
              <div class="comment-content">{{ c.content }}</div>
            </div>
          </div>
          <el-pagination
            v-if="commentTotal > COMMENT_SIZE"
            v-model:current-page="commentPage"
            :page-size="COMMENT_SIZE"
            :total="commentTotal"
            layout="total, prev, pager, next"
            @current-change="fetchComments"
          />
        </div>
      </el-card>
    </div>

    <!-- 桌面宽度下的粘性目录栏；窄屏不渲染，改用右下角按钮 + 抽屉 -->
    <aside v-if="sidebarVisible" class="article-toc-aside">
      <ArticleToc :items="tocItems" :active-index="activeIndex" @select="scrollToItem" />
    </aside>
  </div>

  <!-- 窄屏：悬浮“目录”按钮，位于回到顶部按钮上方 -->
  <button
    v-if="triggerVisible"
    type="button"
    class="toc-trigger"
    aria-label="打开目录"
    @click="drawerVisible = true"
  >
    <el-icon><Document /></el-icon>
    <span>目录</span>
  </button>

  <!-- 滚动超过约 300px 后出现，与目录是否显示无关 -->
  <button
    v-if="backTopVisible"
    type="button"
    class="back-to-top"
    aria-label="回到顶部"
    @click="scrollToTop"
  >
    <el-icon><Top /></el-icon>
  </button>

  <el-drawer
    v-model="drawerVisible"
    title="目录"
    direction="rtl"
    size="280px"
    append-to-body
  >
    <ArticleToc
      :items="tocItems"
      :active-index="activeIndex"
      :show-title="false"
      @select="onDrawerSelect"
    />
  </el-drawer>
</template>

<style scoped>
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.header .title {
  font-size: 16px;
  font-weight: 600;
}

/* 桌面左右两栏：左栏文章 + 评论，右栏粘性目录 */
.detail-layout {
  display: flex;
  align-items: flex-start;
  gap: 24px;
  max-width: 1200px;
  margin: 0 auto;
}
.detail-main {
  flex: 1;
  min-width: 0;
}
.article-toc-aside {
  position: sticky;
  top: 0;
  flex: 0 0 240px;
  width: 240px;
}

/* 信息区与正文（以及评论内容）统一收在 820px 阅读栏 */
.reading-column {
  width: 100%;
  max-width: 820px;
  margin: 0 auto;
}

.article-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 20px;
  color: #909399;
  font-size: 13px;
}
.meta-divider {
  color: #dcdfe6;
}

.article-body {
  font-size: 16px;
  line-height: 1.8;
}
/* md-editor-v3 的预览样式优先级较高，这里统一覆盖为长文阅读参数 */
.article-body :deep(.md-editor-preview) {
  font-size: 16px;
  line-height: 1.8;
}

.comment-card {
  margin-top: 16px;
}
.comment-login {
  margin-bottom: 12px;
}
.comment-submit {
  margin-top: 8px;
  text-align: right;
}
.comment-list {
  margin-top: 8px;
}
.comment-item {
  padding: 12px 0;
  border-top: 1px solid #f0f0f0;
}
.comment-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}
.comment-user {
  font-weight: 600;
}
.comment-time {
  font-size: 12px;
  color: #999;
}
.comment-content {
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.6;
}

/* 右下角浮动控件：回到顶部在下，目录入口在上 */
.back-to-top,
.toc-trigger {
  position: fixed;
  right: 24px;
  z-index: 1500;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0;
  cursor: pointer;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
}
.back-to-top {
  bottom: 24px;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: #409eff;
  color: #fff;
}
.back-to-top:hover {
  background: #337ecc;
}
.toc-trigger {
  bottom: 80px;
  height: 40px;
  padding: 0 14px;
  gap: 4px;
  border-radius: 20px;
  background: #fff;
  color: #606266;
  font-size: 14px;
}
.toc-trigger:hover {
  color: #409eff;
}
</style>
