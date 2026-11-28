import { render, screen } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import App from './App.vue'
import { createSiteI18n, followRoute, localeOfPath } from './lib/language'
import { createAppRouter } from './router'

async function renderApp(path = '/en/') {
  const i18n = createSiteI18n(localeOfPath(path))
  const router = createAppRouter(createMemoryHistory())
  followRoute(router, i18n)
  await router.push(path)
  await router.isReady()
  render(App, { global: { plugins: [i18n, router] } })
  return router
}

describe('App', () => {
  it('has a skip link targeting the main landmark', async () => {
    await renderApp()

    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
  })

  it('carries the header and the footer around whichever page the router resolves', async () => {
    await renderApp()

    expect(screen.getByRole('banner')).toBeVisible()
    expect(screen.getByRole('contentinfo')).toBeVisible()
  })

  it('renders the home page of a language', async () => {
    await renderApp('/en/')

    expect(screen.getByRole('heading', { level: 1, name: 'Simon Ostendorf' })).toBeVisible()
  })

  it('redirects the root path to the English home page', async () => {
    const router = await renderApp('/')

    expect(router.currentRoute.value.fullPath).toBe('/en/')
    expect(screen.getByRole('heading', { level: 1, name: 'Simon Ostendorf' })).toBeVisible()
  })

  it('renders the 404 page for a path the route table does not know', async () => {
    await renderApp('/en/this-page-does-not-exist/')

    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  })

  it('renders the 404 page in German under the German prefix', async () => {
    await renderApp('/de/this-page-does-not-exist/')

    expect(screen.getByRole('heading', { level: 1, name: 'Seite nicht gefunden' })).toBeVisible()
  })
})
