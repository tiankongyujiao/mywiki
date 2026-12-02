import { expect, type Page } from '@playwright/test'

// 种子数据里的固定账号，见 backend/sql/seed.sql
export const TEST_USER = 'e2e_test'
export const TEST_PASSWORD = 'Test123456'

export async function loginViaUI(page: Page) {
  await page.goto('/login')
  await page.getByPlaceholder('请输入用户名').fill(TEST_USER)
  await page.getByPlaceholder('请输入密码').fill(TEST_PASSWORD)
  await page.getByRole('button', { name: '登录' }).click()
  await expect(page).toHaveURL(/\/articles$/)
}

// Markdown 编辑器（CodeMirror）不是原生 textarea，不能用 fill；点击编辑区后逐字插入
export async function fillMarkdown(page: Page, md: string) {
  const input = page.locator('.article-editor .cm-content')
  await input.click()
  await page.keyboard.insertText(md)
}
