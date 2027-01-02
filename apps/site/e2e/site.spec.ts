// SPDX-License-Identifier: Apache-2.0

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import germanCv from '../data/cv/cv.de.json' with { type: 'json' }
import englishCv from '../data/cv/cv.en.json' with { type: 'json' }
import { groupPresentation, hostingGroupId } from '../shared/layers'

function stackFrom(cv: typeof englishCv) {
  const groups = cv.technology_groups.filter(({ id }) => id !== hostingGroupId)
  const tiles = [
    ...cv.technologies.filter(({ group_id, placement }) =>
      placement === 'featured' && groups.some((group) => group.id === group_id),
    ),
    ...cv.hosting_technology_ids.flatMap((id) => cv.technologies.filter((tool) => tool.id === id)),
  ]
  return {
    groups,
    illustrated: groups.filter(({ id }) => groupPresentation.has(id)),
    linkedCount: tiles.filter((tool) => tool.homepage).length,
    logoCount: tiles.filter((tool) => tool.logo).length,
  }
}

const locales = [
  {
    code: 'en-US',
    headline: 'Cloud platforms, automation and AI agents',
    sections: ['From the first idea through day-to-day operations', 'From servers to AI agents', 'Selected client projects', 'Software I develop myself', 'Computer scientist based in Aachen', 'Get in touch'],
    cta: 'Get in touch',
    cv: englishCv,
    language: /^Language: English/,
    flagMark: '#3c3b6e',
    imprint: /Imprint/,
    titles: { imprint: 'Imprint', privacy: 'Privacy policy' },
    dispute: 'dispute resolution proceedings',
    links: 'Links to other providers',
    hosting: 'on a rented server in the European Union',
    mailbox: 'in a mailbox at Microsoft (Microsoft 365)',
    privacy: /Privacy/,
    source: 'Source code',
    otherName: 'Deutsch',
    otherPath: '/de-DE',
  },
  {
    code: 'de-DE',
    headline: 'Cloud-Plattformen, Automatisierung und KI-Agenten',
    sections: ['Von der ersten Idee bis zum laufenden Betrieb', 'Vom Server bis zum KI-Agenten', 'Auswahl aus den Projekten', 'Software, die ich selbst entwickle', 'Informatiker aus Aachen', 'Schreib mir'],
    cta: 'Schreib mir',
    cv: germanCv,
    language: /^Sprache: Deutsch/,
    flagMark: '#dd0000',
    imprint: /Impressum/,
    titles: { imprint: 'Impressum', privacy: 'Datenschutzerklärung' },
    dispute: 'Streitbeilegungsverfahren',
    links: 'Links zu anderen Anbietern',
    hosting: 'auf einem gemieteten Server in der Europäischen Union',
    mailbox: 'in einem Postfach bei Microsoft (Microsoft 365)',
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

test('moves the rack lights only with scripts and motion enabled', async ({ page, browser, baseURL }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/en-US')
  const rack = page.locator('[data-rack="wide"]')
  await expect(rack).toBeVisible()
  const light = rack.locator('circle').first()
  await expect(light).toHaveCSS('animation-name', 'rack-light')
  const opacity = await light.evaluate((node) => getComputedStyle(node).opacity)
  await expect.poll(() => light.evaluate((node) => getComputedStyle(node).opacity)).not.toBe(opacity)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(rack).toBeHidden()

  const withoutScripts = await browser.newPage({ javaScriptEnabled: false, reducedMotion: 'no-preference' })
  try {
    await withoutScripts.goto(`${baseURL}/en-US`)
    await expect(withoutScripts.locator('[data-rack="wide"]')).toBeHidden()
    const still = withoutScripts.locator('img[src$="/server-room-1600.webp"]')
    await expect(still).toBeVisible()
    await still.evaluate((img: HTMLImageElement) => img.decode())
  } finally {
    await withoutScripts.close()
  }
})

for (const locale of locales) {
  test.describe(locale.code, () => {
    test.use({ locale: locale.code })

    test('shows the headline, the sections, and the projects', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(locale.headline)
      await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(locale.sections)
      await expect(page.locator('#work').getByRole('heading', { level: 3 })).toHaveCount(
        locale.cv.engagements.filter(({ short_title }) => short_title).length,
      )
      const products = page.locator('#products')
      await expect(products.getByRole('heading', { level: 3 })).toHaveText(['Windkraft', 'Cashflut', 'Solobill'])
      await expect(products.getByRole('img')).toHaveCount(3)
      await expect(page.getByRole('link', { name: /Website *: Cashflut/ })).toHaveAttribute('href', 'https://cashflut.de')
      await expect(page.getByRole('img', { name: /Simon Ostendorf/ })).toHaveCount(0)
      await expect(page.locator('#contact').getByRole('link', { name: 'LinkedIn' })).toHaveAttribute(
        'href', 'https://www.linkedin.com/in/simonostendorf',
      )
    })

    test('aligns the page edges', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto(`/${locale.code}`)
      await page.evaluate(() => document.fonts.ready)
      for (const width of [390, 768, 1280, 2560]) {
        await page.setViewportSize({ width, height: 900 })
        const lefts = await page.locator('header > div, #services h2, #stack h2, #work h2, #products h2, #career h2, footer > div').evaluateAll((nodes) =>
          nodes.map((node) => Math.round(node.getBoundingClientRect().left + parseFloat(getComputedStyle(node).paddingLeft))),
        )
        expect(lefts).toEqual(Array(lefts.length).fill(lefts[0]))
      }
    })

    test('leads to the contact section with the button', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      await page.getByRole('main').getByRole('link', { name: locale.cta, exact: true }).click()
      await expect(page).toHaveURL(/#contact$/)
      await expect(page.locator('#contact h2')).toBeInViewport()
    })

    test('links the email address of the setting', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      const link = page.locator('#contact').getByRole('link', { name: 'me@example.com' })
      await expect(link).toHaveAttribute('href', 'mailto:me@example.com')
      await expect(link).toHaveCSS('background-color', 'rgb(255, 255, 255)')
      await expect(link).toHaveCSS('color', 'rgb(21, 73, 160)')
    })

    test('skips the header by keyboard', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      await hydrated(page)
      await page.keyboard.press('Tab')
      await expect(page.locator('a[href="#main"]')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page.locator('main')).toBeFocused()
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
        for (const image of await images.all()) {
          await image.scrollIntoViewIfNeeded()
          await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.currentSrc)).toContain('/products/')
          await image.evaluate((img: HTMLImageElement) => img.decode())
        }
        expect(requests.length).toBeGreaterThanOrEqual(3)
        expect(requests.every((url) => url.includes(`-${locale.code}-${theme}-`))).toBe(true)
        for (const width of [320, 390, 768, 1360]) {
          await page.setViewportSize({ width, height: 844 })
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
          expect(await page.locator('main h1, main h3, main li').evaluateAll((items) =>
            items.filter((item) => item.scrollWidth > item.clientWidth + 1).map((item) => item.textContent),
          )).toEqual([])
        }
      })
    }

    test('names each tool once and keeps its mark decorative', async ({ page }) => {
      await page.goto(`/${locale.code}`)
      const stack = page.locator('#stack')
      const { groups, linkedCount, logoCount } = stackFrom(locale.cv)
      await expect(stack.getByRole('heading', { level: 3 })).toHaveText(groups.map(({ name }) => name))
      await expect(stack.getByRole('link')).toHaveCount(linkedCount)
      await expect(stack.locator('img[alt=""]:visible')).toHaveCount(logoCount)
      await expect(stack.getByRole('link', { name: 'Kubernetes', exact: true })).toHaveAttribute(
        'href', 'https://kubernetes.io/',
      )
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
        if (path === 'imprint') await expect(main).toContainText(locale.dispute)
        if (path === 'privacy') {
          await expect(main.getByRole('heading', { name: locale.links })).toBeVisible()
          await expect(main.getByRole('heading', { name: /Cloudflare/ })).toBeVisible()
          await expect(main.locator('#hosting-rented')).toContainText(locale.hosting)
          // Only the paragraph on the mail server names the company.
          await expect(main.getByText('Hetzner')).toHaveCount(1)
          await expect(main.locator('#contact-by-email')).toContainText('Hetzner Online GmbH')
          await expect(main.getByText(locale.mailbox)).toHaveCount(1)
        }
        await choose(page, locale.language, locale.otherName)
        await expect(page).toHaveURL(new RegExp(`${locale.otherPath}/${path}/?$`))
        const other = locales.find((item) => item.code !== locale.code)!
        await expect(heading).toHaveText(other.titles[path])
        await expect(main).toContainText('Example Person')
      })
    }

    for (const path of ['', '/cv', '/imprint', '/privacy']) {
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
        for (const id of ['services', 'stack', 'work', 'career', 'contact']) {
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

test('moves the stack in both directions and stops when reduced motion is enabled', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/en-US')
  await hydrated(page)
  const stack = page.locator('#stack')
  const selected = stack.locator('figure [data-selected]')
  const { groups, illustrated } = stackFrom(englishCv)
  const scrollToGroup = (name: string, block: ScrollLogicalPosition) =>
    stack.getByRole('heading', { name, exact: true, level: 3 })
      .evaluate((heading, block) => heading.scrollIntoView({ behavior: 'instant', block }), block)
  for (const { name } of illustrated) {
    await scrollToGroup(name, 'center')
    await expect(selected).toHaveCount(1)
    await expect(selected.locator('text')).toHaveText(name)
  }
  await scrollToGroup(groups.at(-1)!.name, 'start')
  await expect(selected).toHaveCount(illustrated.length)
  await expect(stack.locator('[data-flowing]')).toHaveCount(2)
  const kubernetes = illustrated.find(({ id }) => groupPresentation.get(id) === 'kubernetes')!
  await scrollToGroup(kubernetes.name, 'center')
  await expect(selected).toHaveCount(1)
  await expect(selected.locator('text')).toHaveText(kubernetes.name)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(selected).toHaveCount(illustrated.length)
  await expect(stack.locator('[data-flowing]')).toHaveCount(0)
  await expect.poll(() => stack.evaluate((section) => section.getAnimations({ subtree: true }).length)).toBe(0)
})

test('keeps content and previews available without scripts', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } })
  try {
    await page.goto(`${baseURL}/en-US`)
    await expect(page.locator('#work').getByRole('heading', { level: 3 })).toHaveCount(
      englishCv.engagements.filter(({ short_title }) => short_title).length,
    )
    const stack = page.locator('#stack')
    const { groups, illustrated, linkedCount, logoCount } = stackFrom(englishCv)
    await expect(stack.getByRole('heading', { level: 3 })).toHaveText(groups.map(({ name }) => name))
    await expect(stack.locator('figure [data-selected]')).toHaveCount(illustrated.length)
    await expect(stack.getByRole('link')).toHaveCount(linkedCount)
    await expect(stack.locator('img[alt=""]:visible')).toHaveCount(logoCount)
    const extras = stack.getByText('Custom operators', { exact: false })
    expect(await extras.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1)
    const preview = page.locator('#products img').first()
    await preview.scrollIntoViewIfNeeded()
    await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(1)
    await page.goto(`${baseURL}/en-US/cv`)
    for (const { degree } of englishCv.education) {
      await expect(page.getByText(degree, { exact: true })).toBeVisible()
    }
    for (const { name } of groups) {
      await expect(page.getByRole('heading', { name, exact: true, level: 2 })).toBeVisible()
    }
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
  await preview.scrollIntoViewIfNeeded()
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
    await page.locator('#products img').first().scrollIntoViewIfNeeded()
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
  for (const path of ['', '/projects', '/cv', '/imprint', '/privacy']) {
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

test('opens the CV from the localized career entry', async ({ page }) => {
  await page.goto('/de-DE')
  await page.getByRole('link', { name: 'Zum Lebenslauf' }).click()
  await expect(page).toHaveURL(/\/de-DE\/cv\/?$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Simon Ostendorf')
  await expect(page.getByRole('heading', { name: 'Berufserfahrung' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Ausbildung' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Werkstudent und Praxissemester' })).toBeVisible()
  await expect(page.getByText('Rechenzentrumsmigration von VMware in eine private Cloud')).toBeVisible()
})

test('keeps pinned final grades and thesis titles after a live CV refresh', async ({ page }) => {
  await page.route('**/api/v1/cv?lang=en', (route) => route.fulfill({
    json: {
      ...englishCv,
      education: englishCv.education.map(({ id, degree, start, end }) => ({
        id, degree, start, end, institution: 'Example University',
      })),
    },
  }))
  const refreshed = page.waitForResponse('**/api/v1/cv?lang=en')
  await page.goto('/en-US/cv')
  await (await refreshed).finished()
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const degrees = page.getByRole('listitem').filter({ hasText: 'Example University' })
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await expect(degrees).toHaveCount(englishCv.education.length)
  const masters = degrees.filter({ hasText: 'M.Sc. Computer Science' })
  const bachelors = degrees.filter({ hasText: 'B.Sc. Computer Science' })
  const abitur = degrees.filter({ hasText: 'Abitur' })
  await expect(masters.getByText('Example University · Final grade 1.6 (German scale, 1.0 is best)', { exact: true })).toBeVisible()
  await expect(bachelors.getByText('Example University · Final grade 1.3 (German scale, 1.0 is best)', { exact: true })).toBeVisible()
  await expect(abitur.getByText('Example University · Final grade 1.7 (German scale, 1.0 is best)', { exact: true })).toBeVisible()
  await expect(masters.getByText("Master's thesis", { exact: true })).toBeVisible()
  await expect(bachelors.getByText("Bachelor's thesis", { exact: true })).toBeVisible()
  const masterThesis = masters.getByText('Strategien aus Provider-Sicht zur Sicherstellung von IT Supply Chain Security in Kubernetes', { exact: true })
  const bachelorThesis = bachelors.getByText('Konzeption und Realisierung von Workload Identity in Kubernetes für die CANCOM Managed Services GmbH', { exact: true })
  await expect(masterThesis).toHaveAttribute('lang', 'de')
  await expect(bachelorThesis).toHaveAttribute('lang', 'de')
})

for (const { width, tall } of [{ width: 1280, tall: false }, { width: 390, tall: false }, { width: 1280, tall: true }]) {
  const size = tall ? '1280px in a tall viewport' : `${width}px`
  test(`refreshes a direct CV visit without moving visible rows at ${size}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    let releaseFeed!: () => void
    const delayed = new Promise<void>((resolve) => { releaseFeed = resolve })
    const existingJob = englishCv.experience.find(({ id }) => id === 'stackmeister-devops-cloud-engineer')!
    const newJob = { id: 'demo-job', title: 'Example Engineer', employer: 'Example Company', start: '2099-01', end: null }
    await page.route('**/api/v1/cv?lang=en', async (route) => {
      await delayed
      await route.fulfill({
        json: {
          ...englishCv,
          experience: [newJob, ...englishCv.experience],
          education: [
            { id: 'demo-degree', degree: 'Example Degree', institution: 'Example University', start: '2099-01', end: null },
            ...englishCv.education,
          ],
          engagements: [
            ...englishCv.engagements,
            { id: 'demo-project', experience: existingJob.id, short_title: 'Example Project', industry: null, start: null, end: null },
            { id: 'demo-job-project', experience: newJob.id, short_title: 'Example New Job Project', industry: null, start: null, end: null },
          ],
          ...(!tall && {
            technology_groups: [{ id: 'demo-group', name: 'Example tools' }, ...englishCv.technology_groups],
            technologies: [
              ...englishCv.technologies,
              { id: 'demo-tool', group_id: 'demo-group', name: 'Example tool', placement: 'featured' },
            ],
          }),
        },
      })
    })

    await page.goto('/en-US/cv')
    await hydrated(page)
    await page.evaluate(() => document.fonts.ready)
    const activeJob = page.getByRole('heading', { name: existingJob.title, exact: true })
    const job = page.getByRole('listitem').filter({ has: activeJob })
    const education = page.getByRole('heading', { name: 'Education', exact: true })
    const lastJob = job.locator('..').getByRole('listitem').filter({ has: page.getByRole('heading', { level: 3 }) }).last()
    if (tall) {
      const height = await job.evaluate((row) =>
        document.documentElement.scrollHeight - Math.ceil(row.getBoundingClientRect().bottom + 32),
      )
      await page.setViewportSize({ width, height })
    }
    const jobBefore = await activeJob.boundingBox()
    const educationBefore = await education.boundingBox()
    const shifts = await page.evaluateHandle(() => {
      const entries: PerformanceEntry[] = []
      const observer = new PerformanceObserver((list) => entries.push(...list.getEntries()))
      observer.observe({ type: 'layout-shift' })
      return { entries, observer }
    })
    const refreshed = page.waitForResponse('**/api/v1/cv?lang=en')
    releaseFeed()
    await (await refreshed).finished()
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    expect(await activeJob.boundingBox()).toEqual(jobBefore)
    if (width === 1280 && !tall) {
      expect(await education.boundingBox()).toEqual(educationBefore)
      await expect(page.getByText('Example Degree', { exact: true })).toHaveCount(0)
    }
    await expect(page.getByRole('heading', { name: newJob.title, exact: true })).toHaveCount(0)
    if (!tall) await expect(page.getByText('Example tool', { exact: true })).toBeVisible()

    expect(await shifts.evaluate(({ entries, observer }) => {
      entries.push(...observer.takeRecords())
      return entries.length
    })).toBe(0)

    if (width === 1280 && !tall) {
      const firstDegree = page.getByText(englishCv.education[0]!.degree, { exact: true })
      const laterDegree = page.getByText(englishCv.education[1]!.degree, { exact: true })
      const firstDegreeRow = page.getByRole('listitem').filter({ has: firstDegree })
      await firstDegreeRow.evaluate((row) => window.scrollBy({
        top: row.getBoundingClientRect().bottom - 32,
        behavior: 'instant',
      }))
      await expect(job).toBeInViewport()
      await expect(laterDegree).toBeInViewport()
      const position = async () => ({
        job: (await job.boundingBox())!.y,
        degree: (await laterDegree.boundingBox())!.y,
      })
      for (let step = 0; step < 3; step++) {
        const before = await position()
        await page.evaluate(async () => {
          window.scrollBy({ top: 16, behavior: 'instant' })
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        })
        const after = await position()
        expect(before.job - after.job).toBeCloseTo(16, 0)
        expect(before.degree - after.degree).toBeCloseTo(16, 0)
      }
      const oldFirstDegree = (await firstDegreeRow.boundingBox())!
      expect(oldFirstDegree.y + oldFirstDegree.height).toBeLessThan(0)
      await expect(job).toBeInViewport()
      await expect(laterDegree).toBeInViewport()
      await expect(page.getByText('Example Degree', { exact: true })).toHaveCount(0)
    }

    if (tall) {
      const sidebar = page.getByRole('complementary')
      await page.evaluate(() => window.scrollTo({
        top: document.documentElement.scrollHeight - window.innerHeight - 16,
        behavior: 'instant',
      }))
      await expect(job).not.toBeInViewport()
      await expect(lastJob).toBeInViewport()
      await expect(sidebar).toBeInViewport()
      const before = (await lastJob.boundingBox())!.y
      const sidebarHeading = sidebar.getByRole('heading').last()
      await expect(sidebarHeading).toBeInViewport()
      const sidebarBefore = (await sidebarHeading.boundingBox())!.y
      await page.evaluate(() => window.scrollBy({ top: 16, behavior: 'instant' }))
      await expect(job.getByText('Example Project', { exact: true })).toBeAttached()
      await expect(lastJob).toBeInViewport()
      await expect(sidebarHeading).toBeInViewport()
      expect(before - (await lastJob.boundingBox())!.y).toBeCloseTo(16, 0)
      expect(sidebarBefore - (await sidebarHeading.boundingBox())!.y).toBeCloseTo(16, 0)
    } else {
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
    }
    await expect(job.getByText('Example Project', { exact: true })).toBeVisible()
    const addedJob = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: newJob.title, exact: true }) })
    await expect(addedJob.getByText('Example New Job Project', { exact: true })).toBeVisible()
    await expect(page.getByText('Example Degree', { exact: true })).toBeVisible()
    if (!tall) {
      await expect(page.getByRole('heading', { name: 'Example tools', exact: true })).toBeVisible()
      await expect(page.getByText('Example tool', { exact: true }).locator('..').locator('img')).toHaveCount(0)
    }
    const movedVisibleContent = await shifts.evaluate(async ({ entries, observer }) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      entries.push(...observer.takeRecords())
      observer.disconnect()
      return entries.some((entry) => {
        const shift = entry as PerformanceEntry & { hadRecentInput: boolean; sources: { previousRect: DOMRectReadOnly }[] }
        return !shift.hadRecentInput && shift.sources.some(({ previousRect }) => previousRect.width && previousRect.height)
      })
    })
    expect(movedVisibleContent).toBe(false)
    for (const text of ['Example Project', 'Example New Job Project', 'Example Degree', ...(!tall ? ['Example tool'] : [])]) {
      const addition = page.getByText(text, { exact: true })
      await addition.scrollIntoViewIfNeeded()
      await expect(addition).toBeInViewport()
    }
    if (tall) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await expect(education).toBeInViewport()
      expect(await education.boundingBox()).toEqual(educationBefore)
      await expect(addedJob).toBeInViewport()
    }
  })
}

test('keeps the stack in place while a live group and tool logos change', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let releaseFeed!: () => void
  const delayed = new Promise<void>((resolve) => { releaseFeed = resolve })
  await page.route('**/api/v1/cv?lang=en', async (route) => {
    await delayed
    await route.fulfill({
      json: {
        ...englishCv,
        technology_groups: [...englishCv.technology_groups, { id: 'demo-group', name: 'Demo tools' }],
        technologies: [
          ...englishCv.technologies.map((tool) => tool.name === 'Kubernetes'
            ? { ...tool, logo: { light: '0'.repeat(64), dark: '1'.repeat(64) } }
            : tool),
          { id: 'demo-tool', group_id: 'demo-group', name: 'Example tool', placement: 'featured' },
          {
            id: 'demo-new-logo', group_id: 'demo-group', name: 'Example with a new mark',
            placement: 'featured', homepage: 'https://example.com/',
            logo: { light: '0'.repeat(64), dark: '1'.repeat(64) },
          },
        ],
      },
    })
  })
  const logoRequests: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/logos/')) logoRequests.push(request.url())
  })
  await page.goto('/en-US')
  await hydrated(page)
  const stack = page.locator('#stack')
  const kubernetes = stack.getByRole('link', { name: 'Kubernetes', exact: true })
  await expect(kubernetes).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const originalTile = await kubernetes.boundingBox()
  const hosting = stack.getByText('Where it runs', { exact: true })
  await hosting.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  const originalHosting = await hosting.boundingBox()
  const shifts = await page.evaluateHandle(() => {
    const entries: PerformanceEntry[] = []
    const observer = new PerformanceObserver((list) => entries.push(...list.getEntries()))
    observer.observe({ type: 'layout-shift' })
    return { entries, observer }
  })
  await expect(stack.getByRole('heading', { name: 'Demo tools' })).toHaveCount(0)

  const refreshed = page.waitForResponse((response) =>
    response.ok() && response.url().endsWith('/api/v1/cv?lang=en'),
  )
  releaseFeed()
  await (await refreshed).finished()
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await expect(stack.getByRole('heading', { name: 'Demo tools' })).toHaveCount(0)
  expect(await hosting.boundingBox()).toEqual(originalHosting)

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  const group = stack.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Demo tools' }) })
  await expect(group.getByText('Example tool', { exact: true })).toBeVisible()
  await expect(group.getByRole('link', { name: 'Example with a new mark' })).toBeVisible()
  await expect(group.locator('img')).toHaveCount(0)
  await expect(kubernetes.locator('img')).toHaveCount(0)
  expect(await kubernetes.boundingBox()).toEqual(originalTile)
  expect(await shifts.evaluate(async ({ entries, observer }) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    entries.push(...observer.takeRecords())
    observer.disconnect()
    return entries.reduce((sum, entry) => {
      const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean }
      return shift.hadRecentInput ? sum : sum + shift.value
    }, 0)
  })).toBeLessThan(0.001)
  expect(logoRequests.some((url) => /(?:0{64}|1{64})\.png$/.test(url))).toBe(false)
})

test('expands a tools line that exceeds three desktop rows', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 })
  await page.goto('/en-US')
  const extras = page.locator('#stack').getByText('Custom operators', { exact: false })
  const toggle = extras.locator('..').getByRole('button')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(await extras.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeGreaterThan(1)
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  expect(await extras.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1)
  await toggle.click()
  await expect(toggle).toBeFocused()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
})

test('keeps the CV layout stable when the font arrives late', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.route('**/*.woff2', async (route) => {
    const response = await route.fetch()
    await new Promise((resolve) => setTimeout(resolve, 450))
    await route.fulfill({ response })
  })
  await page.goto('/de-DE/cv', { waitUntil: 'domcontentloaded' })
  const shifts = await page.evaluate(async () => {
    const entries: PerformanceEntry[] = []
    const observer = new PerformanceObserver((list) => entries.push(...list.getEntries()))
    observer.observe({ type: 'layout-shift', buffered: true })
    await document.fonts.ready
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    entries.push(...observer.takeRecords())
    observer.disconnect()
    return entries.reduce((sum, entry) => {
      const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean }
      return shift.hadRecentInput ? sum : sum + shift.value
    }, 0)
  })
  expect(shifts).toBeLessThan(0.001)
})
