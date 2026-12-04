import { test, expect, type Page } from './fixtures'

const MAIN = '.el-main'
const TOC_LINK = '.article-toc-link'

async function openSeedArticle(page: Page) {
  await page.goto('/articles/3')
  await expect(page.locator('.markdown-body')).toBeVisible()
}

const scrollTop = (page: Page) =>
  page.locator(MAIN).evaluate((el) => el.scrollTop)

test('桌面端目录只收 h2/h3，点击滚动并高亮，回到顶部可用', async ({ page }) => {
  await openSeedArticle(page)

  const toc = page.locator('.article-toc')
  await expect(toc).toBeVisible()

  // 种子文章三：3 个 h2 + 2 个 h3
  await expect(toc.locator(TOC_LINK)).toHaveCount(5)
  await expect(toc.locator('[data-level="2"]')).toHaveCount(3)
  await expect(toc.locator('[data-level="3"]')).toHaveCount(2)
  await expect(toc.locator(TOC_LINK).first()).toHaveText('种子标题')

  // 点中间一个 h3（不是最后一个，避免“滚到底”规则兜底）：
  // 点击后它应当立刻成为当前项，而不是仍高亮上一条
  const middle = toc.locator(TOC_LINK).nth(2)
  await middle.click()
  await expect(middle).toHaveClass(/is-active/)

  // 点击最后一个章节：目录项高亮，滚动容器向下移动
  const last = toc.locator(TOC_LINK).last()
  await last.click()
  await expect(last).toHaveClass(/is-active/)
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(300)

  // 回到顶部按钮出现，点击后回到 0
  const backTop = page.locator('.back-to-top')
  await expect(backTop).toBeVisible()
  await backTop.click()
  await expect.poll(() => scrollTop(page)).toBe(0)
  await expect(backTop).toBeHidden()
})

test('标题少于 2 个时不出目录，也没有目录按钮', async ({ page }) => {
  // 窄屏下更容易暴露“只有悬浮按钮、没有侧栏”的分支
  await page.setViewportSize({ width: 1100, height: 800 })
  await page.goto('/articles/1')
  await expect(page.locator('.markdown-body')).toBeVisible()

  await expect(page.locator('.article-toc')).toHaveCount(0)
  await expect(page.locator('.toc-trigger')).toHaveCount(0)
})

test('窄屏用抽屉目录，点击条目后关闭并滚动', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 })
  await openSeedArticle(page)

  // 窄屏不渲染侧栏，只留悬浮按钮
  await expect(page.locator('.article-toc')).toHaveCount(0)
  await page.locator('.toc-trigger').click()

  const drawer = page.locator('.el-drawer')
  await expect(drawer).toBeVisible()
  await expect(drawer.getByText('目录', { exact: true })).toBeVisible()
  await expect(drawer.locator(TOC_LINK)).toHaveCount(5)

  await drawer.locator(TOC_LINK).last().click()
  await expect(drawer).toBeHidden()
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(0)
})
