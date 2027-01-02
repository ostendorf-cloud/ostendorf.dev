// SPDX-License-Identifier: Apache-2.0

import { expect, test } from '@playwright/test'
import projects from '../data/cv/projects.en.json' with { type: 'json' }

// The site of these tests lives below a path, and its API has a host of its own.
test('asks the API on its own host, without /api, and shows the answer', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/v1/')) asked.push(request.url())
  })
  await page.route('https://api.example.com/v1/**', (route) => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': new URL(page.url()).origin },
    json: { ...projects, items: projects.items.slice(0, 1) },
  }))
  await page.goto('/site/en-US/projects')
  await expect(page.locator('[data-project]')).toHaveCount(1)
  expect(asked).toContain('https://api.example.com/v1/projects?lang=en')
  expect(asked.filter((url) => !url.startsWith('https://api.example.com/v1/'))).toEqual([])
})

for (const code of ['en-US', 'de-DE']) {
  test(`${code}: the privacy page names no mailbox at Microsoft when the setting is empty`, async ({ page }) => {
    const response = await page.goto(`/site/${code}/privacy`)
    expect(await response!.text()).not.toContain('Microsoft 365')
    await page.waitForFunction(() => '__vue_app__' in (document.querySelector('#__nuxt') ?? {}))
    await expect(page.locator('#contact-by-email')).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText('Microsoft')
  })
}
