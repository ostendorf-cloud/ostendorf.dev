// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { hiddenExperience } from '../shared/layers'
import type { Cv, ProjectsResponse } from '../shared/cv'
import { tools } from '../shared/tools'

const iconCount = tools.filter((tool) => tool.icon).length
const locales = [
  {
    code: 'en-US',
    headline: 'I build and run cloud platforms for public services and IT companies',
    sections: ['Client work', 'Products', 'Tools', 'Career and education', 'Contact'],
    cta: 'Get in touch',
    docs: 'Documentation',
    since: 'Public sector · since 2026',
    employer: 'I work at Stackmeister.',
    language: /^Language: English/,
    flagMark: '#3c3b6e',
    imprint: /Imprint/,
    titles: { imprint: 'Imprint', privacy: 'Privacy policy' },
    links: 'Links to other providers',
    hosting: 'on a rented server in the European Union',
    privacy: /Privacy/,
    source: 'Source code',
    otherName: 'Deutsch',
    otherPath: '/de-DE',
  },
  {
    code: 'de-DE',
    headline: 'Ich baue und betreibe Cloud-Plattformen für Verwaltungen und IT-Unternehmen',
    sections: ['Kundenprojekte', 'Produkte', 'Werkzeuge', 'Werdegang', 'Kontakt'],
    cta: 'Schreib mir',
    docs: 'Dokumentation',
    since: 'Öffentlicher Sektor · seit 2026',
    employer: 'Ich arbeite bei Stackmeister.',
    language: /^Sprache: Deutsch/,
    flagMark: '#dd0000',
    imprint: /Impressum/,
    titles: { imprint: 'Impressum', privacy: 'Datenschutzerklärung' },
    links: 'Links zu anderen Anbietern',
    hosting: 'auf einem gemieteten Server in der Europäischen Union',
    privacy: /Datenschutz/,
    source: 'Quellcode',
    otherName: 'English',
    otherPath: '/en-US',
  },
]

const themes = ['light', 'dark'] as const

// The page is prerendered: wait until Vue has taken it over, so a button does what it says.
const hydrated = (page: Page) =>
  page.waitForFunction(() => '__vue_app__' in (document.querySelector('#__nuxt') ?? {}))

// The controls are menus of the UI library. A click before the page has loaded opens nothing: try
// again until it does.
async function choose(page: Page, control: string | RegExp, choice: string) {
  await expect(async () => {
    await page.getByRole('button', { name: control }).click()
    await expect(page.getByRole('menuitemradio', { name: choice })).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 15_000 })
  await page.getByRole('menuitemradio', { name: choice }).click()
}

