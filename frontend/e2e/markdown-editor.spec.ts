import { test, expect, type Page } from './fixtures'
import { loginViaUI, fillMarkdown } from './helpers'

// 测试用的 Markdown 素材：标题、粗体、行内码、代码块、表格
const MD = [
  '## 测试标题',
  '',
  '正文 **粗体** 和 `行内码`',
  '',
  '```java',
  'System.out.println("hello");',
  '```',
  '',
  '| 列A | 列B |',
  '| --- | --- |',
  '| 1 | 2 |',
].join('\n')

async function createArticle(page: Page, title: string, md: string) {
  await page.goto('/articles/create')
  await page.getByPlaceholder('请输入标题').fill(title)
  await fillMarkdown(page, md)
  await page.getByRole('button', { name: '发布' }).click()
  await expect(page).toHaveURL(/\/articles$/)
}

async function openArticleFromList(page: Page, title: string) {
  const row = page.locator('.el-table__row').filter({ hasText: title })
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: '查看' }).click()
  await expect(page).toHaveURL(/\/articles\/\d+$/)
}

test('编辑页输入 Markdown 后预览实时渲染', async ({ page }) => {
  await loginViaUI(page)
  await page.goto('/articles/create')
  await page.getByPlaceholder('请输入标题').fill('预览测试')
  await fillMarkdown(page, MD)

  const editor = page.locator('.article-editor')
  await expect(editor.getByRole('heading', { name: '测试标题' })).toBeVisible()
  await expect(editor.locator('pre code')).toContainText('System.out.println')
  await expect(editor.locator('table')).toBeVisible()
})

test('发布后详情页渲染 Markdown', async ({ page }) => {
  await loginViaUI(page)
  await createArticle(page, 'e2e markdown 发布', MD)
  await openArticleFromList(page, 'e2e markdown 发布')

  const body = page.locator('.markdown-body')
  await expect(body.getByRole('heading', { name: '测试标题' })).toBeVisible()
  await expect(body.locator('pre code')).toContainText('System.out.println')
  await expect(body.locator('table')).toBeVisible()
})

test('编辑已发布文章时编辑器仍是 Markdown 源码', async ({ page }) => {
  await loginViaUI(page)
  await page.goto('/articles/3/edit')

  const content = page.locator('.article-editor .cm-content')
  await expect(content).toContainText('## 种子标题')
  await expect(content).toContainText('`反引号`')
})

test('旧纯文本文章按文本显示且保留换行', async ({ page }) => {
  await page.goto('/articles/1')

  const body = page.locator('.markdown-body')
  await expect(body).toContainText('种子内容1')
  await expect(body).toContainText('第二行')
  await expect(body.locator('br')).toHaveCount(1)
  await expect(body.getByRole('heading')).toHaveCount(0)
})

test('原始 HTML 被转义且不执行', async ({ page }) => {
  await loginViaUI(page)
  const xss = [
    '<script>window.__xss = 1</script>',
    '',
    '<img src="x" onerror="window.__xss = 1">',
  ].join('\n')
  await createArticle(page, 'e2e xss 测试', xss)
  await openArticleFromList(page, 'e2e xss 测试')

  const body = page.locator('.markdown-body')
  await expect(body.locator('script')).toHaveCount(0)
  await expect(body.locator('img')).toHaveCount(0)
  await expect(body).toContainText('<script>')

  const flag = await page.evaluate(() => (window as { __xss?: number }).__xss)
  expect(flag).toBeUndefined()
})

test('外链新窗口打开，站内链接同窗口', async ({ page }) => {
  await page.goto('/articles/3')

  const external = page.locator('.markdown-body a[href="https://example.com"]')
  await expect(external).toHaveAttribute('target', '_blank')
  await expect(external).toHaveAttribute('rel', /noopener noreferrer/)

  const internal = page.locator('.markdown-body a[href="/articles/1"]')
  await expect(internal).not.toHaveAttribute('target', '_blank')

  // 没带协议的裸域名：补 https:// 并按外链新窗口打开
  const noScheme = page.locator('.markdown-body a[href="https://www.example.com"]')
  await expect(noScheme).toHaveAttribute('target', '_blank')
  await expect(noScheme).toHaveAttribute('rel', /noopener noreferrer/)
})

test('列表内容列显示去掉标记的摘要', async ({ page }) => {
  await page.goto('/articles')

  const row = page.locator('.el-table__row').filter({ hasText: '种子文章三' })
  await expect(row).toBeVisible()
  await expect(row).toContainText('种子标题')
  await expect(row).not.toContainText('##')
  await expect(row).not.toContainText('```')
})
