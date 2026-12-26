// SPDX-License-Identifier: Apache-2.0

import { expect, test } from '@playwright/test'

// The server of these tests has no setting: no imprint, no privacy policy, no source link and no
// email address. Their links are gone, and the rest of the page stays.
for (const code of ['en-US', 'de-DE']) {
  const german = code === 'de-DE'
  const titles = german
    ? { imprint: 'Impressum', privacy: 'Datenschutzerklärung' }
    : { imprint: 'Imprint', privacy: 'Privacy policy' }
  const missing = german
    ? 'Der Betreiber dieser Installation hat keine Angaben hinterlegt.'
    : 'The operator of this installation has not entered any details.'

  for (const [path, title] of Object.entries(titles)) {
    test(`${code}: ${path} shows only the title and the missing details notice`, async ({ page }) => {
      const response = await page.goto(`/${code}/${path}`)
      expect(await response!.text()).not.toContain('__ss_')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
      await expect(page.getByRole('main')).toHaveText(title + missing)
      await expect(page.getByRole('contentinfo').getByRole('link')).toHaveCount(0)
    })
  }

  test(`${code}: leaves out the links of the settings that are empty`, async ({ page }) => {
    await page.goto(`/${code}`)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    // GitHub, LinkedIn and the employer stay.
    await expect(page.locator('#contact').getByRole('link')).toHaveCount(3)
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0)
    const footer = page.getByRole('contentinfo')
    await expect(footer.getByRole('link')).toHaveCount(0)
    await expect(footer.getByRole('navigation')).toHaveCount(0)
    await expect(footer.getByText(`© ${new Date().getFullYear()} Simon Ostendorf`)).toBeVisible()
  })
}

test('the page holds no placeholder of the build', async ({ page }) => {
  const response = await page.goto('/en-US/')
  expect(await response!.text()).not.toContain('__ss_')
})
