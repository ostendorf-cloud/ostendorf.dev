import { render, screen, within } from '@testing-library/vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import {
  cvDocument,
  emptyElements,
  jsonResponse,
  requestedUrl,
  stubFetch,
  stubXhr,
  unavailableResponse,
} from '../lib/cv.fixture'
import { createSiteI18n, type Locale } from '../lib/language'
import { createAppRouter } from '../router'
import ProjectsView from './ProjectsView.vue'

afterEach(() => {
  vi.unstubAllGlobals()
})

async function renderIndex(locale: Locale = 'en') {
  const router = createAppRouter(createMemoryHistory())
  await router.push(`/${locale}/projects`)
  await router.isReady()
  return render(ProjectsView, { global: { plugins: [createSiteI18n(locale), router] } })
}

/** cardOf is the article of the project headed name, once it is rendered. */
async function cardOf(name: string): Promise<HTMLElement> {
  const card = (await screen.findByRole('heading', { name })).closest('article')
  if (!card) {
    throw new Error(`no card for ${name}`)
  }
  return card
}

describe('ProjectsView', () => {
  it('lists every project in the order of the document', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderIndex()

    const items = await screen.findAllByRole('listitem')
    const names = items.map((item) => within(item).getByRole('heading').textContent)
    expect(names).toEqual(['cv', 'bare', 'langs'])
  })

  it('shows description, language mix and latest release of a full project', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderIndex()

    const card = await cardOf('cv')
    expect(within(card).getByText('The cv service.')).toBeVisible()
    expect(within(card).getByText(/Go 75/)).toBeVisible()
    expect(within(card).getByText(/Shell 25/)).toBeVisible()
    expect(within(card).getByText(/Makefile <1/)).toBeVisible()
    expect(within(card).getByRole('link', { name: 'v1.2.0' })).toHaveAttribute(
      'href',
      'https://github.com/ostendorf-cloud/cv/releases/tag/v1.2.0',
    )
    expect(within(card).getByText(/Nov 12, 2026/)).toBeVisible()
  })

  it('renders a project without release, description or languages with no gap and no dash', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderIndex()

    const card = await cardOf('bare')
    expect(within(card).queryByText('Languages')).toBeNull()
    expect(within(card).queryByText('Latest release')).toBeNull()
    expect(card.querySelector('dl')).toBeNull()
    expect(card.querySelector('p')).toBeNull()
    expect(card.textContent).not.toMatch(/[-–—]/)
    // The body holds the details link and nothing else: no empty box between
    // the title and the link, and no footer under it.
    expect(emptyElements(card)).toEqual([])
    expect(within(card).getByRole('link', { name: 'Details: bare' })).toBeVisible()
    expect(card.querySelector('.border-t')).toBeNull()
  })

  it('leaves out the release of a project that has languages only', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderIndex()

    const card = await cardOf('langs')
    expect(within(card).getByText('Languages')).toBeVisible()
    expect(within(card).queryByText('Latest release')).toBeNull()
  })

  it('links each project to its own page, by the id', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderIndex()

    const link = await screen.findByRole('link', { name: 'Details: cv' })
    expect(link).toHaveAttribute('href', '/en/project?id=cv')
  })

  it('answers in German under the German prefix', async () => {
    stubFetch(() => jsonResponse(cvDocument('de')))
    await renderIndex('de')

    expect(screen.getByRole('heading', { level: 1, name: 'Projekte' })).toBeVisible()
    expect(await screen.findAllByText('Sprachen', { selector: 'dt' })).toHaveLength(2)
    expect(screen.getByText(/12\.11\.2026/)).toBeVisible()
  })

  it('shows a neutral placeholder on a 503', async () => {
    stubFetch(unavailableResponse)
    await renderIndex()

    expect(await screen.findByText('Not available right now')).toBeVisible()
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows the same placeholder on a network failure, in German too', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    )
    await renderIndex('de')

    expect(await screen.findByText('Gerade nicht verfügbar')).toBeVisible()
  })

  it('shows an empty state for a document with no project', async () => {
    stubFetch(() => jsonResponse({ ...cvDocument(), projects: [] }))
    await renderIndex()

    expect(await screen.findByText('There are no projects to show yet.')).toBeVisible()
  })

  it('makes one request, to the same origin /api/cv/{lang}, and no other', async () => {
    const fake = stubFetch(() => jsonResponse(cvDocument()))
    stubXhr()
    const { container } = await renderIndex()
    await screen.findAllByRole('listitem')

    // No image, no srcset and no XMLHttpRequest: fetch is not the only way
    // a page reaches another origin.
    expect(container.querySelector('[src],[srcset]')).toBeNull()
    expect(fake).toHaveBeenCalledTimes(1)
    const url = requestedUrl(fake)
    expect(url.origin).toBe(window.location.origin)
    expect(url.pathname).toBe('/api/cv/en')
  })
})
