import { render, screen } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import { createSiteI18n, type Locale } from '../lib/language'
import { createAppRouter } from '../router'
import AppHeader from './AppHeader.vue'

async function renderHeader(locale: Locale = 'en', path = `/${locale}/`) {
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  return render(AppHeader, { global: { plugins: [createSiteI18n(locale), router] } })
}

describe('AppHeader', () => {
  it('names the site in the brand link, which leads to the home page of the language', async () => {
    await renderHeader('en')
    expect(screen.getByRole('link', { name: 'Simon Ostendorf' })).toHaveAttribute('href', '/en/')
  })

  it('keeps the visitor in German through the brand link', async () => {
    await renderHeader('de')
    expect(screen.getByRole('link', { name: 'Simon Ostendorf' })).toHaveAttribute('href', '/de/')
  })

  it('marks the home page as the current page in the main navigation', async () => {
    await renderHeader('en')

    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
  })

  it('links the projects in the main navigation and keeps them current on a project page', async () => {
    await renderHeader('de', '/de/projects')
    expect(screen.getByRole('link', { name: 'Projekte' })).toHaveAttribute('href', '/de/projects')
    expect(screen.getByRole('link', { name: 'Projekte' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Startseite' })).not.toHaveAttribute('aria-current')
  })

  it('links the skills in the main navigation and marks them current on their page', async () => {
    await renderHeader('de', '/de/skills')
    expect(screen.getByRole('link', { name: 'Fähigkeiten' })).toHaveAttribute('href', '/de/skills')
    expect(screen.getByRole('link', { name: 'Fähigkeiten' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('link', { name: 'Projekte' })).not.toHaveAttribute('aria-current')
  })

  it('links the contact page in the main navigation and marks it current on its page', async () => {
    await renderHeader('de', '/de/contact')
    expect(screen.getByRole('link', { name: 'Kontakt' })).toHaveAttribute('href', '/de/contact')
    expect(screen.getByRole('link', { name: 'Kontakt' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Fähigkeiten' })).not.toHaveAttribute('aria-current')
  })

  it('links the contact page in English from the home page', async () => {
    await renderHeader('en')
    expect(screen.getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '/en/contact')
    expect(screen.getByRole('link', { name: 'Contact' })).not.toHaveAttribute('aria-current')
  })

  it('keeps the project in the link to the other language', async () => {
    await renderHeader('en', '/en/project?id=cv')

    const links = [...screen.getByRole('banner').querySelectorAll('a')].map((a) =>
      a.getAttribute('href'),
    )
    expect(links).toContain('/de/project?id=cv')
    expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute('aria-current', 'page')
  })

  it('carries the theme switch', async () => {
    await renderHeader('en')

    expect(screen.getAllByRole('button').length).toBeGreaterThan(0)
  })

  it('links the same page in the other language only', async () => {
    await renderHeader('en', '/en/imprint')

    const links = [...screen.getByRole('banner').querySelectorAll('a')].map((a) =>
      a.getAttribute('href'),
    )
    expect(links).toContain('/de/imprint')
    expect(links).not.toContain('/en/imprint')
  })

  it('links the language home page from the home page', async () => {
    await renderHeader('de')

    const links = [...screen.getByRole('banner').querySelectorAll('a')].map((a) =>
      a.getAttribute('href'),
    )
    expect(links).toContain('/en/')
  })
})
