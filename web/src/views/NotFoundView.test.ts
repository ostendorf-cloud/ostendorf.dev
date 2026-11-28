import { render, screen } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import { createSiteI18n, type Locale } from '../lib/language'
import { createAppRouter } from '../router'
import NotFoundView from './NotFoundView.vue'

async function renderAt(locale: Locale) {
  const router = createAppRouter(createMemoryHistory())
  await router.push(`/${locale}/this-page-does-not-exist/`)
  await router.isReady()

  render(NotFoundView, { global: { plugins: [createSiteI18n(locale), router] } })
}

describe('NotFoundView', () => {
  it('names the page as not found', async () => {
    await renderAt('en')

    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  })

  it('links back to the home page of the language', async () => {
    await renderAt('en')

    expect(screen.getByRole('link', { name: 'Back to the home page' })).toHaveAttribute(
      'href',
      '/en/',
    )
  })

  it('answers in German under the German prefix', async () => {
    await renderAt('de')

    expect(screen.getByRole('heading', { level: 1, name: 'Seite nicht gefunden' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Zurück zur Startseite' })).toHaveAttribute(
      'href',
      '/de/',
    )
  })
})