for (const locale of locales) {
  test.describe(locale.code, () => {
    test.use({ locale: locale.code })
    const lang = locale.code.slice(0, 2)
    const cv: Cv = JSON.parse(readFileSync(new URL(`../data/cv/cv.${lang}.json`, import.meta.url), 'utf8'))
    const { items }: ProjectsResponse = JSON.parse(
      readFileSync(new URL(`../data/cv/projects.${lang}.json`, import.meta.url), 'utf8'),
    )

    test('shows the headline, the sections, and the projects', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(locale.headline)
      await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(locale.sections)
      await expect(page.locator('#work details')).toHaveCount(7)
      await expect(page.locator('#work').getByText(locale.since).first()).toBeVisible()
      const products = page.locator('#products')
      const headings = products.getByRole('heading', { level: 3 })
      await expect(headings).toHaveText(['Windkraft', 'My Wishes', 'Solobill'])
      for (const id of ['windkraft', 'wishlist', 'solobill']) {
        const project = items.find((item) => item.id === id)!
        const card = products.locator(`[data-project="${id}"]`)
        await expect(card).toContainText(project.summary)
        await expect(card).toContainText(project.audience)
      }
      const hero = page.locator('section:has(h1)')
      await expect(hero.getByText('Simon Ostendorf', { exact: true })).toBeVisible()
      const starts = cv.experience.filter((job) => !hiddenExperience.includes(job.id)).map((job) => job.start)
      await expect(hero.locator('dd')).toHaveText([
        starts.sort()[0]!.slice(0, 4), String(cv.engagements.length), String(items.length),
      ])
      await hero.locator('a[href="#work"]').click()
      await expect(page).toHaveURL(/#work$/)
      await expect(page.getByRole('link', { name: /Website *: My Wishes/ })).toHaveAttribute('href', 'https://my-wishes.de')
      await expect(page.getByRole('img', { name: /Simon Ostendorf/ })).toBeAttached()
      await expect(page.locator('#contact').getByText(locale.employer)).toBeVisible()
    })

    test('updates the facts and project link from the latest feeds', async ({ page }) => {
      const fresh = [...items, { ...items[0]!, id: 'new-project' }]
      await page.route('**/api/v1/projects?*', (route) => route.fulfill({ json: { items: fresh, refreshed_at: null } }))
      await page.route('**/api/v1/cv?*', (route) => route.fulfill({
        json: { ...cv, experience: [{ ...cv.experience[0], id: 'first', start: '2018-01' }], engagements: cv.engagements.slice(0, 2) },
      }))
      await page.goto(`/${locale.code}`)
      await expect(page.locator('section:has(h1) dd')).toHaveText(['2018', '2', String(fresh.length)])
      await expect(page.locator('#products > a')).toContainText(String(fresh.length))
    })

    test('aligns the page edges and fills each row of cards', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto(`/${locale.code}`)
      await page.evaluate(() => document.fonts.ready)
      for (const width of [360, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        const edges = await page.locator('header > div, #work h2, #products h2, footer > div').evaluateAll((nodes) =>
          nodes.map((node) => {
            const { left, right } = node.getBoundingClientRect()
            const style = getComputedStyle(node)
            return [Math.round(left + parseFloat(style.paddingLeft)), Math.round(right - parseFloat(style.paddingRight))]
          }),
        )
        expect(edges).toEqual(Array(4).fill(edges[1]))
        const bounds = await page.locator('main h1, main dd, main li').evaluateAll((nodes) =>
          nodes.map((node) => node.getBoundingClientRect()).map(({ left, right }) => [Math.round(left), Math.round(right)]),
        )
        for (const [left, right] of bounds) {
          expect(left).toBeGreaterThanOrEqual(edges[1]![0]!)
          expect(right).toBeLessThanOrEqual(edges[1]![1]!)
        }
        const rows = (selector: string) => page.locator(selector).evaluateAll((cards: HTMLElement[]) =>
          Object.values(Object.groupBy(cards, (card) => card.offsetTop)).map((row) => row?.length),
        )
        expect(await rows('#work > div > ul > li')).toEqual(
          width < 768 ? Array(7).fill(1) : width < 1280 ? [3, 2, 2] : [3, 4],
        )
        expect(await rows('#products > ul > li')).toEqual(width < 768 ? [1, 1, 1] : [3])
        expect(await page.locator('h1').evaluate((h) => parseFloat(getComputedStyle(h).fontSize))).toBeLessThanOrEqual(72)
      }
      for (const width of [768, 1280]) {
        await page.setViewportSize({ width, height: 900 })
        const tops = await page.locator('footer a').evaluateAll((links) => links.map((a) => a.getBoundingClientRect().top))
        expect(tops.length).toBeGreaterThanOrEqual(3)
        expect(new Set(tops).size).toBe(1)
      }
    })

    test('links each project in one order, under its name without a prefix', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      const work = page.locator('#products')
      await expect(work).not.toContainText('ostendorf-cloud/')
      const links = async (name: string) => {
        const entry = work.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })
        return entry
          .getByRole('link')
          .evaluateAll((anchors) => anchors.map((a) => [a.textContent?.trim(), a.getAttribute('href')]))
      }
      expect(await links('My Wishes')).toEqual([
        ['Repository: My Wishes', 'https://github.com/ostendorf-cloud/my-wishes'],
        [`${locale.docs}: My Wishes`, 'https://docs.my-wishes.de'],
        ['Website: My Wishes', 'https://my-wishes.de'],
      ])
    })

    test('leads to the contact section with the button', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      await page.getByRole('link', { name: locale.cta }).click()
      await expect(page).toHaveURL(/#contact$/)
      await expect(page.locator('#contact h2')).toBeInViewport()
    })

    test('links the email address of the setting', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      const link = page.locator('#contact').getByRole('link', { name: 'me@example.com' })
      await expect(link).toHaveAttribute('href', 'mailto:me@example.com')
    })

    test('skips the header and opens client details by keyboard', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      await hydrated(page)
      await page.keyboard.press('Tab')
      await expect(page.locator('a[href="#main"]')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page.locator('main')).toBeFocused()
      const summary = page.locator('summary').first()
      await summary.focus()
      await page.keyboard.press('Enter')
      await expect(page.locator('details[open] p')).toBeVisible()
      await page.keyboard.press('Space')
      await expect(page.locator('details[open]')).toHaveCount(0)
    })

    for (const theme of themes) {
      test(`loads only ${theme} previews and fits the viewport`, async ({ page }) => {
        const requests: string[] = []
        page.on('request', (request) => {
          if (request.url().includes('/products/')) requests.push(request.url())
        })
        await page.addInitScript((value) => localStorage.setItem('ui-color-mode', value), theme)
        await page.goto(`/${locale.code}`)
        await hydrated(page)
        const images = page.locator('#products img')
        await expect(images).toHaveCount(3)
        expect(requests).toEqual([])
        for (const card of await page.locator('#products [data-project]').all()) {
          await card.scrollIntoViewIfNeeded()
          await expect(card.getByRole('button')).toBeEnabled()
          const image = card.locator('img')
          await image.scrollIntoViewIfNeeded()
          await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.currentSrc)).toContain('/products/')
          await image.evaluate((img: HTMLImageElement) => img.decode())
        }
        expect(requests).toHaveLength(3)
        expect(requests.every((url) => url.endsWith('-480.webp'))).toBe(true)
        const buttons = page.locator('#products button')
        for (const index of [0, 1]) {
          const button = buttons.nth(index)
          if (index === 0) await button.click()
          else await button.press('Enter')
          const full = page.getByRole('dialog').getByRole('img')
          await expect(full).toBeVisible()
          await expect(full).toHaveAttribute('src', /-960.webp$/)
          await full.evaluate((img: HTMLImageElement) => img.decode())
          expect(requests.filter((url) => url.endsWith('-960.webp'))).toHaveLength(index + 1)
          await page.keyboard.press('Escape')
          await expect(button).toBeFocused()
        }
        const styles = await page.locator('#work [data-slot="card"], #products [data-project], #tools a').evaluateAll(
          (elements) => elements.map((el) => {
            const style = getComputedStyle(el)
            return [style.backgroundColor, style.borderColor, style.borderRadius]
          }),
        )
        expect(styles).toHaveLength(40)
        expect(styles).toEqual(Array(40).fill(styles[0]))
        expect(styles[0]![0]).toBe(await page.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor))
        for (const section of await page.locator('main section').all()) {
          await expect(section).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
        }
        expect(requests.every((url) => url.includes(`-${locale.code}-${theme}-`))).toBe(true)
        for (const width of [320, 360, 390, 768, 1360]) {
          await page.setViewportSize({ width, height: 844 })
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
          expect(await page.locator('main h1, main h3, main li').evaluateAll((items) =>
            items.filter((item) => item.scrollWidth > item.clientWidth + 1).map((item) => item.textContent),
          )).toEqual([])
        }
      })
    }

    test('names each tool once to a screen reader', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      const lists = page.locator('#tools').getByRole('list')
      await expect(lists).toHaveCount(1)
      await expect(lists.getByRole('listitem')).toHaveCount(30)
      await expect(lists.getByRole('link')).toHaveCount(30)
    })

    test('shows an icon beside each tool name', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      const icons = page.locator('#tools a [aria-hidden="true"]')
      await expect(icons).toHaveCount(iconCount)
      await icons.first().scrollIntoViewIfNeeded()
      await expect.poll(() => icons.evaluateAll((all) => all.every((icon) =>
        getComputedStyle(icon).maskImage.includes('/logos/'),
      ))).toBe(true)
      await expect(page.locator('#tools').getByRole('link', { name: 'Kubernetes' })).toHaveAttribute(
        'href',
        'https://kubernetes.io',
      )
      expect(await page.locator('#tools').evaluate((node) => node.getAnimations({ subtree: true }).length)).toBe(0)
    })

    test('keeps the tile in view that has the focus', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      await hydrated(page)
      const link = page.locator('#tools').getByRole('link', { name: 'Harbor' })
      // Tab from the tile before it, so the focus counts as one of the keyboard.
      await page.locator('#tools').getByRole('link', { name: 'Keycloak' }).focus()
      await page.keyboard.press('Tab')
      await expect(link).toBeFocused()
      await expect(link).toBeInViewport({ ratio: 1 })
    })

    test('moves nothing with reduced motion', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto(`/${locale.code}`)
      await hydrated(page)
      await page.locator('#products').scrollIntoViewIfNeeded()
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
    })

    test('links the imprint, the privacy policy and the source to the set addresses', async ({ page, baseURL }) => {
      await page.goto(`/${locale.code}`)
      const footer = page.getByRole('contentinfo')
      await expect(footer.getByRole('link', { name: locale.imprint })).toHaveAttribute(
        'href',
        `${baseURL}/imprint`,
      )
      await expect(footer.getByRole('link', { name: locale.privacy })).toHaveAttribute(
        'href',
        `${baseURL}/privacy`,
      )
      await expect(footer.getByRole('link', { name: locale.source })).toHaveAttribute(
        'href',
        'https://github.com/example/site',
      )
      await expect(footer.getByText(`© ${new Date().getFullYear()} Simon Ostendorf`)).toBeVisible()
    })

    test('has the language control with the flag of the language', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      const language = page.getByRole('banner').getByRole('button', { name: locale.language })
      await expect(language.locator(`svg[aria-hidden="true"] rect[fill="${locale.flagMark}"]`)).toHaveCount(1)
    })

    for (const path of ['imprint', 'privacy'] as const) {
      test(`opens the ${path} from the footer and keeps it when switching languages`, async ({ page }) => {
        await page.goto(`/${locale.code}`)
        await page.getByRole('contentinfo').getByRole('link', { name: locale[path] }).click()
        await expect(page).toHaveURL(new RegExp(`/${locale.code}/${path}/?$`))
        const heading = page.getByRole('heading', { level: 1 })
        await expect(heading).toHaveText(locale.titles[path])
        const main = page.getByRole('main')
        await expect(main).toContainText('Example Person')
        if (path === 'privacy') {
          await expect(main.getByRole('heading', { name: locale.links })).toBeVisible()
          await expect(main.getByRole('heading', { name: /Cloudflare/ })).toBeVisible()
          await expect(main.locator('#hosting-rented')).toContainText(locale.hosting)
          // Only the paragraph on the mail server names the company.
          await expect(main.getByText('Hetzner')).toHaveCount(1)
          await expect(main.locator('#contact-by-email')).toContainText('Hetzner Online GmbH')
        }
        await choose(page, locale.language, locale.otherName)
        await expect(page).toHaveURL(new RegExp(`${locale.otherPath}/${path}/?$`))
        const other = locales.find((item) => item.code !== locale.code)!
        await expect(heading).toHaveText(other.titles[path])
        await expect(main).toContainText('Example Person')
      })
    }

    for (const path of ['', '/imprint', '/privacy']) {
      for (const theme of themes) {
        test(`/${locale.code}${path} has no accessibility finding in ${theme}`, async ({ page }) => {
          await page.addInitScript((value) => window.localStorage.setItem('ui-color-mode', value), theme)
          await page.goto(`/${locale.code}${path}`)
          await hydrated(page)
          await expect(page.locator(theme === 'dark' ? 'html.dark' : 'html:not(.dark)')).toHaveCount(1)
          const result = await new AxeBuilder({ page }).analyze()
          expect(result.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([])
        })
      }

      test(`/${locale.code}${path} does not scroll sideways`, async ({ page }) => {
        await page.goto(`/${locale.code}${path}`)
        await hydrated(page)
        await page.evaluate(() => document.fonts.ready)
        for (const width of [360, 768, 1280]) {
          await page.setViewportSize({ width, height: 740 })
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          )
          expect(overflow, `at ${width}px`).toBeLessThanOrEqual(0)
        }
      })
    }

    for (const width of [360, 1280]) {
      test(`keeps the target heading below the sticky header at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 740 })
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto(`/${locale.code}`)
        await hydrated(page)
        const header = page.getByRole('banner')
        for (const id of ['work', 'products', 'history', 'contact']) {
          await header.locator(`a[href$="#${id}"]`).click()
          const heading = page.locator(`#${id} h2`)
          await expect(heading).toBeInViewport({ ratio: 1 })
          const bottom = await header.evaluate((element) => element.getBoundingClientRect().bottom)
          expect(await heading.evaluate((element) => element.getBoundingClientRect().top)).toBeGreaterThan(bottom)
        }
      })
    }

    test('has no contact page', async ({ page }) => {
      const response = await page.goto(`/${locale.code}/contact`)
      expect(response?.status()).toBe(404)
    })

    test('keeps the page when the language is switched, and the flag after a reload', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      await choose(page, locale.language, locale.otherName)
      await expect(page).toHaveURL(new RegExp(`${locale.otherPath}/?$`))
      await page.reload()
      const other = locales.find((item) => item.code !== locale.code)!
      await expect(page.getByRole('banner').getByRole('button', { name: other.language })).toBeVisible()
      await expect(page.getByRole('banner').locator(`svg rect[fill="${other.flagMark}"]`)).toHaveCount(1)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(other.headline)
    })
  })
}

