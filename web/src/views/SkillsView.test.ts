import { render, screen, waitFor, within } from '@testing-library/vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory } from 'vue-router'

import {
  cvDocument,
  jsonResponse,
  requestedUrl,
  stubFetch,
  stubXhr,
  unavailableResponse,
} from '../lib/cv.fixture'
import { createSiteI18n, type Locale } from '../lib/language'
import { descriptions, titles } from '../lib/seo'
import { createAppRouter } from '../router'
import SkillsView from './SkillsView.vue'

beforeEach(() => {
  document.head.innerHTML = '<meta name="description" content="Shell description">'
  document.title = 'Shell title'
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function renderSkills(locale: Locale = 'en') {
  const router = createAppRouter(createMemoryHistory())
  await router.push(`/${locale}/skills`)
  await router.isReady()
  return render(SkillsView, { global: { plugins: [createSiteI18n(locale), router] } })
}

/** sectionOf is the section headed name, once it is rendered. */
async function sectionOf(name: string): Promise<HTMLElement> {
  const section = (await screen.findByRole('heading', { name })).closest('section')
  if (!section) {
    throw new Error(`no section for ${name}`)
  }
  return section
}

/** itemOf is the list item of the skill named name inside section. */
function itemOf(section: HTMLElement, name: string): HTMLElement {
  const item = within(section).getByText(name, { selector: 'span' }).closest('li')
  if (!item) {
    throw new Error(`no item for ${name}`)
  }
  return item
}

describe('SkillsView', () => {
  it('groups the skills under their categories in the order of the document', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderSkills()

    await screen.findByRole('heading', { name: 'Programming' })
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent?.trim())
    // "Unused" has no skill and shows no heading. "Lost" names a category the
    // document does not list and comes last. Tools follow the skills.
    expect(headings).toEqual(['Programming', 'Platforms', 'Other', 'Tools'])
  })

  it('shows the level in words, highest first within a category, with no bar or number', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderSkills()

    const section = await sectionOf('Programming')
    const names = within(section)
      .getAllByRole('listitem')
      .filter((li) => li.closest('ul')?.parentElement === section)
      .map((li) => li.querySelector('span')?.textContent)
    expect(names).toEqual(['Go', 'Bash', 'Rust'])

    expect(within(itemOf(section, 'Go')).getByText('Proficient')).toBeVisible()
    expect(within(itemOf(section, 'Bash')).getByText('Working knowledge')).toBeVisible()
    expect(within(itemOf(section, 'Rust')).getByText('Familiar')).toBeVisible()
    expect(
      section.querySelector('progress, meter, [role="progressbar"], [role="meter"]'),
    ).toBeNull()
    expect(section.textContent).not.toMatch(/\d\s*%/)
  })

  it('shows no level for a level it does not know', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderSkills()

    const item = itemOf(await sectionOf('Platforms'), 'Odd level')
    expect(item.textContent?.trim()).toBe('Odd level')
  })

  it('links the evidence to the project page it names', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderSkills()

    const item = itemOf(await sectionOf('Programming'), 'Go')
    expect(within(item).getByText('Evidence')).toBeVisible()
    const link = within(item).getByRole('link', { name: 'cv' })
    expect(link).toHaveAttribute('href', '/en/project?id=cv')
    // The same project named twice is one link.
    expect(within(item).getAllByRole('link')).toHaveLength(1)
  })

  it('names a project the document does not list, without a link', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderSkills()

    const item = itemOf(await sectionOf('Programming'), 'Go')
    expect(within(item).getByText('ghost')).toBeVisible()
    expect(within(item).queryByRole('link', { name: 'ghost' })).toBeNull()
  })

  it('shows the certificate evidence with name and issuer, once each, without a link', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderSkills()

    const item = itemOf(await sectionOf('Programming'), 'Go')
    const entry = within(item).getByText('Terraform Associate').closest('li')
    expect(entry?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Terraform Associate · HashiCorp')
    expect(within(item).getAllByText('CKA')).toHaveLength(1)
    expect(within(item).getAllByRole('link')).toHaveLength(1)
  })

  it('marks an expired certificate and no other', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderSkills()

    const item = itemOf(await sectionOf('Programming'), 'Go')
    const expired = within(item).getByText('CKA').closest('li')
    expect(expired?.textContent?.replace(/\s+/g, ' ').trim()).toBe('CKA · CNCF (expired)')
    // One with a future valid_until and one with none carry no mark.
    expect(within(item).getAllByText('(expired)', { exact: false })).toHaveLength(1)
    const noExpiry = within(item).getByText('Solutions Architect').closest('li')
    expect(noExpiry?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Solutions Architect · AWS')
  })

  it('leaves out a certificate the document does not list', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderSkills()

    const item = itemOf(await sectionOf('Programming'), 'Go')
    expect(within(item).queryByText('some-cert')).toBeNull()
  })

  it('shows the evidence line for a skill with certificate evidence only', async () => {
    const doc = cvDocument()
    doc.skills[0].evidence = [{ type: 'certificate', ref: 'aws' }]
    stubFetch(() => jsonResponse(doc))
    await renderSkills()

    const item = itemOf(await sectionOf('Programming'), 'Bash')
    expect(within(item).getByText('Evidence')).toBeVisible()
    expect(within(item).getByText('Solutions Architect')).toBeVisible()
  })

  it('shows no evidence line for experience evidence or a certificate the document lacks', async () => {
    const doc = cvDocument()
    doc.skills[0].evidence = [
      { type: 'experience', ref: 'some-job' },
      { type: 'certificate', ref: 'some-cert' },
    ]
    stubFetch(() => jsonResponse(doc))
    await renderSkills()

    const item = itemOf(await sectionOf('Programming'), 'Bash')
    expect(within(item).queryByText('Evidence')).toBeNull()
    expect(item.querySelector('ul, a')).toBeNull()
  })

  it('marks an expired certificate in German', async () => {
    stubFetch(() => jsonResponse(cvDocument('de')))
    await renderSkills('de')

    const item = itemOf(await sectionOf('Programming'), 'Go')
    const expired = within(item).getByText('CKA').closest('li')
    expect(expired?.textContent?.replace(/\s+/g, ' ').trim()).toBe('CKA · CNCF (abgelaufen)')
  })

  it('links within the language of the page', async () => {
    stubFetch(() => jsonResponse(cvDocument('de')))
    await renderSkills('de')

    const item = itemOf(await sectionOf('Programming'), 'Go')
    expect(within(item).getByText('Belege')).toBeVisible()
    expect(within(item).getByRole('link', { name: 'cv' })).toHaveAttribute(
      'href',
      '/de/project?id=cv',
    )
  })

  it('renders a skill without evidence with no evidence line, for an empty list and for null', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderSkills()

    const section = await sectionOf('Programming')
    for (const name of ['Bash', 'Rust']) {
      const item = itemOf(section, name)
      expect(within(item).queryByText('Evidence')).toBeNull()
      expect(item.querySelector('ul, a')).toBeNull()
    }
  })

  it('shows the tools under their groups in the order of cvd, and leaves out an empty description', async () => {
    stubFetch(() => jsonResponse(cvDocument()))
    await renderSkills()

    const tools = await sectionOf('Tools')
    const groups = within(tools)
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent?.trim())
    expect(groups).toEqual(['Workstation', 'Command line tools', 'Other'])

    const commandLine = await sectionOf('Command line tools')
    expect(within(commandLine).getByText(/Terminal sessions\./)).toBeVisible()
    const neovim = within(commandLine).getByText('Neovim').closest('li')
    expect(neovim?.textContent?.trim()).toBe('Neovim')
  })

  it('leaves out the tools heading when there are no tools', async () => {
    stubFetch(() => jsonResponse({ ...cvDocument(), tools: [] }))
    await renderSkills()

    await screen.findByRole('heading', { name: 'Programming' })
    expect(screen.queryByRole('heading', { name: 'Tools' })).toBeNull()
  })

  it('answers in German under the German prefix', async () => {
    stubFetch(() => jsonResponse(cvDocument('de')))
    await renderSkills('de')

    expect(
      screen.getByRole('heading', { level: 1, name: 'Fähigkeiten und Werkzeuge' }),
    ).toBeVisible()
    const item = itemOf(await sectionOf('Programming'), 'Go')
    expect(within(item).getByText('Sehr gute Kenntnisse')).toBeVisible()
    expect(await screen.findByRole('heading', { name: 'Werkzeuge' })).toBeVisible()
  })

  it('shows an empty state for a document with no skill and no tool', async () => {
    stubFetch(() => jsonResponse({ ...cvDocument(), skills: [], tools: [] }))
    await renderSkills()

    expect(await screen.findByText('There are no skills to show yet.')).toBeVisible()
  })

  it('shows a neutral placeholder on a 503', async () => {
    stubFetch(unavailableResponse)
    await renderSkills()

    expect(await screen.findByText('Not available right now')).toBeVisible()
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows the same placeholder when cvd is not configured', async () => {
    stubFetch(() => jsonResponse({ error: { code: 'not_configured', message: 'no' } }, 503))
    await renderSkills()

    expect(await screen.findByText('Not available right now')).toBeVisible()
  })

  it('shows the same placeholder on a network failure, in German too', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    )
    await renderSkills('de')

    expect(await screen.findByText('Gerade nicht verfügbar')).toBeVisible()
  })

  it('makes one request, to the same origin /api/cv/{lang}, and no other', async () => {
    const fake = stubFetch(() => jsonResponse(cvDocument()))
    stubXhr()
    const { container } = await renderSkills()
    await screen.findByRole('heading', { name: 'Programming' })

    // No image, no srcset and no XMLHttpRequest: fetch is not the only way
    // a page reaches another origin.
    expect(container.querySelector('[src],[srcset]')).toBeNull()
    expect(fake).toHaveBeenCalledTimes(1)
    const url = requestedUrl(fake)
    expect(url.origin).toBe(window.location.origin)
    expect(url.pathname).toBe('/api/cv/en')
  })

  it.each(['en', 'de'] as const)('carries its own title and description in %s', async (locale) => {
    stubFetch(() => jsonResponse(cvDocument(locale)))
    await renderSkills(locale)

    await waitFor(() => expect(document.title).toBe(`${titles[locale].skills} – Simon Ostendorf`))
    expect(document.head.querySelector<HTMLMetaElement>('meta[name="description"]')?.content).toBe(
      descriptions[locale].skills,
    )
  })

  it('is prerendered as the shell: the loading state, no request', async () => {
    const fake = stubFetch(() => jsonResponse(cvDocument()))
    const router = createAppRouter(createMemoryHistory())
    await router.push('/en/skills')
    await router.isReady()
    const app = createSSRApp(SkillsView)
    app.use(createSiteI18n('en'))
    app.use(router)

    const html = await renderToString(app)

    expect(fake).not.toHaveBeenCalled()
    expect(html).toContain('Skills and tools')
    expect(html).toContain('aria-busy="true"')
  })
})
