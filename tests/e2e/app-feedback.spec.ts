import { test, expect } from '@playwright/test'
import { loginStaff } from './helpers'

// A kitchen helper reports a problem from the header menu; the admin finds it
// in the feedback list with page and role, and ticks it off.
test.describe('@smoke Feedback on the app', () => {
  test('helper sends, admin reads and ticks off', async ({ browser, page }) => {
    const message = `Bon-Liste springt ${Date.now()}`

    await loginStaff(page, 'kitchen1', '1111')
    await page.locator('[data-test="header-menu"]').click()
    await page.locator('[data-test="menu-feedback"]').click()
    const dialog = page.getByRole('dialog', { name: /feedback on the app/i })
    await expect(dialog.getByRole('button', { name: /^send$/i })).toBeDisabled()
    await dialog.getByRole('radio', { name: /problem/i }).click()
    await dialog.getByLabel(/what happened/i).fill(message)
    await dialog.getByRole('button', { name: /^send$/i }).click()
    await expect(page.locator('[data-test="feedback-thanks"]')).toBeVisible()
    await expect(dialog).toHaveCount(0)

    const admin = await (await browser.newContext()).newPage()
    await loginStaff(admin, 'admin', 'admin123')
    await admin.goto('/admin/feedback')
    const item = admin.locator('[data-test="feedback-item"]').filter({ hasText: message })
    await expect(item).toContainText(/kitchen/i)
    await expect(item).toContainText('/production')
    await item.getByRole('button', { name: /^done$/i }).click()
    await expect(item).toHaveCount(0)
    await admin.locator('[data-filter="done"]').click()
    await expect(admin.locator('[data-test="feedback-item"]').filter({ hasText: message })).toBeVisible()
  })
})

// A screen that cannot load because the server fails offers "Report problem";
// the message reaches the admin with the error code.
test.describe('@smoke Report a problem from an error', () => {
  test('kitchen screen fails, helper reports it', async ({ browser, page }) => {
    const message = `Küche lädt nicht ${Date.now()}`
    await page.route('**/api/production/queue**', (route) => route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ error: true, statusCode: 500, statusMessage: 'Boom', message: 'Boom', data: { code: 'E2E_BOOM', message: 'Boom' } }),
    }))
    await loginStaff(page, 'kitchen1', '1111')
    await page.goto('/production')
    await page.locator('[data-test="stale-report"]').click()
    const dialog = page.getByRole('dialog', { name: /feedback on the app/i })
    await expect(dialog.locator('[data-test="feedback-error-code"]')).toContainText('E2E_BOOM')
    await dialog.getByLabel(/what happened/i).fill(message)
    await dialog.getByRole('button', { name: /^send$/i }).click()
    await expect(page.locator('[data-test="feedback-thanks"]')).toBeVisible()

    const admin = await (await browser.newContext()).newPage()
    await loginStaff(admin, 'admin', 'admin123')
    await admin.goto('/admin/feedback')
    await expect(admin.locator('[data-test="feedback-item"]').filter({ hasText: message })).toContainText('E2E_BOOM')
  })
})
