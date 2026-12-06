import { render, screen } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'

import { createSiteI18n } from '../lib/language'
import { operatorKey } from '../legal/operator'
import { fixtureOperator } from '../legal/operator.fixture'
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
    expect(screen.getByText(/Sie erreichen mich auch über die Links unten/)).toBeVisible()
  })

  it('no longer says the contact form is on its way', () => {
    const { container } = render(HomeView, { global: { plugins: [createSiteI18n('en')] } })

    expect(container.textContent).not.toMatch(/on their way|in the meantime/)
  })

  it('carries the profile links and the email of the operator from the deployment', () => {
    render(HomeView, {
      global: {
        plugins: [createSiteI18n('en')],
        provide: { [operatorKey as symbol]: fixtureOperator },
      },
    })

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
      `mailto:${fixtureOperator.email}`,
    )
    expect(screen.getByText(`— ${fixtureOperator.email}`)).toBeVisible()
  })

  it('leaves the email out without an operator, the prerender included', () => {
    render(HomeView, { global: { plugins: [createSiteI18n('en')] } })

    expect(screen.getByRole('link', { name: 'GitHub' })).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Email' })).toBeNull()
  })
})
