// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page, type Route } from '@playwright/test'
import type { Cv, ProjectsResponse } from '../shared/cv'

// The expectations come from the data of the build, so an update of cv does not break them.
const read = (lang: string): ProjectsResponse =>
  JSON.parse(readFileSync(new URL(`../data/cv/projects.${lang}.json`, import.meta.url), 'utf8'))

const locales = [
  {
    code: 'en-US',
    data: read('en'),
    title: 'What I work on',
    nav: 'Projects',
    all: 'View all projects',
    search: 'Search projects',
    sort: 'Sort by',
    byName: 'Name',
    filters: /^Filters/,
    reset: 'Reset search and filters',
    showAll: /^Show all \d+ technologies$/,
    showFewer: 'Show fewer technologies',
    apply: /^Show \d+ projects?$/,
    groups: ['Status', 'Category', 'Technology', 'License'],
    openSource: 'Open source',
    sourceAvailable: 'Source available',
    noRelease: 'No release yet',
    empty: 'No matching projects',
    count: (n: number) => (n === 1 ? '1 project' : `${n} projects`),
    language: /^Language/,
    other: { code: 'de-DE', name: 'Deutsch', title: 'Woran ich arbeite', openSource: 'Open source' },
  },
  {
    code: 'de-DE',
    data: read('de'),
    title: 'Woran ich arbeite',
    nav: 'Projekte',
    all: 'Alle Projekte anzeigen',
    search: 'Projekte durchsuchen',
    sort: 'Sortieren nach',
    byName: 'Name',
    filters: /^Filter/,
    reset: 'Suche und Filter zurücksetzen',
    showAll: /^Alle \d+ Technologien anzeigen$/,
    showFewer: 'Weniger Technologien anzeigen',
    apply: /^\d+ Projekte? anzeigen$/,
    groups: ['Status', 'Kategorie', 'Technologie', 'Lizenz'],
    openSource: 'Open source',
    sourceAvailable: 'Quellcode einsehbar',
    noRelease: 'Noch kein Release',
    empty: 'Keine passenden Projekte',
    count: (n: number) => (n === 1 ? '1 Projekt' : `${n} Projekte`),
    language: /^Sprache/,
    other: { code: 'en-US', name: 'English', title: 'What I work on', openSource: 'Open source' },
  },
]
type Texts = (typeof locales)[number]

const hydrated = (page: Page) =>
  page.waitForFunction(() => '__vue_app__' in (document.querySelector('#__nuxt') ?? {}))
const cards = (page: Page) => page.locator('[data-project]')
const ids = (page: Page) => cards(page).evaluateAll((all) => all.map((card) => card.getAttribute('data-project')))
// The name of a box is its label and its count.
const box = (page: Page, label: string) =>
  page.getByRole('checkbox', { name: new RegExp(`^${label.replaceAll('.', '\\.')} \\d+$`) })
const status = (page: Page) => page.getByRole('main').getByRole('status')
const json = (body: unknown) => (route: Route) => route.fulfill({ status: 200, json: body })
const having = (texts: Texts, ...technologies: string[]) =>
  texts.data.items.filter((p) => p.technologies.some((name) => technologies.includes(name)))

