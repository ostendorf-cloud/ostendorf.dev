import { render, screen, waitFor } from '@testing-library/vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import {
  cvDocument,
  jsonResponse,
  requestedUrl,
  stubFetch,
  unavailableResponse,
} from '../lib/cv.fixture'
import { createSiteI18n, type Locale } from '../lib/language'
import { createAppRouter } from '../router'
import ProjectView from './ProjectView.vue'

const SHELL_TITLE = 'Prerendered shell title'
const SHELL_DESCRIPTION = 'Prerendered shell description'

beforeEach(() => {
  document.head.innerHTML = `<meta name="description" content="${SHELL_DESCRIPTION}">`
  document.title = SHELL_TITLE
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function renderProject(id: string, locale: Locale = 'en') {
  const router = createAppRouter(createMemoryHistory())
  await router.push(`/${locale}/project?id=${id}`)
  await router.isReady()
  return render(ProjectView, { global: { plugins: [createSiteI18n(locale), router] } })
}

const description = () =>
  document.head.querySelector<HTMLMetaElement>('meta[name="description"]')?.content

describe('ProjectView', () => {
  it('shows the project named by the query with its own title and description', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderProject('cv')

    expect(await screen.findByRole('heading', { level: 1, name: 'cv' })).toBeVisible()
    expect(screen.getByText('The cv service.', { selector: 'p' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'v1.2.0' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Repository on GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/ostendorf-cloud/cv',
    )
    await waitFor(() => expect(document.title).toBe('cv – Simon Ostendorf'))
    expect(description()).toBe('The cv service.')
  })

  it('falls back to the generic description for a project with none', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderProject('bare')

    await screen.findByRole('heading', { level: 1, name: 'bare' })
    await waitFor(() => expect(document.title).toBe('bare – Simon Ostendorf'))
    expect(description()).toBe(
      'A project of Simon Ostendorf, with its languages and latest release.',
    )
  })

  it('renders a bare project without a facts list', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderProject('bare')

    await screen.findByRole('heading', { level: 1, name: 'bare' })
    expect(document.querySelector('dl')).toBeNull()
  })

  it('says so for an id the document does not have', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderProject('nope')

    expect(await screen.findByText('This project does not exist.')).toBeVisible()
    expect(document.title).toBe('Project – Simon Ostendorf')
  })

  it('links back to the index of the language', async () => {
    stubFetch(() => jsonResponse(cvDocument('de')))
    await renderProject('cv', 'de')

    expect(await screen.findByRole('link', { name: 'Alle Projekte' })).toHaveAttribute(
      'href',
      '/de/projects',
    )
  })

  it('puts the shell title and description back when the page goes', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    const { unmount } = await renderProject('cv')
    await waitFor(() => expect(document.title).toBe('cv – Simon Ostendorf'))

    unmount()

    expect(document.title).toBe(SHELL_TITLE)
    expect(description()).toBe(SHELL_DESCRIPTION)
  })

  it('shows a neutral placeholder on a 503 and keeps the generic heading', async () => {
    stubFetch(unavailableResponse)
    await renderProject('cv')

    expect(await screen.findByText('Not available right now')).toBeVisible()
    expect(screen.getByRole('heading', { level: 1, name: 'Project' })).toBeVisible()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows the placeholder on a network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    )
    await renderProject('cv', 'de')

    expect(await screen.findByText('Gerade nicht verfügbar')).toBeVisible()
  })

  it('makes one request, to the same origin /api/cv/{lang}, and no other', async () => {
    const fake = stubFetch(() => jsonResponse(cvDocument('de')))
    await renderProject('cv', 'de')
    await screen.findByRole('heading', { level: 1, name: 'cv' })

    expect(fake).toHaveBeenCalledTimes(1)
    const url = requestedUrl(fake)
    expect(url.origin).toBe(window.location.origin)
    expect(url.pathname).toBe('/api/cv/de')
  })
})
