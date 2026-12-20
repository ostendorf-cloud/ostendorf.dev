// SPDX-License-Identifier: Apache-2.0

import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const locales = [
  {
    code: 'en-US',
    role: 'DevOps & Cloud Engineer at Stackmeister.',
    intro: 'This is the developer site of Simon Ostendorf. The links below reach me.',
    email: 'Email',
    language: /^Language: English/,
    flagMark: '#3c3b6e',
    imprint: /Imprint/,
    privacy: /Privacy/,
    source: 'Source code',
    otherName: 'Deutsch',
    otherPath: '/de-DE/',
  },
  {
    code: 'de-DE',
    role: 'DevOps & Cloud Engineer bei Stackmeister.',
    intro: 'Dies ist die Entwicklerseite von Simon Ostendorf. Über die Links unten bin ich erreichbar.',
    email: 'E-Mail',
    language: /^Sprache: Deutsch/,
    flagMark: '#dd0000',
    imprint: /Impressum/,
    privacy: /Datenschutz/,
    source: 'Quellcode',
    otherName: 'English',
    otherPath: '/en-US/',
  },
]

const themes = ['light', 'dark'] as const

for (const locale of locales) {
  test.describe(locale.code, () => {
    test('shows the name, the role, the intro and the profile links', async ({ page }) => {
      await page.goto(`/${locale.code}/`)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Simon Ostendorf')
      const main = page.getByRole('main')
      await expect(main.getByText(locale.role)).toBeVisible()
      await expect(main.getByText(locale.intro)).toBeVisible()
      await expect(main.getByRole('link', { name: 'Stackmeister' })).toHaveAttribute(
        'href',
        'https://stackmeister.com',
      )
      await expect(main.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
        'href',
        'https://github.com/simonostendorf',
      )
      await expect(main.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute(
        'href',
        'https://www.linkedin.com/in/simonostendorf',
      )
    })

    test('links the email address of the setting', async ({ page }) => {
      await page.goto(`/${locale.code}/`)
      const link = page.getByRole('main').getByRole('link', { name: locale.email })
      await expect(link).toHaveAttribute('href', 'mailto:me@example.com')
      await expect(page.getByRole('main').getByText('— me@example.com')).toBeVisible()
    })

    test('links the imprint, the privacy policy and the source to the set addresses', async ({ page }) => {
      await page.goto(`/${locale.code}/`)
      const footer = page.getByRole('contentinfo')
      await expect(footer.getByRole('link', { name: locale.imprint })).toHaveAttribute(
        'href',
        'https://legal.example.com/imprint',
      )
      await expect(footer.getByRole('link', { name: locale.privacy })).toHaveAttribute(
        'href',
        'https://legal.example.com/privacy',
      )
      await expect(footer.getByRole('link', { name: locale.source })).toHaveAttribute(
        'href',
        'https://github.com/example/site',
      )
      await expect(footer.getByText(`© ${new Date().getFullYear()} Simon Ostendorf`)).toBeVisible()
    })

    test('has the header in the order of the skill, with the flag of the language', async ({ page }) => {
      await page.goto(`/${locale.code}/`)
      const header = page.getByRole('banner')
      await expect(header.getByRole('link', { name: /Simon Ostendorf/ })).toBeVisible()
      const language = header.getByRole('button', { name: locale.language })
      await expect(language.locator('svg[aria-hidden="true"]')).toHaveCount(1)
      await expect(language.locator(`svg rect[fill="${locale.flagMark}"]`)).toHaveCount(1)
    })

    for (const theme of themes) {
      test(`has no accessibility finding in the ${theme} theme`, async ({ page }) => {
        await page.addInitScript((value) => window.localStorage.setItem('ui-color-mode', value), theme)
        await page.goto(`/${locale.code}/`)
        await expect(page.locator(theme === 'dark' ? 'html.dark' : 'html:not(.dark)')).toHaveCount(1)
        const result = await new AxeBuilder({ page }).analyze()
        expect(result.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([])
      })
    }

    test('does not scroll sideways at the width of a phone', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 })
      await page.goto(`/${locale.code}/`)
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
    })

    test('keeps the page when the language is switched, and the flag after a reload', async ({ page }) => {
      await page.goto(`/${locale.code}/`)
      // The page is prerendered, so a click before the page has loaded opens nothing: try again until it does.
      await expect(async () => {
        await page.getByRole('button', { name: locale.language }).click()
        await expect(page.getByRole('menuitemradio', { name: locale.otherName })).toBeVisible({ timeout: 1000 })
      }).toPass({ timeout: 15_000 })
      await page.getByRole('menuitemradio', { name: locale.otherName }).click()
      await expect(page).toHaveURL(new RegExp(`${locale.otherPath.replace(/\/$/, '')}/?$`))
      await page.reload()
      const other = locales.find((item) => item.code !== locale.code)!
      await expect(page.getByRole('banner').getByRole('button', { name: other.language })).toBeVisible()
      await expect(
        page.getByRole('banner').locator(`svg rect[fill="${other.flagMark}"]`),
      ).toHaveCount(1)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Simon Ostendorf')
    })
  })
}

test('the root leads to a language page', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/en-US$/)
})

test('the theme control switches to dark and keeps the choice after a reload', async ({ page }) => {
  await page.goto('/en-US/')
  const group = page.getByRole('group', { name: 'Theme' })
  // The control is drawn in the browser: wait until it is there.
  await expect(group).toBeVisible()
  await expect(group.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true')
  await group.getByRole('button', { name: 'Dark' }).click()
  await expect(page.locator('html.dark')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('html.dark')).toHaveCount(1)
  await expect(
    page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Dark' }),
  ).toHaveAttribute('aria-pressed', 'true')
})

test('no request leaves to another origin on load', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin
  const foreign: string[] = []
  page.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith('data:') && !url.startsWith('blob:') && new URL(url).origin !== origin) {
      foreign.push(url)
    }
  })
  for (const code of ['en-US', 'de-DE']) {
    await page.goto(`/${code}/`, { waitUntil: 'networkidle' })
  }
  expect(foreign).toEqual([])
})

// privacy.yaml lists what the site stores: the choice of the theme and the choice of the language.
test('the site stores only the choice of the theme and of the language', async ({ page, context }) => {
  await page.goto('/en-US/')
  const group = page.getByRole('group', { name: 'Theme' })
  await expect(group).toBeVisible()
  await group.getByRole('button', { name: 'Dark' }).click()
  await expect(async () => {
    await page.getByRole('button', { name: /^Language/ }).click()
    await expect(page.getByRole('menuitemradio', { name: 'Deutsch' })).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 15_000 })
  await page.getByRole('menuitemradio', { name: 'Deutsch' }).click()
  await expect(page).toHaveURL(/\/de-DE\/?$/)
  const keys = await page.evaluate(() => Object.keys(window.localStorage).sort())
  expect(keys).toEqual(['ui-color-mode'])
  const cookies = (await context.cookies()).map((cookie) => cookie.name)
  expect(cookies).toEqual(['ostendorf_dev_locale'])
})

test('an unknown address answers 404 with the page of the site', async ({ page }) => {
  const response = await page.goto('/no-such-page')
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found')
})