for (const texts of locales) {
  const { items } = texts.data
  const cv: Cv = JSON.parse(readFileSync(new URL(`../data/cv/cv.${texts.code.slice(0, 2)}.json`, import.meta.url), 'utf8'))
  const url = `/${texts.code}/projects`

  test.describe(`projects in ${texts.code}`, () => {
    test.use({ locale: texts.code })

    test('is linked from the header and below the products', async ({ page }) => {
      await page.goto(`/${texts.code}`)
      await page.locator('#products').getByRole('link', { name: texts.all }).click()
      await expect(page).toHaveURL(new RegExp(`${url}/?$`))
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(texts.title)
      await expect(page.getByRole('banner').getByRole('link', { name: texts.nav, exact: true })).toHaveAttribute('href', url)
      await expect(cards(page)).toHaveCount(items.length)
    })

    test('shows the newest release first and projects without one last', async ({ page }) => {
      await page.goto(url)
      const releases = new Map(items.map((p) => [p.id, p.latest_release?.published_at ?? '']))
      const dates = (await ids(page)).map((id) => releases.get(id!)!)
      expect(dates).toEqual([...dates].sort().reverse())
      const without = items.find((p) => p.latest_release === null)
      if (without) await expect(page.locator(`[data-project="${without.id}"]`)).toContainText(texts.noRelease)
      const windkraft = page.locator('[data-project="windkraft"]')
      await expect(windkraft).toContainText(`Elastic-2.0 · ${texts.sourceAvailable}`)
      await expect(windkraft).not.toContainText(/open source/i)
      await expect(windkraft.getByRole('link')).toHaveCount(3)
    })

    test('shows status controls only when the project list needs them', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 })
      const { promise: pending, resolve: release } = Promise.withResolvers<undefined>()
      await page.route('**/api/v1/projects?*', async (route) => {
        await pending
        await json({
          ...texts.data,
          items: items.map((project) => project.id === 'solobill' ? { ...project, state: 'archived' } : project),
        })(route)
      })
      await page.goto(url)
      const group = page.getByRole('group', { name: 'Status', exact: true })
      await expect(cards(page)).toHaveCount(items.length)
      await expect(group).toHaveCount(0)
      await expect(page.locator('[data-project-state]')).toHaveCount(0)

      release(undefined)
      await expect(group).toBeVisible()
      await expect(page.locator('[data-project-state]')).toHaveCount(1)
      await expect(page.locator('[data-project="solobill"] [data-project-state]')).toHaveAttribute('data-project-state', 'archived')
      await page.getByLabel(texts.search).fill('Solobill')
      await expect(cards(page)).toHaveCount(1)
      await expect(group).toHaveCount(0)
    })

    test('widens within a group, narrows across groups and counts', async ({ page }) => {
      await page.goto(url)
      await hydrated(page)
      await box(page, 'Go').click()
      await expect(cards(page)).toHaveCount(having(texts, 'Go').length)
      await expect(status(page)).toHaveText(texts.count(having(texts, 'Go').length))
      await box(page, 'Python').click()
      const either = having(texts, 'Go', 'Python')
      await expect(cards(page)).toHaveCount(either.length)
      const open = either.filter((p) => p.license_kind === 'open_source')
      await expect(page.getByRole('checkbox', { name: `${texts.openSource} ${open.length}`, exact: true })).toBeVisible()
      await box(page, texts.openSource).click()
      await expect(cards(page)).toHaveCount(open.length)
      await expect(page).toHaveURL(/\?technology=Go&technology=Python&license=open_source$/)
    })

    test('searches without regard to case, shows the empty state and resets', async ({ page }) => {
      await page.goto(url)
      await hydrated(page)
      const field = page.getByLabel(texts.search)
      await field.pressSequentially('KUBE ')
      await expect(page).toHaveURL(/\?q=KUBE$/)
      await expect(field).toHaveValue('KUBE ')
      await field.fill('no such project')
      await expect(page.getByText(texts.empty)).toBeVisible()
      await expect(status(page)).toHaveText(texts.count(0))
      await page.getByRole('button', { name: texts.reset }).click()
      await expect(cards(page)).toHaveCount(items.length)
      await expect(status(page)).toBeFocused()
      await expect(field).toHaveValue('')
      await expect(page.getByRole('button', { name: texts.reset })).toHaveCount(0)
      await expect(page).toHaveURL(new RegExp(`${url}/?$`))
    })

    test('shows eight technologies, all of them on demand, and keeps a chosen one', async ({ page }) => {
      await page.goto(url)
      await hydrated(page)
      const group = page.getByRole('group', { name: texts.groups[2] })
      await expect(group.getByRole('checkbox')).toHaveCount(8)
      await group.getByRole('button', { name: texts.showAll }).click()
      const all = new Set(items.flatMap((p) => p.technologies)).size
      await expect(group.getByRole('checkbox')).toHaveCount(all)
      await expect(group.getByRole('checkbox', { name: /^GitHub Actions \d+$/ })).toBeVisible()
      await group.getByRole('checkbox').last().click()
      await group.getByRole('button', { name: texts.showFewer }).click()
      await expect(group.getByRole('checkbox')).toHaveCount(9)
      await expect(group.getByRole('checkbox').last()).toBeChecked()
      await group.getByRole('checkbox').last().press('Space')
      await expect(group.getByRole('checkbox').last()).toBeFocused()
    })

    test('sorts by name', async ({ page }) => {
      await page.goto(url)
      await hydrated(page)
      await page.getByLabel(texts.sort).selectOption(texts.byName)
      await expect(page).toHaveURL(/\?sort=name$/)
      const names = await cards(page).getByRole('heading', { level: 3 }).allTextContents()
      const collator = new Intl.Collator(texts.code, { sensitivity: 'base' })
      expect(names).toEqual([...names].sort(collator.compare))
    })

    test('keeps a selection in the address: shared, reloaded, back and in the other language', async ({ page }) => {
      const wanted = having(texts, 'Go').filter((p) => p.license_kind === 'source_available')
      await page.goto(`${url}?technology=Go&license=source_available&status=no-such-value`)
      for (const reload of [false, true]) {
        if (reload) await page.reload()
        await expect(cards(page)).toHaveCount(wanted.length)
        await expect(box(page, 'Go')).toBeChecked()
        await expect(box(page, texts.sourceAvailable)).toBeChecked()
      }
      await box(page, 'Go').click()
      await expect(page).toHaveURL(/\?license=source_available$/)
      await page.getByLabel(texts.search).fill('no such project')
      await expect(page).toHaveURL(/q=no/)
      await page.goBack()
      await expect(box(page, 'Go')).toBeChecked()
      await expect(page.getByLabel(texts.search)).toHaveValue('')
      await expect(cards(page)).toHaveCount(wanted.length)

      await page.getByRole('banner').getByRole('button', { name: texts.language }).click()
      await page.getByRole('menuitemradio', { name: texts.other.name }).click()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(texts.other.title)
      await expect(page).toHaveURL(new RegExp(`/${texts.other.code}/projects/?\\?.*license=source_available`))
      await expect(box(page, 'Go')).toBeChecked()
      await expect(cards(page)).toHaveCount(wanted.length)
    })

    for (const device of ['desktop', 'phone']) {
      test(`keeps cards in place on ${device} until the next action`, async ({ page }) => {
        if (device === 'phone') await page.setViewportSize({ width: 360, height: 800 })
        const tag = 'v1.0.0-rc.1+build.123'
        const { promise: pending, resolve: release } = Promise.withResolvers<undefined>()
        const oldest = items.findLast((p) => p.latest_release === null) ?? items.at(-1)!
        const fresh = {
          refreshed_at: '2030-01-02T00:00:00Z',
          items: items.map((p) =>
            p.id === oldest.id ? { ...p, latest_release: { tag, published_at: '2030-09-01T12:00:00Z' } } : p,
          ),
        }
        await page.route('**/api/v1/projects?*', async (route) => {
          await pending
          await json(fresh)(route)
        })
        await page.goto(url)
        await hydrated(page)
        await page.evaluate(() => document.fonts.ready)
        const places = () =>
          cards(page).evaluateAll((all: HTMLElement[]) =>
            all.map((card) => [card.dataset.project, card.offsetLeft, card.offsetTop, card.offsetHeight]),
          )
        const before = await places()
        release(undefined)
        const card = page.locator(`[data-project="${oldest.id}"]`)
        await expect(card.getByTitle(tag)).toContainText(tag)
        expect(await places()).toEqual(before)
        await page.getByLabel(texts.sort).selectOption(texts.byName)
        await page.getByLabel(texts.sort).selectOption('release')
        await expect(cards(page).first()).toHaveAttribute('data-project', oldest.id)
      })
    }

    for (const [name, answer] of [
      ['503', (route: Route) => route.fulfill({ status: 503, json: { code: 'data_unavailable' } })],
      ['404 with HTML', (route: Route) => route.fulfill({ status: 404, contentType: 'text/html', body: '<p>no</p>' })],
      ['200 with HTML', (route: Route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>no</p>' })],
      ['200 with an invalid month', json({ ...cv, experience: cv.experience.map((job) => ({ ...job, start: 'unknown' })) })],
      ['no project', json({ items: [], refreshed_at: null })],
      ['nothing', (route: Route) => route.abort()],
    ] as const) {
      test(`keeps the whole list and the home page when the API answers ${name}`, async ({ page }) => {
        const asked: string[] = []
        const errors: string[] = []
        page.on('pageerror', (error) => errors.push(error.message))
        await page.route('**/api/v1/**', async (route) => {
          asked.push(new URL(route.request().url()).pathname)
          await answer(route)
        })
        await page.goto(url, { waitUntil: 'networkidle' })
        await expect(cards(page)).toHaveCount(items.length)
        await page.goto(`/${texts.code}`, { waitUntil: 'networkidle' })
        await expect(page.locator('#products').getByRole('heading', { level: 3 })).toHaveCount(3)
        await expect(page.locator('#stack').getByRole('link', { name: 'Cluster API', exact: true })).toBeVisible()
        expect(new Set(asked)).toEqual(new Set(['/api/v1/projects', '/api/v1/cv']))
        expect(errors).toEqual([])
      })
    }

    test('opens the filters in a drawer on a phone, by keyboard', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(url)
      await hydrated(page)
      const trigger = page.getByRole('button', { name: texts.filters })
      await trigger.focus()
      await page.keyboard.press('Enter')
      const drawer = page.getByRole('dialog', { name: texts.filters })
      await expect(drawer).toBeVisible()
      const go = drawer.getByRole('checkbox', { name: /^Go \d+$/ })
      await go.focus()
      await page.keyboard.press('Space')
      await expect(go).toBeChecked()
      const found = having(texts, 'Go').length
      await expect(drawer.getByRole('button', { name: texts.apply })).toContainText(String(found))
      await expect(drawer.getByRole('button', { name: texts.apply })).toHaveCSS('background-color', 'rgb(35, 96, 224)')
      await expect(drawer.getByRole('button', { name: texts.apply })).toHaveCSS('color', 'rgb(255, 255, 255)')
      await drawer.getByRole('button', { name: texts.reset }).press('Enter')
      await expect(drawer.getByRole('button', { name: texts.apply })).toBeFocused()
      await go.press('Space')
      await page.keyboard.press('Escape')
      await expect(drawer).toHaveCount(0)
      await expect(trigger).toBeFocused()
      await expect(trigger).toContainText('(1)')
      await expect(cards(page)).toHaveCount(found)
    })

    test('has every card and no filter without scripts', async ({ browser, baseURL }) => {
      const page = await browser.newPage({ javaScriptEnabled: false })
      try {
        await page.goto(`${baseURL}${url}`)
        await expect(cards(page)).toHaveCount(items.length)
        await expect(cards(page).first()).toBeVisible()
        for (const role of ['checkbox', 'searchbox', 'combobox'] as const) {
          await expect(page.getByRole('main').getByRole(role)).toHaveCount(0)
        }
        await expect(page.getByRole('button', { name: texts.filters })).toHaveCount(0)
      } finally {
        await page.close()
      }
    })

    for (const theme of ['light', 'dark']) {
      test(`has no accessibility finding in ${theme}, also in the drawer and the empty state`, async ({ page }) => {
        const findings = async () =>
          (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.help}`)
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.addInitScript((value) => window.localStorage.setItem('ui-color-mode', value), theme)
        await page.goto(`${url}?technology=Go`)
        await expect(box(page, 'Go')).toBeChecked()
        await expect(page.locator(theme === 'dark' ? 'html.dark' : 'html:not(.dark)')).toHaveCount(1)
        expect(await findings()).toEqual([])
        await page.getByLabel(texts.search).fill('no such project')
        await expect(page.getByText(texts.empty)).toBeVisible()
        expect(await findings()).toEqual([])
        await page.setViewportSize({ width: 390, height: 844 })
        await page.getByRole('button', { name: texts.filters }).click()
        const drawer = page.getByRole('dialog')
        await expect(drawer).toBeVisible()
        await drawer.evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished)))
        expect(await findings()).toEqual([])
      })
    }

    test('does not scroll sideways', async ({ page }) => {
      await page.goto(`${url}?technology=Go`)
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
  })
}

test('the address without a language leads to the language of the visitor', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ locale: 'de-DE' })
  try {
    await page.goto(`${baseURL}/projects`)
    await expect(page).toHaveURL(/\/de-DE\/projects\/?$/)
  } finally {
    await page.close()
  }
})

test('fresh CV positions appear on the CV page', async ({ page }) => {
  const cv: Cv = JSON.parse(readFileSync(new URL('../data/cv/cv.en.json', import.meta.url), 'utf8'))
  cv.experience = cv.experience.map((position) => position.id === 'stackmeister-devops-cloud-engineer'
    ? { ...position, title: 'Cloud engineer' }
    : position)
  await page.route('**/api/v1/cv?*', json(cv))
  const refreshed = page.waitForResponse('**/api/v1/cv?lang=en')
  await page.goto('/en-US/cv')
  await (await refreshed).finished()
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await expect(page.getByRole('heading', { name: 'Cloud engineer', exact: true })).toBeVisible()
})
