import { test, expect, type Browser } from '@playwright/test'
import { collectPayment, finishPayment, joinTable, loginStaff, openEventTab, openLiveEvent, submitCart, tapMenuItem } from './helpers'

// "Wie war's?": with guest ratings on, a guest whose table has paid rates the
// evening and adds a sentence; the admin finds it under Reports.
async function setGuestFeedback(browser: Browser, on: boolean): Promise<void> {
  const page = await (await browser.newContext()).newPage()
  await loginStaff(page, 'admin', 'admin123')
  const id = await openLiveEvent(page)
  const ok = await page.evaluate(async ({ id, on }) => {
    const token = (await (await fetch('/api/csrf-token')).json()).csrfToken
    const res = await fetch(`/api/admin/events/${id}/branding`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'x-csrf-token': token },
      body: JSON.stringify({ guestFeedbackEnabled: on }),
    })
    return res.ok
  }, { id, on })
  expect(ok).toBe(true)
  await page.context().close()
}

test.describe('@smoke Guests rate the evening', () => {
  test.afterEach(async ({ browser }) => {
    await setGuestFeedback(browser, false)
  })

  test('paid table rates, admin reads it in the reports', async ({ browser, page }) => {
    await setGuestFeedback(browser, true)
    const sentence = `Schöner Abend ${Date.now()}`

    const guestPage = await (await browser.newContext()).newPage()
    await joinTable(guestPage, 11)
    await tapMenuItem(guestPage, /^add fries to cart$/i)
    await submitCart(guestPage)
    // Not paid yet: no question.
    await expect(guestPage.locator('[data-test="guest-feedback"]')).toHaveCount(0)

    await loginStaff(page, 'waiter1', '1111')
    await page.locator('[data-test="owner-all"]').click()
    await page.getByRole('link', { name: /table 11\b/i }).click()
    await page.getByRole('button', { name: /cash out/i }).click()
    await page.locator('[data-test="pay-given"]').fill('50')
    await page.locator('[data-test="tip-change"]').click()
    await collectPayment(page)
    await finishPayment(page)

    await guestPage.reload()
    const card = guestPage.locator('[data-test="guest-feedback"]')
    await expect(card).toContainText(/how was it/i)
    await card.locator('[data-rating="3"]').click()
    await expect(card).toContainText(/thank you/i)
    await card.locator('[data-test="guest-feedback-comment"]').fill(sentence)
    await card.getByRole('button', { name: /^send$/i }).click()
    await expect(card.locator('[data-test="guest-feedback-comment-sent"]')).toBeVisible()

    const admin = await (await browser.newContext()).newPage()
    await loginStaff(admin, 'admin', 'admin123')
    await openLiveEvent(admin)
    await openEventTab(admin, 'Reports')
    await expect(admin.locator('[data-test="guest-feedback-comments"]')).toContainText(sentence)

    // Paid is not cooked: leave no open kitchen order behind for the other smokes.
    const kitchen = await (await browser.newContext()).newPage()
    await loginStaff(kitchen, 'kitchen1', '1111')
    const empty = kitchen.getByText('No orders right now.')
    for (let i = 0; i < 30 && !(await empty.isVisible()); i++) {
      const button = kitchen.locator('[data-test="lane-finish"]:enabled, [data-test="lane-queue-card"] button:enabled').first()
      if (await button.count()) await button.click()
      else await kitchen.waitForTimeout(300)
    }
    await expect(empty).toBeVisible()
  })
})