test.describe('without a choice', () => {
  test.use({ locale: 'de-DE' })

  test('the root follows the browser without storing a preference', async ({ page, context }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/de-DE\/?$/)
    await hydrated(page)
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([])
    expect(await context.cookies()).toEqual([])
  })
})

for (const width of [412, 1360]) {
  test(`keeps tools and products in place while logos load at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const { promise: pending, resolve: release } = Promise.withResolvers<undefined>()
    await page.route('**/logos/*', async (route) => {
      await pending
      await route.continue()
    })
    await page.goto('/en-US')
    await hydrated(page)
    await page.evaluate(() => document.fonts.ready)
    const tools = page.locator('#tools')
    const loaded = () => page.evaluate(() =>
      performance.getEntriesByType('resource').filter((entry) => entry.name.includes('/logos/')).length,
    )
    const layout = async () => ({
      products: await page.locator('#products').evaluate((section: HTMLElement) => section.offsetTop),
      tiles: await tools.getByRole('listitem').evaluateAll((tiles: HTMLElement[]) =>
        tiles.map((tile) => [tile.offsetLeft, tile.offsetTop, tile.offsetWidth, tile.offsetHeight]),
      ),
    })
    const requested = page.waitForRequest('**/logos/*')
    await tools.scrollIntoViewIfNeeded()
    await requested
    const before = await layout()
    release(undefined)
    await expect.poll(loaded).toBe(iconCount)
    expect(await layout()).toEqual(before)
  })
}

test('keeps content and previews available without scripts', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false })
  try {
    await page.goto(`${baseURL}/en-US`)
    await expect(page.locator('#work summary').first()).toBeVisible()
    const preview = page.locator('#products img').first()
    await preview.scrollIntoViewIfNeeded()
    await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(1)
  } finally {
    await page.close()
  }
})

test('the theme control switches to dark and keeps the choice after a reload', async ({ page }) => {
  await page.goto('/en-US')
  await expect(page.locator('html[data-theme-preference="system"]')).toHaveCount(1)
  await choose(page, 'Theme', 'Dark')
  await expect(page.locator('html.dark')).toHaveCount(1)
  const preview = page.locator('#products img').first()
  await page.locator('#products [data-project]').first().scrollIntoViewIfNeeded()
  await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.currentSrc)).toContain('en-US-dark-')
  await page.reload()
  await expect(page.locator('html.dark[data-theme-preference="dark"]')).toHaveCount(1)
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
    await page.goto(`/${code}`, { waitUntil: 'networkidle' })
    // The portrait loads when it comes into view.
    await page.locator('#products').scrollIntoViewIfNeeded()
    await expect(page.locator('#products button').first()).toBeEnabled()
    await page.locator('#tools').scrollIntoViewIfNeeded()
    await expect(page.locator('#tools a span').first()).toBeVisible()
    await page.locator('#history img').scrollIntoViewIfNeeded()
    await expect(page.locator('#history img')).toHaveJSProperty('naturalWidth', 600)
    await page.waitForLoadState('networkidle')
    await page.goto(`/${code}/projects`, { waitUntil: 'networkidle' })
    await page.getByRole('checkbox', { name: /^Go / }).click()
    await expect(page).toHaveURL(/technology=Go/)
    await page.waitForLoadState('networkidle')
  }
  expect(foreign).toEqual([])
})

// The site stores the choice of the theme and the choice of the language, nothing else.
test('the site stores only the choice of the theme and of the language', async ({ page, context }) => {
  await page.goto('/en-US')
  await choose(page, 'Theme', 'Dark')
  await choose(page, /^Language/, 'Deutsch')
  await expect(page).toHaveURL(/\/de-DE\/?$/)
  // The project list stores nothing of its own. The privacy page names the key of the router.
  await page.goto('/de-DE/projects')
  await hydrated(page)
  await page.getByRole('checkbox', { name: /^Go / }).click()
  await page.getByRole('searchbox').fill('nuxt')
  await expect(page).toHaveURL(/q=nuxt/)
  expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual(['vue-router:scroll'])
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual({
    'ui-color-mode': 'dark',
    'ui-locale': 'de-DE',
  })
  expect(await context.cookies()).toEqual([])
  for (const path of ['', '/projects', '/imprint', '/privacy']) {
    await page.goto(path || '/')
    await expect(page).toHaveURL(new RegExp(`/de-DE${path}/?$`))
  }
})

test('an unknown address answers 404 with the page of the site', async ({ page }) => {
  const response = await page.goto('/no-such-page')
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found')
  await expect(page.getByRole('banner').getByRole('link', { name: 'Work' })).toHaveAttribute('href', '/en-US#work')
})
