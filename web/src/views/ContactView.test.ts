import userEvent from '@testing-library/user-event'
import { render, screen, waitFor } from '@testing-library/vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import { createSiteI18n, type Locale } from '../lib/language'
import { descriptions, titles } from '../lib/seo'
import { createAppRouter } from '../router'
import ContactView from './ContactView.vue'

beforeEach(() => {
  document.head.innerHTML = '<meta name="description" content="Shell description">'
  document.title = 'Shell title'
})

afterEach(() => {
  vi.restoreAllMocks()
})

/** stubFetch records every request and answers each with a refused challenge,
 *  so nothing is solved and nothing is sent. */
function stubFetch() {
  const calls: { url: string; init: RequestInit | undefined }[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    calls.push({ url: input instanceof Request ? input.url : String(input), init })
    return Promise.resolve(
      new Response(JSON.stringify({ code: 'not_configured' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
  })
  return calls
}

async function renderContact(locale: Locale = 'en') {
  const router = createAppRouter(createMemoryHistory())
  await router.push(`/${locale}/contact`)
  await router.isReady()
  return render(ContactView, { global: { plugins: [createSiteI18n(locale), router] } })
}

describe('ContactView', () => {
  it('shows the page heading and the form under its own heading', async () => {
    await renderContact('en')

    expect(screen.getByRole('heading', { level: 1, name: 'Contact' })).toBeVisible()
    expect(screen.getByRole('heading', { level: 2, name: 'Send a message' })).toBeVisible()
    expect(screen.getByLabelText(/^Name/)).toBeVisible()
    expect(screen.getByLabelText(/^Email address/)).toBeVisible()
    expect(screen.getByLabelText(/^Message/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Send message' })).toBeVisible()
  })

  it('speaks formal German under the German prefix', async () => {
    await renderContact('de')

    expect(screen.getByRole('heading', { level: 1, name: 'Kontakt' })).toBeVisible()
    expect(screen.getByRole('heading', { level: 2, name: 'Nachricht senden' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Nachricht senden' })).toBeVisible()
    expect(screen.getByText(/Schreiben Sie mir/)).toBeVisible()
  })

  it.each([
    ['en', /I agree that my name, email address and message are used/],
    ['de', /Ich willige ein, dass mein Name, meine E-Mail-Adresse und meine Nachricht/],
  ] as const)(
    'asks for consent in %s and links the privacy page of the language',
    async (locale, consent) => {
      await renderContact(locale)

      expect(screen.getByRole('checkbox', { name: consent })).not.toBeChecked()
      const link = screen.getByRole('link', {
        name: locale === 'de' ? 'Datenschutzerklärung' : 'Privacy policy',
      })
      expect(link).toHaveAttribute('href', `/${locale}/privacy`)
    },
  )

  it('refuses to send without the consent and sends nothing', async () => {
    const calls = stubFetch()
    const user = userEvent.setup()
    await renderContact('en')

    await user.type(screen.getByLabelText(/^Name/), 'Alice Example')
    await user.type(screen.getByLabelText(/^Email address/), 'alice@example.org')
    await user.type(screen.getByLabelText(/^Message/), 'Hello from a test.')
    await user.click(screen.getByRole('button', { name: 'Send message' }))

    expect(await screen.findByText('Please agree before sending.')).toBeVisible()
    expect(calls.filter((call) => call.url.endsWith('/contact'))).toEqual([])
  })

  it('fetches the challenge from the own origin and omits credentials', async () => {
    const calls = stubFetch()
    const user = userEvent.setup()
    await renderContact('en')

    await user.click(screen.getByLabelText(/^Name/))

    await waitFor(() => expect(calls.length).toBeGreaterThan(0))
    expect(calls[0]?.url).toMatch(/\/api\/v1\/contact\/challenge$/)
    expect(calls[0]?.url.startsWith('/') || calls[0]?.url.startsWith(window.location.origin)).toBe(
      true,
    )
    expect(calls[0]?.init?.credentials).toBe('omit')
  })

  it('makes no request to another origin and links no third party', async () => {
    const calls = stubFetch()
    const user = userEvent.setup()
    const { container } = await renderContact('en')
    await user.click(screen.getByLabelText(/^Name/))
    await waitFor(() => expect(calls.length).toBeGreaterThan(0))

    for (const call of calls) {
      const url = new URL(call.url, window.location.origin)
      expect(url.origin).toBe(window.location.origin)
    }
    const external = [...container.querySelectorAll('[href], [src], [action]')].filter((el) =>
      /^(https?:)?\/\//.test(
        el.getAttribute('href') ?? el.getAttribute('src') ?? el.getAttribute('action') ?? '',
      ),
    )
    expect(external).toEqual([])
  })

  it.each(['en', 'de'] as const)(
    'sets the title and description of the page in %s',
    async (locale) => {
      await renderContact(locale)

      await waitFor(() =>
        expect(document.title).toBe(`${titles[locale].contact} – Simon Ostendorf`),
      )
      expect(
        document.head.querySelector<HTMLMetaElement>('meta[name="description"]')?.content,
      ).toBe(descriptions[locale].contact)
    },
  )
})
