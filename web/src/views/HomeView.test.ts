import { render, screen } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'

import { createSiteI18n } from '../lib/language'
import HomeView from './HomeView.vue'

describe('HomeView', () => {
  it('renders the one placeholder page with its heading', () => {
    render(HomeView, { global: { plugins: [createSiteI18n('en')] } })

    expect(screen.getByRole('heading', { level: 1, name: 'Simon Ostendorf' })).toBeVisible()
    expect(screen.getByText(/DevOps & Cloud Engineer at/)).toBeVisible()
  })

  it('renders the German text under the German prefix', () => {
    render(HomeView, { global: { plugins: [createSiteI18n('de')] } })

    expect(screen.getByText(/DevOps & Cloud Engineer bei/)).toBeVisible()
    expect(screen.getByText(/Bis dahin erreichen Sie mich/)).toBeVisible()
  })

  it('carries the real profile and contact links from the predecessor site', () => {
    render(HomeView, { global: { plugins: [createSiteI18n('en')] } })

    expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/simonostendorf',
    )
    expect(screen.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute(
      'href',
      'https://www.linkedin.com/in/simonostendorf',
    )
    expect(screen.getByRole('link', { name: 'Email' })).toHaveAttribute(
      'href',
      'mailto:simon@ostendorf.dev',
    )
  })
})
