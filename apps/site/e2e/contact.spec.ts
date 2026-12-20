// SPDX-License-Identifier: Apache-2.0

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page, type Route } from '@playwright/test'

// The API is mocked with page.route: the tests run against the build and its file server only. The
// challenge is a fixed vector, so the solver in the browser finds the number 4242.
const challenge = {
  algorithm: 'SHA-256',
  challenge: '7aba44f65b07c73ec9341d6a55222cbbb81ba74fe9cdc999c20aec23d242875c',
  max_number: 5000,
  salt: '00112233445566778899aabb?expires=1790000600&issued=1790000000&',
  signature: '3b1c0f6f4ac8d4e0b1c7d07f4a3f3a0f1a9e4a8d3f5d2c6a9e7b0c1d2e3f4a5b',
}

const locales = [
  {
    code: 'en-US',
    language: 'en',
    title: 'Contact',
    name: 'Name',
    email: 'Email address',
    message: 'Message',
    consent: /^I agree that my name/,
    submit: 'Send message',
    success: 'Thank you. Your message was sent.',
    another: 'Write another message',
    required: 'Please fill in this field.',
    consentRequired: 'Please agree before sending.',
    invalid: 'This is not valid.',
    sendFailed: /Your message may not have been sent/,
    unavailable: 'The contact form is not available.',
    emailLink: 'me@example.com',
    privacy: 'Privacy policy',
  },
  {
    code: 'de-DE',
    language: 'de',
    title: 'Kontakt',
    name: 'Name',
    email: 'E-Mail-Adresse',
    message: 'Nachricht',
    consent: /^Ich willige ein/,
    submit: 'Nachricht senden',
    success: 'Danke. Ihre Nachricht wurde gesendet.',
    another: 'Weitere Nachricht schreiben',
    required: 'Bitte füllen Sie dieses Feld aus.',
    consentRequired: 'Bitte stimmen Sie zu, bevor Sie senden.',
    invalid: 'Das ist nicht gültig.',
    sendFailed: /Ihre Nachricht wurde möglicherweise nicht gesendet/,
    unavailable: 'Das Kontaktformular ist nicht verfügbar.',
    emailLink: 'me@example.com',
    privacy: 'Datenschutzerklärung',
  },
]

const json = (route: Route, status: number, body: object, headers: Record<string, string> = {}) =>
  route.fulfill({
    status,
    contentType: status < 300 ? 'application/json' : 'application/problem+json',
    headers,
    body: JSON.stringify(body),
  })

interface Mock {
  messages: Record<string, unknown>[]
  challenges: number
}

// Mocks both routes. `message` answers the submission: a status and a body.
async function mockApi(
  page: Page,
  message: (route: Route) => Promise<void> = (route) => json(route, 201, { status: 'sent' }),
  challengeAnswer: (route: Route) => Promise<void> = (route) => json(route, 201, challenge),
): Promise<Mock> {
  const mock: Mock = { messages: [], challenges: 0 }
  await page.route('**/api/v1/contact-challenges', (route) => {
    mock.challenges++
    return challengeAnswer(route)
  })
  await page.route('**/api/v1/contact-messages', (route) => {
    mock.messages.push(route.request().postDataJSON() as Record<string, unknown>)
    return message(route)
  })
  return mock
}

