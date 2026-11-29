import { render, screen, waitFor } from '@testing-library/vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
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
import ProjectView from './ProjectView.vue'

const SHELL_TITLE = 'Prerendered shell title'
const SHELL_DESCRIPTION = 'Prerendered shell description'
const SHELL_URL = 'https://ostendorf.dev/en/project'
const SHELL_ALTERNATES = {
  de: 'https://ostendorf.dev/de/project',
  en: 'https://ostendorf.dev/en/project',
  // govue's own default language, as hreflangLinks writes it into the prerender.
  'x-default': 'https://ostendorf.dev/de/project',
}

beforeEach(() => {
  document.head.innerHTML = `<meta name="description" content="${SHELL_DESCRIPTION}">
    <link rel="canonical" href="${SHELL_URL}">
    <link rel="alternate" hreflang="de" href="${SHELL_ALTERNATES.de}">
    <link rel="alternate" hreflang="en" href="${SHELL_ALTERNATES.en}">
    <link rel="alternate" hreflang="x-default" href="${SHELL_ALTERNATES['x-default']}">
    <meta property="og:url" content="${SHELL_URL}">`
  document.title = SHELL_TITLE
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function renderAt(path: string, locale: Locale = 'en') {
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  const rendered = render(ProjectView, { global: { plugins: [createSiteI18n(locale), router] } })
  return { ...rendered, router }
}

const renderProject = (id: string, locale: Locale = 'en') =>
  renderAt(`/${locale}/project?id=${id}`, locale)

const description = () =>
  document.head.querySelector<HTMLMetaElement>('meta[name="description"]')?.content

/** urlTags is what the head says about the page's own URL: the canonical
 *  link, the alternates by language and og:url. */
function urlTags() {
  const alternates: Record<string, string | null> = {}
  document.head.querySelectorAll<HTMLLinkElement>('link[rel="alternate"]').forEach((link) => {
    alternates[link.hreflang] = link.getAttribute('href')
  })
  return {
    canonical: document.head.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    alternates,
    ogUrl: document.head.querySelector('meta[property="og:url"]')?.getAttribute('content'),
  }
}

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

  it('renders a bare project without a facts list and without an empty box', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    const { container } = await renderProject('bare')

    await screen.findByRole('heading', { level: 1, name: 'bare' })
    expect(document.querySelector('dl')).toBeNull()
    // The facts of a bare project would be an empty flex item in the page
    // column, which doubles the gap between the back link and the repository
    // link.
    expect(emptyElements(container)).toEqual([])
    expect(screen.getByRole('link', { name: 'Repository on GitHub' })).toBeVisible()
  })

  it('says so for an id the document does not have', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    const { router } = await renderProject('nope')

    expect(await screen.findByText('This project does not exist.')).toBeVisible()
    expect(document.title).toBe('Project – Simon Ostendorf')
    expect(urlTags().canonical).toBe(SHELL_URL)
    expect(router.currentRoute.value.name).toBe('project')
  })

  it('points the canonical, the alternates and og:url at the project once it is known', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderProject('cv')

    await waitFor(() => expect(urlTags().canonical).toBe(`${SHELL_URL}?id=cv`))
    expect(urlTags()).toEqual({
      canonical: `${SHELL_URL}?id=cv`,
      alternates: {
        de: `${SHELL_ALTERNATES.de}?id=cv`,
        en: `${SHELL_ALTERNATES.en}?id=cv`,
        'x-default': `${SHELL_ALTERNATES['x-default']}?id=cv`,
      },
      ogUrl: `${SHELL_URL}?id=cv`,
    })
  })

  it('puts the shell URLs back when the page goes', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    const { unmount } = await renderProject('cv')
    await waitFor(() => expect(urlTags().canonical).toBe(`${SHELL_URL}?id=cv`))

    unmount()

    expect(urlTags()).toEqual({
      canonical: SHELL_URL,
      alternates: SHELL_ALTERNATES,
      ogUrl: SHELL_URL,
    })
  })

  it('builds the URLs from the route when the head holds those of the previous page', async () => {
    // A client side navigation from /en/projects leaves its URLs in the head.
    const projects = 'https://ostendorf.dev/en/projects'
    document.head.innerHTML = `<meta name="description" content="${SHELL_DESCRIPTION}">
      <link rel="canonical" href="${projects}">
      <link rel="alternate" hreflang="de" href="https://ostendorf.dev/de/projects">
      <link rel="alternate" hreflang="en" href="${projects}">
      <link rel="alternate" hreflang="x-default" href="${projects}">
      <meta property="og:url" content="${projects}">`
    stubFetch(() => jsonResponse(cvDocument()))
    const { unmount } = await renderProject('cv')

    await waitFor(() => expect(urlTags().canonical).toBe(`${SHELL_URL}?id=cv`))
    expect(urlTags().alternates.de).toBe(`${SHELL_ALTERNATES.de}?id=cv`)
    expect(urlTags().alternates.en).toBe(`${SHELL_ALTERNATES.en}?id=cv`)
    expect(urlTags().ogUrl).toBe(`${SHELL_URL}?id=cv`)

    unmount()

    expect(urlTags().canonical).toBe(projects)
    expect(urlTags().ogUrl).toBe(projects)
  })

  it('names the shell URL of the route while the document is still loading', async () => {
    document.head.querySelector('link[rel="canonical"]')?.setAttribute('href', 'https://x.test/')
    stubFetch(() => new Promise<Response>(() => {}))
    await renderProject('cv')

    await waitFor(() => expect(urlTags().canonical).toBe(SHELL_URL))
  })

  it('keeps the shell URLs while the document is loading and when it is unavailable', async () => {
    stubFetch(unavailableResponse)
    await renderProject('cv')

    expect(urlTags().canonical).toBe(SHELL_URL)
    await screen.findByText('Not available right now')
    expect(urlTags()).toEqual({
      canonical: SHELL_URL,
      alternates: SHELL_ALTERNATES,
      ogUrl: SHELL_URL,
    })
  })

  describe('without an id', () => {
    async function ssr(path: string) {
      const router = createAppRouter(createMemoryHistory())
      await router.push(path)
      await router.isReady()
      const replace = vi.spyOn(router, 'replace')
      const app = createSSRApp(ProjectView)
      app.use(createSiteI18n('en'))
      app.use(router)
      return { html: await renderToString(app), replace, router }
    }

    it('is still prerendered as the shell, and does not redirect before mount', async () => {
      const bare = await ssr('/en/project')

      expect(bare.html).toContain('<h1')
      expect(bare.html).toContain('Project')
      expect(bare.html).not.toContain('This project does not exist.')
      expect(bare.replace).not.toHaveBeenCalled()
      expect(bare.router.currentRoute.value.name).toBe('project')
      // The markup the client hydrates against is the same with or without an
      // id, so the redirect cannot be what changes it.
      expect((await ssr('/en/project?id=cv')).html).toBe(bare.html)
    })

    it('replaces the route with the index after mount', async () => {
      stubFetch(() => jsonResponse(cvDocument()))
      const { router } = await renderAt('/en/project')

      await waitFor(() => expect(router.currentRoute.value.name).toBe('projects'))
      expect(router.currentRoute.value.fullPath).toBe('/en/projects')
    })

    it('redirects within the language of the page', async () => {
      stubFetch(() => jsonResponse(cvDocument('de')))
      const { router } = await renderAt('/de/project?id=', 'de')

      await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/de/projects'))
    })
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
    stubXhr()
    const { container } = await renderProject('cv', 'de')
    await screen.findByRole('heading', { level: 1, name: 'cv' })

    // No image, no srcset and no XMLHttpRequest: fetch is not the only way
    // a page reaches another origin.
    expect(container.querySelector('[src],[srcset]')).toBeNull()
    expect(fake).toHaveBeenCalledTimes(1)
    const url = requestedUrl(fake)
    expect(url.origin).toBe(window.location.origin)
    expect(url.pathname).toBe('/api/cv/de')
  })
})
