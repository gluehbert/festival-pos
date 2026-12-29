import { test, expect } from '@playwright/test'

// The tenants page stays closed to a tenant's own admin: only accounts in
// PLATFORM_ADMIN_IDS (unset in the test app) may manage tenants.
test.describe('@smoke Platform page', () => {
  test('a tenant admin sees no tenants', async ({ page }) => {
    await page.goto('/staff/login')
    await page.getByLabel(/username/i).fill('admin')
    await page.getByRole('textbox', { name: /pin or password/i }).fill('admin123')
    await page.getByRole('button', { name: /sign in/i }).click()
    await expect(page).toHaveURL(/\/admin\/events/)
    await page.goto('/admin/platform')
    await expect(page.locator('[data-test="platform-forbidden"]')).toBeVisible()
    await expect(page.getByRole('button', { name: /create tenant/i })).toHaveCount(0)
  })
})
