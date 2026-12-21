import { test, expect } from '@playwright/test'

// Phones only offer "Install app" when the page links a manifest whose icons
// they can use: Chrome on Android needs PNG icons at 192 and 512 px.
test.describe('@smoke PWA install', () => {
  test('links a manifest that Chromium accepts for installing', async ({ page }) => {
    await page.goto('/staff/login')
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })

    const cdp = await page.context().newCDPSession(page)
    const { url, errors } = await cdp.send('Page.getAppManifest')
    expect(url).toMatch(/\/manifest\.webmanifest$/)
    expect(errors).toEqual([])
    // Playwright contexts count as incognito, where Chromium never installs.
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
    expect(installabilityErrors.filter(e => e.errorId !== 'in-incognito')).toEqual([])

    const manifest = await (await page.request.get(url)).json() as { icons: { src: string, sizes: string, type: string }[] }
    for (const size of ['192x192', '512x512']) {
      const icon = manifest.icons.find(i => i.sizes === size && i.type === 'image/png')
      expect(icon, `PNG icon ${size}`).toBeDefined()
      const res = await page.request.get(icon!.src)
      expect(res.headers()['content-type']).toBe('image/png')
    }
  })
})