for (const locale of locales) {
  test.describe(`contact ${locale.code}`, () => {
    test('sends a message with the proof of work and shows the success text', async ({ page }) => {
      const mock = await mockApi(page)
      await page.goto(`/${locale.code}/contact`)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(locale.title)
      await page.getByLabel(locale.name, { exact: true }).fill('Ada Example')
      await page.getByLabel(locale.email, { exact: true }).fill('ada@example.org')
      await page.getByLabel(locale.message, { exact: true }).fill('Hello, a question about a project.')
      await page.getByRole('checkbox', { name: locale.consent }).click()
      await page.getByRole('button', { name: locale.submit }).click()
      await expect(page.getByRole('status').filter({ hasText: locale.success })).toBeVisible({
        timeout: 20_000,
      })
      expect(mock.messages).toHaveLength(1)
      expect(mock.messages[0]).toMatchObject({
        name: 'Ada Example',
        email: 'ada@example.org',
        consent: true,
        language: locale.language,
        website: '',
        proof: { algorithm: 'SHA-256', number: 4242, salt: challenge.salt, signature: challenge.signature },
      })
      await page.getByRole('button', { name: locale.another }).click()
      await expect(page.getByLabel(locale.name, { exact: true })).toHaveValue('')
    })

    test('shows the missing fields at the fields and sends nothing', async ({ page }) => {
      const mock = await mockApi(page)
      await page.goto(`/${locale.code}/contact`)
      await page.getByRole('button', { name: locale.submit }).click()
      await expect(page.getByText(locale.required)).toHaveCount(3)
      await expect(page.getByText(locale.consentRequired)).toBeVisible()
      await expect(page.getByLabel(locale.name, { exact: true })).toHaveAttribute('aria-invalid', 'true')
      expect(mock.messages).toHaveLength(0)
    })

    test('shows the field error of the API at its field', async ({ page }) => {
      await mockApi(page, (route) =>
        json(route, 422, { type: 'about:blank', title: 'x', status: 422, code: 'validation_failed', fields: { email: 'invalid' } }),
      )
      await page.goto(`/${locale.code}/contact`)
      await page.getByLabel(locale.name, { exact: true }).fill('Ada')
      await page.getByLabel(locale.email, { exact: true }).fill('ada@example')
      await page.getByLabel(locale.message, { exact: true }).fill('Hello')
      await page.getByRole('checkbox', { name: locale.consent }).click()
      await page.getByRole('button', { name: locale.submit }).click()
      await expect(page.getByLabel(locale.email, { exact: true })).toHaveAttribute('aria-invalid', 'true', { timeout: 20_000 })
      await expect(page.getByText(locale.invalid)).toBeVisible()
    })

    test('says that the message may not have been sent when the mail server fails', async ({ page }) => {
      await mockApi(page, (route) =>
        json(route, 502, { type: 'about:blank', title: 'x', status: 502, code: 'send_failed' }),
      )
      await page.goto(`/${locale.code}/contact`)
      await page.getByLabel(locale.name, { exact: true }).fill('Ada')
      await page.getByLabel(locale.email, { exact: true }).fill('ada@example.org')
      await page.getByLabel(locale.message, { exact: true }).fill('Hello')
      await page.getByRole('checkbox', { name: locale.consent }).click()
      await page.getByRole('button', { name: locale.submit }).click()
      await expect(page.getByRole('alert').filter({ hasText: locale.sendFailed })).toBeVisible({
        timeout: 20_000,
      })
    })

    test('offers the email link when the form is not set up', async ({ page }) => {
      await mockApi(
        page,
        undefined,
        (route) => json(route, 503, { type: 'about:blank', title: 'x', status: 503, code: 'not_configured' }),
      )
      await page.goto(`/${locale.code}/contact`)
      await page.getByLabel(locale.name, { exact: true }).focus()
      await expect(page.getByText(locale.unavailable)).toBeVisible()
      await expect(page.getByRole('link', { name: locale.emailLink })).toHaveAttribute(
        'href',
        'mailto:me@example.com',
      )
      await expect(page.getByRole('button', { name: locale.submit })).toHaveCount(0)
    })

    test('links the privacy policy next to the consent box', async ({ page }) => {
      await page.goto(`/${locale.code}/contact`)
      await expect(page.getByRole('link', { name: new RegExp(locale.privacy) })).toHaveAttribute(
        'href',
        'https://legal.example.com/privacy',
      )
    })

    test('does not scroll sideways at the width of a phone', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 })
      await page.goto(`/${locale.code}/contact`)
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
    })

    for (const theme of ['light', 'dark'] as const) {
      test(`has no accessibility finding in the ${theme} theme`, async ({ page }) => {
        await page.addInitScript((value) => window.localStorage.setItem('ui-color-mode', value), theme)
        await page.goto(`/${locale.code}/contact`)
        await expect(page.locator(theme === 'dark' ? 'html.dark' : 'html:not(.dark)')).toHaveCount(1)
        // The errors are on the page too: scan the form with every field error shown.
        await page.getByRole('button', { name: locale.submit }).click()
        await expect(page.getByText(locale.consentRequired)).toBeVisible()
        const result = await new AxeBuilder({ page }).analyze()
        expect(result.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([])
      })
    }
  })
}

test('sends the honeypot as it is, so the server can drop the message', async ({ page }) => {
  const mock = await mockApi(page)
  await page.goto('/en-US/contact')
  await page.getByLabel('Name', { exact: true }).fill('Bot')
  await page.getByLabel('Email address', { exact: true }).fill('bot@example.org')
  await page.getByLabel('Message', { exact: true }).fill('Buy now')
  await page.getByRole('checkbox', { name: /^I agree that my name/ }).click()
  // A person cannot reach the field: it is out of sight and out of the accessibility tree.
  await expect(page.getByRole('textbox', { name: 'Leave this field empty' })).toHaveCount(0)
  await page.locator('input[name="website"]').fill('https://spam.example', { force: true })
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Thank you.' })).toBeVisible({ timeout: 20_000 })
  expect(mock.messages[0]).toMatchObject({ website: 'https://spam.example' })
})

test('links the contact page from the header and the home page', async ({ page }) => {
  await page.goto('/en-US/')
  await expect(page.getByRole('banner').getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '/en-US/contact')
  await expect(page.getByRole('main').getByRole('link', { name: 'Contact form' })).toHaveAttribute(
    'href',
    '/en-US/contact',
  )
  await expect(page.getByRole('main').getByRole('link', { name: 'Email' })).toHaveAttribute('href', 'mailto:me@example.com')
})

test('no request leaves to another origin on the contact page', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin
  const foreign: string[] = []
  page.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith('data:') && !url.startsWith('blob:') && new URL(url).origin !== origin) {
      foreign.push(url)
    }
  })
  await mockApi(page)
  await page.goto('/en-US/contact', { waitUntil: 'networkidle' })
  await page.getByLabel('Name', { exact: true }).focus()
  await page.waitForTimeout(500)
  expect(foreign).toEqual([])
})
