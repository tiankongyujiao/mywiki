import { test, expect, type Page } from './fixtures'
import { loginViaUI } from './helpers'

// 1x1 PNG：真实图片字节，能被 magic bytes 校验通过，也能被浏览器加载
const PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
)

async function uploadImage(page: Page) {
  const editor = page.locator('.article-editor')
  await expect(editor.locator('.cm-content')).toBeVisible()

  // 打开图片下拉菜单；第一个隐藏 input 就是“上传图片”项（第二个属于裁剪弹窗）
  await editor.locator('button[title="图片"]').click()
  const input = page.locator('input[type="file"]').first()
  await expect(input).toBeAttached()
  await input.setInputFiles({ name: 'pixel.png', mimeType: 'image/png', buffer: PIXEL_PNG })
}

test('编辑器上传图片并在详情页展示', async ({ page }) => {
  await loginViaUI(page)
  await page.goto('/articles/create')
  await page.getByPlaceholder('请输入标题').fill('e2e 图片上传')

  await uploadImage(page)

  // 上传完成后，预览区出现带 /api/uploads/ 的 img
  // 注：CodeMirror 源码视图会把长 URL 显示成 "..."，不能直接断言源码文本
  const editor = page.locator('.article-editor')
  await expect(editor.locator('img[src^="/api/uploads/"]')).toHaveCount(1)

  await page.getByRole('button', { name: '发布' }).click()
  await expect(page).toHaveURL(/\/articles$/)

  const row = page.locator('.el-table__row').filter({ hasText: 'e2e 图片上传' })
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: '查看' }).click()
  await expect(page).toHaveURL(/\/articles\/\d+$/)

  const image = page.locator('.markdown-body img')
  await expect(image).toHaveCount(1)
  await expect(image).toHaveAttribute('src', /^\/api\/uploads\//)

  // 不止 DOM 存在，真实图片也要通过 /api 代理加载成功
  await expect
    .poll(async () => image.evaluate((img) => (img as HTMLImageElement).naturalWidth > 0))
    .toBe(true)
})
