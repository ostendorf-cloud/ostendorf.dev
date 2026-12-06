import { THEME_STORAGE_KEY } from '@ostendorf-cloud/govue'
import { render, screen } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import App from '../App.vue'
import { createSiteI18n } from '../lib/language'
import { operatorKey, phoneHref, storage, type Operator } from '../legal/operator'
import { fixtureOperator as operator, minimalOperator } from '../legal/operator.fixture'
import { createAppRouter } from '../router'

// The texts follow the ostendorf.tech texts, adapted to what this site does. These tests pin
// the structure and the facts the adaptation rests on, so a later edit cannot drop a section
// or bring back one this site has no basis for. web/AGENTS.md, "The legal texts follow
// ostendorf.tech", lists what is dropped and what is rewritten.

type Locale = 'de' | 'en'
type Page = 'imprint' | 'privacy'

/** renderAt renders the app at path as the server's page would start it: with the operator
 *  the tag carried, the full fixture unless a test passes another or null for none. */
async function renderAt(path: string, locale: Locale, op: Operator | null = operator) {
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  return render(App, {
    global: { plugins: [createSiteI18n(locale), router], provide: { [operatorKey as symbol]: op } },
  })
}

const squash = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim()

/** The text of one legal page, whitespace collapsed. */
async function textOf(page: Page, locale: Locale, op: Operator | null = operator): Promise<string> {
  const { container, unmount } = await renderAt(`/${locale}/${page}`, locale, op)
  const text = squash(container.textContent)
  unmount()
  return text
}

/** The headings below the h1, in document order, inside the page body. */
async function headingsOf(page: Page, locale: Locale): Promise<string[]> {
  const { container, unmount } = await renderAt(`/${locale}/${page}`, locale)
  const main = container.querySelector('main')
  const headings = [...(main?.querySelectorAll('h2, h3, h4') ?? [])].map((h) =>
    squash(h.textContent),
  )
  unmount()
  return headings
}

const locales: readonly Locale[] = ['de', 'en']

const pages = [
  { path: '/de/imprint', locale: 'de', h1: 'Impressum' },
  { path: '/en/imprint', locale: 'en', h1: 'Imprint' },
  { path: '/de/privacy', locale: 'de', h1: 'Datenschutzerklärung' },
  { path: '/en/privacy', locale: 'en', h1: 'Privacy policy' },
] as const

describe('legal pages', () => {
  it.each(pages)('renders $path in $locale with its own heading', async (page) => {
    await renderAt(page.path, page.locale)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(page.h1)
  })

  it.each(pages)(
    'links the imprint and the privacy page of its language from $path',
    async (page) => {
      await renderAt(page.path, page.locale)

      const footer = screen.getByRole('contentinfo')
      const hrefs = [...footer.querySelectorAll('a')].map((a) => a.getAttribute('href'))
      expect(hrefs).toContain(`/${page.locale}/imprint`)
      expect(hrefs).toContain(`/${page.locale}/privacy`)
    },
  )

  it.each(pages)('has no dispute resolution text on $path', async (page) => {
    const { container } = await renderAt(page.path, page.locale)
    const text = (container.textContent ?? '').toLowerCase()

    for (const banned of [
      'verbraucherstreit',
      'streitbeilegung',
      'schlichtung',
      'dispute resolution',
      'arbitration',
      'ec.europa.eu',
    ]) {
      expect(text).not.toContain(banned)
    }
  })

  it.each([
    ['/de/imprint', 'de', 'Die Angaben zum Betreiber dieser Website'],
    ['/en/imprint', 'en', 'The details of the operator of this website'],
    ['/de/privacy', 'de', 'Die Angaben zur verantwortlichen Stelle'],
    ['/en/privacy', 'en', 'The details of the controller'],
  ] as const)(
    'shows a status line and names nobody without an operator on %s',
    async (path, locale, lead) => {
      const { container } = await renderAt(path, locale, null)
      const status = container.querySelector('main [role="status"]')

      expect(status).not.toBeNull()
      expect(squash(status?.textContent)).toContain(lead)
      expect(squash(status?.textContent)).toContain('JavaScript')
      expect(container.querySelectorAll('main [role="status"]')).toHaveLength(1)
      expect(squash(container.querySelector('main')?.textContent)).not.toContain(operator.name)
    },
  )

  it.each(pages)('shows no status line with an operator on $path', async (page) => {
    const { container } = await renderAt(page.path, page.locale)

    expect(container.querySelector('main [role="status"]')).toBeNull()
  })

  it('links the German version from the English pages', async () => {
    await renderAt('/en/privacy', 'en')

    expect(screen.getByRole('link', { name: 'View the German version' })).toHaveAttribute(
      'href',
      '/de/privacy',
    )
  })

  it('links the German version from the English imprint', async () => {
    await renderAt('/en/imprint', 'en')

    expect(screen.getByRole('link', { name: 'View the German version' })).toHaveAttribute(
      'href',
      '/de/imprint',
    )
  })

  it.each(['imprint', 'privacy'] as const)(
    'says the same in both languages on the %s page',
    async (page) => {
      const shape = async (locale: Locale) => {
        const { container, unmount } = await renderAt(`/${locale}/${page}`, locale)
        const main = container.querySelector('main')
        const body = {
          headings: main?.querySelectorAll('h2, h3, h4').length,
          paragraphs: main?.querySelectorAll('p').length,
          items: main?.querySelectorAll('li').length,
          // the link to the other language exists on one side only
          hrefs: [...(main?.querySelectorAll('a') ?? [])]
            .map((a) => a.getAttribute('href'))
            .filter((href) => href !== `/de/${page}`)
            // the back link carries the language of the page
            .map((href) => href?.replace(/^\/(de|en)\//, '/')),
        }
        unmount()
        return body
      }

      const de = await shape('de')
      const en = await shape('en')
      expect(en.headings).toBe(de.headings)
      expect(en.items).toBe(de.items)
      expect(en.hrefs).toEqual(de.hrefs)
      expect(en.paragraphs).toBe(de.paragraphs)
    },
  )
})

describe('the imprint', () => {
  it.each([
    ['de', ['Kontakt', 'Umsatzsteuer-ID', 'Redaktionell verantwortlich nach § 18 Abs. 2 MStV']],
    [
      'en',
      [
        'Contact',
        'VAT ID',
        'Editorially responsible under Section 18(2) of the German Interstate Media Treaty (MStV)',
      ],
    ],
  ] as const)('has the sections of the ostendorf.tech imprint in %s', async (locale, headings) => {
    expect(await headingsOf('imprint', locale)).toEqual(headings)
  })

  it.each(locales)('names the operator facts in %s', async (locale) => {
    const text = await textOf('imprint', locale)

    for (const fact of [
      operator.name,
      operator.street,
      `${operator.postalCode} ${operator.city}`,
      operator.phone,
      operator.email,
      operator.vatId,
      operator.representative,
      operator.register,
      operator.contentResponsible,
    ]) {
      expect(text).toContain(fact)
    }
  })

  it.each(locales)('prints the postal code before the city in %s', async (locale) => {
    expect(await textOf('imprint', locale)).toContain('00000 Exampletown')
  })

  it.each(locales)(
    'names the content responsible person in the editorial block in %s',
    async (locale) => {
      const text = await textOf('imprint', locale)

      expect(text.split(operator.contentResponsible as string)).toHaveLength(2)
    },
  )

  it.each([
    ['de', ['Kontakt', 'Redaktionell verantwortlich nach § 18 Abs. 2 MStV']],
    [
      'en',
      [
        'Contact',
        'Editorially responsible under Section 18(2) of the German Interstate Media Treaty (MStV)',
      ],
    ],
  ] as const)(
    'leaves the lines of a missing optional value out in %s',
    async (locale, headings) => {
      const { container, unmount } = await renderAt(`/${locale}/imprint`, locale, minimalOperator)
      const text = squash(container.textContent)
      const found = [
        ...(container.querySelector('main')?.querySelectorAll('h2, h3, h4') ?? []),
      ].map((h) => squash(h.textContent))
      unmount()

      expect(found).toEqual(headings)
      expect(text).toContain(minimalOperator.name)
      expect(text).toContain(minimalOperator.email)
      for (const label of ['Telefon', 'Phone', 'Vertreten', 'Represented', 'Register']) {
        expect(text).not.toContain(label)
      }
      expect(text).not.toContain('undefined')
      expect(text).not.toContain('null')
    },
  )

  it.each(locales)('names no operator without one in %s', async (locale) => {
    const text = await textOf('imprint', locale, null)

    expect(text).not.toContain(operator.name)
    expect(text).not.toContain(operator.street)
  })

  it.each(locales)('shows an operator value as text, never as markup in %s', async (locale) => {
    const hostile: Operator = { ...minimalOperator, name: '<img src=x onerror=alert(1)> & Co' }
    const { container, unmount } = await renderAt(`/${locale}/imprint`, locale, hostile)
    const main = container.querySelector('main')

    expect(main?.querySelector('img')).toBeNull()
    expect(squash(main?.textContent)).toContain('<img src=x onerror=alert(1)> & Co')
    unmount()
  })

  it.each(locales)('names the address in the editorial block as well in %s', async (locale) => {
    const text = await textOf('imprint', locale)

    expect(text.split(operator.street)).toHaveLength(3)
  })

  it.each(locales)('links the phone number and the email address in %s', async (locale) => {
    const { container } = await renderAt(`/${locale}/imprint`, locale)
    const hrefs = [...container.querySelectorAll('main a')].map((a) => a.getAttribute('href'))

    expect(hrefs).toContain(phoneHref(operator.phone as string))
    expect(hrefs).toContain(`mailto:${operator.email}`)
  })

  it.each([
    ['de', 'Umsatzsteuer-Identifikationsnummer gemäß §27a Umsatzsteuergesetz: XX000000000'],
    ['en', 'VAT identification number per Section 27a of the German VAT Act: XX000000000'],
  ] as const)('states the VAT ID as one clause in %s', async (locale, clause) => {
    expect(await textOf('imprint', locale)).toContain(clause)
  })

  it('says that the German text is the binding one', async () => {
    expect(await textOf('imprint', 'de')).toContain(
      'Rechtlich verbindlich ist die deutsche Fassung.',
    )
    expect(await textOf('imprint', 'en')).toContain(
      'The German version is the legally binding one.',
    )
  })
})

describe('the privacy policy', () => {
  it.each([
    [
      'de',
      [
        '1. Datenschutz auf einen Blick',
        'Allgemeine Hinweise',
        'Datenerfassung auf dieser Website',
        'Wer ist verantwortlich für die Datenerfassung auf dieser Website?',
        'Wie erfassen wir Ihre Daten?',
        'Wofür nutzen wir Ihre Daten?',
        'Welche Rechte haben Sie bezüglich Ihrer Daten?',
        'Analyse-Tools und Tools von Drittanbietern',
        '2. Hosting',
        'Hosting auf eigener Hardware',
        '3. Allgemeine Hinweise und Pflichtinformationen',
        'Datenschutz',
        'Hinweis zur verantwortlichen Stelle',
        'Speicherdauer',
        'Allgemeine Hinweise zu den Rechtsgrundlagen der Datenverarbeitung auf dieser Website',
        'Empfänger von personenbezogenen Daten',
        'Widerruf Ihrer Einwilligung zur Datenverarbeitung',
        'Widerspruchsrecht gegen die Datenerhebung in besonderen Fällen sowie gegen Direktwerbung (Art. 21 DSGVO)',
        'Beschwerderecht bei der zuständigen Aufsichtsbehörde',
        'Recht auf Datenübertragbarkeit',
        'Auskunft, Berichtigung und Löschung',
        'Recht auf Einschränkung der Verarbeitung',
        'SSL- bzw. TLS-Verschlüsselung',
        'Widerspruch gegen Werbe-E-Mails',
        '4. Datenerfassung auf dieser Website',
        'Cookies',
        'Lokaler Speicher (Farbdarstellung)',
        'Server-Log-Dateien',
        'Ratenbegrenzung',
        'Besucherstatistik mit Umami',
        'Inhalte zu Projekten, Fähigkeiten und Zertifikaten',
        'Kontaktformular',
        'Anfrage per E-Mail oder Telefon',
        '5. Soziale Medien',
        'Links zu anderen Anbietern',
      ],
    ],
    [
      'en',
      [
        '1. Data protection at a glance',
        'General notes',
        'Data collection on this website',
        'Who is responsible for data collection on this website?',
        'How do we collect your data?',
        'What do we use your data for?',
        'What rights do you have regarding your data?',
        'Analytics tools and third-party tools',
        '2. Hosting',
        'Hosting on our own hardware',
        '3. General notes and mandatory information',
        'Data protection',
        'Information about the controller',
        'Storage period',
        'General notes on the legal grounds for data processing on this website',
        'Recipients of personal data',
        'Withdrawing your consent to data processing',
        'Right to object to the collection of data in special cases, and to direct marketing (Art. 21 GDPR)',
        'Right to lodge a complaint with the competent supervisory authority',
        'Right to data portability',
        'Access, rectification and erasure',
        'Right to restriction of processing',
        'SSL or TLS encryption',
        'Objection to promotional emails',
        '4. Data collection on this website',
        'Cookies',
        'Local storage (colour scheme)',
        'Server log files',
        'Rate limiting',
        'Visitor statistics with Umami',
        'Content on projects, skills and certificates',
        'Contact form',
        'Enquiry by email or phone',
        '5. Social media',
        'Links to other providers',
      ],
    ],
  ] as const)(
    'has the sections of the ostendorf.tech policy in order in %s',
    async (locale, headings) => {
      expect(await headingsOf('privacy', locale)).toEqual(headings)
    },
  )

  it.each(locales)('names the controller and the storage key in %s', async (locale) => {
    const text = await textOf('privacy', locale)

    for (const fact of [
      operator.name,
      operator.email,
      operator.phone,
      operator.street,
      `${operator.postalCode} ${operator.city}`,
      storage.themeKey,
    ]) {
      expect(text).toContain(fact)
    }
  })

  it.each(locales)('keeps the anchors the sections link to in %s', async (locale) => {
    const { container } = await renderAt(`/${locale}/privacy`, locale)

    expect(container.querySelector('h3#responsible')).not.toBeNull()
    expect(container.querySelector('h3#umami')).not.toBeNull()
    expect(container.querySelector('h3#contact-form')).not.toBeNull()
  })

  it.each(locales)('links the phone number and the email address in %s', async (locale) => {
    const { container } = await renderAt(`/${locale}/privacy`, locale)
    const hrefs = [...container.querySelectorAll('main a')].map((a) => a.getAttribute('href'))

    expect(hrefs).toContain(phoneHref(operator.phone as string))
    expect(hrefs).toContain(`mailto:${operator.email}`)
  })

  it.each(locales)('names the data protection contact in %s', async (locale) => {
    expect(await textOf('privacy', locale)).toContain(operator.dataProtection)
  })

  it.each(locales)('leaves the facts out without an operator in %s', async (locale) => {
    const text = await textOf('privacy', locale, null)

    expect(text).not.toContain(operator.name)
    expect(text).not.toContain(operator.email)
    expect(text).not.toContain('()')
  })

  it.each(locales)('leaves the lines of a missing optional value out in %s', async (locale) => {
    const text = await textOf('privacy', locale, minimalOperator)

    expect(text).toContain(minimalOperator.email)
    expect(text).not.toContain('Telefon:')
    expect(text).not.toContain('Phone:')
    expect(text).not.toContain('Datenschutz:')
    expect(text).not.toContain('Data protection:')
  })

  it('keeps the theme key equal to the key govue writes', () => {
    expect(storage.themeKey).toBe(THEME_STORAGE_KEY)
  })

  // Each pin is a whole clause, so a changed figure or a flipped negation fails it. A bare
  // figure such as "30 Tagen" would still match the second place it appears in.
  it.each([
    [
      'de',
      [
        // retention and legal basis, the owner's promise
        'und spätestens nach 30 Tagen automatisch gelöscht. Die einzige Ausnahme von diesen 30 Tagen:',
        'Die Statistikdaten werden nach 14 Monaten automatisch gelöscht. In den Sicherungskopien der Datenbank bleiben sie danach noch bis zu 15 Tage erhalten.',
        'Die Erfassung dieser Daten erfolgt auf Grundlage von Art. 6 Abs. 1 lit. f DSGVO.',
        // no cookie
        'Diese Website setzt keine Cookies, weder eigene noch von Dritten.',
        'Auch die Wahl der Sprache speichert sie nicht: Die Sprache ergibt sich aus der Adresse der Seite.',
        // local storage
        'unter dem Schlüssel „govue-theme“.',
        'Die Wahl wird nicht an unseren Server gesendet.',
        'Darüber hinaus speichern wir keine weiteren Informationen in Ihrem Endgerät',
        // the logs
        'Nicht erfasst werden im Zugriffsprotokoll der Anwendung der Browsertyp Ihres Geräts (User-Agent) und eine etwaige Referrer-URL.',
        'Eine Zusammenführung dieser Daten mit anderen Datenquellen wird nicht vorgenommen.',
        'Dasselbe gilt für die Schnittstelle, über die Ihr Browser die Inhalte zu Projekten, Fähigkeiten und Zertifikaten von unserer eigenen Domain lädt',
        // the rate limit
        'Bei IPv6 zählt er je Netz, nach den ersten 64 Bit der Adresse.',
        'Dieser Zähler existiert ausschließlich im Arbeitsspeicher unseres Servers.',
        'Er wird nicht auf Festplatte geschrieben und nicht an Dritte übermittelt.',
        'Die Schnittstelle für die Inhalte zu Projekten, Fähigkeiten und Zertifikaten begrenzt keine Anfragen.',
        // the server side counting
        'Umami läuft nicht in Ihrem Browser: Es wird kein Skript geladen, kein Cookie gesetzt',
        'gekürzt auf das Netz /24 (IPv4) bzw. /48 (IPv6); die vollständige IP-Adresse erhält Umami nicht',
        'auch wenn Ihr Browser eine zwischengespeicherte Seite nur neu prüfen lässt und unser Server mit „nicht geändert“ antwortet.',
        'Weiterleitungen, Fehlerseiten und Dateien wie Skripte und Bilder werden nicht gezählt, ebenso nicht die Dateien für Suchmaschinen und der Abruf der Inhalte zu Projekten, Fähigkeiten und Zertifikaten.',
        'Nicht erfasst werden außerdem Aufrufe, bei denen Ihr Browser das Signal „Do Not Track“ (DNT) oder „Global Privacy Control“ (GPC) sendet,',
        'Aufrufe, die Ihr Browser nur vorab lädt,',
        'Aufrufe, die Ihr Browser als etwas anderes als einen Seitenaufruf kennzeichnet (zum Beispiel Abrufe durch ein Skript oder in einem eingebetteten Rahmen),',
        'Aufrufe durch Bots und Anfragen aus privaten Adressbereichen.',
        'Eine Zusammenführung mit anderen Daten oder eine Identifizierung einzelner Besucher findet nicht statt.',
        'die Daten werden nicht an Dritte übermittelt.',
        // the links
        'Es handelt sich um einfache Links.',
        'sodass beim Besuch unserer Website keine Daten an diese Anbieter übermittelt werden.',
      ],
    ],
    [
      'en',
      [
        'automatically deleted after 30 days at the latest. The only exception to these 30 days:',
        'The statistics data is automatically deleted after 14 months. In the backup copies of the database, it remains for up to a further 15 days afterwards.',
        'This data is collected on the basis of Art. 6(1)(f) GDPR.',
        'This website sets no cookies, neither its own nor third-party ones.',
        'It does not store the choice of language either: the language comes from the address of the page.',
        'under the key "govue-theme".',
        'The choice is not sent to our server.',
        'Beyond this, we do not store any further information on your device',
        "Your device's browser type (user agent) and any referrer URL are not recorded in the application access log.",
        'This data is not merged with other data sources.',
        'The same applies to the interface through which your browser loads the content on projects, skills and certificates from our own domain',
        'For IPv6 it counts per network, by the first 64 bits of the address.',
        "This counter exists only in our server's memory.",
        'It is not written to disk and not transmitted to third parties.',
        'The interface for the content on projects, skills and certificates limits no requests.',
        'Umami does not run in your browser: no script is loaded, no cookie is set',
        'shortened to the /24 network (IPv4) or the /48 network (IPv6); Umami does not receive the full IP address',
        'also when your browser only has a cached page revalidated and our server answers "not modified".',
        'Redirects, error pages and files such as scripts and images are not counted, nor are the files for search engines and the retrieval of the content on projects, skills and certificates.',
        'Also not recorded are requests where your browser sends the "Do Not Track" (DNT) or "Global Privacy Control" (GPC) signal,',
        'requests your browser merely preloads,',
        'requests your browser marks as something other than a page visit (for example fetches by a script or inside an embedded frame),',
        'requests by bots and requests from private address ranges.',
        'No merging with other data, and no identification of individual visitors, takes place.',
        'the data is not transmitted to third parties.',
        'These are simple links.',
        'so no data is transmitted to these providers when you visit our website.',
      ],
    ],
  ] as const)(
    'pins the claims about what the site collects and keeps in %s',
    async (locale, clauses) => {
      const text = await textOf('privacy', locale)

      expect(clauses.filter((clause) => !text.includes(clause))).toEqual([])
    },
  )

  // Every sentence about what the browser stores and what the server does with a request.
  // A sentence that is deleted or flipped must fail here, so the text cannot drift from the code.
  it.each([
    [
      'de',
      [
        // the summary
        'Diese Website setzt keine Cookies und zeigt deshalb kein Cookie-Banner.',
        'Wenn Sie die Farbdarstellung umstellen, speichert Ihr Browser diese Wahl in seinem lokalen Speicher auf Ihrem Gerät.',
        'Ihr Browser lädt keine Dienste von Drittanbietern und alle Inhalte ausschließlich von unserem eigenen Server.',
        'Wir setzen keine Werbedienste ein.',
        'ohne Skript in Ihrem Browser',
        // cookies and local storage
        'Deshalb fragen wir keine Einwilligung ab und zeigen kein Cookie-Banner an.',
        'wie das System), speichert Ihr Browser diese Wahl im lokalen Speicher (localStorage) auf Ihrem Gerät',
        'Beim nächsten Besuch liest Ihr Browser die Wahl dort wieder aus.',
        'Sie können sie in den Einstellungen Ihres Browsers löschen.',
        'greifen nicht auf dort gespeicherte Informationen zu und setzen auch kein Device-Fingerprinting im Browser ein.',
        // the rate limit
        'stellt eine Adresse zu viele Anfragen, werden weitere Anfragen von ihr kurzzeitig abgewiesen.',
        'Sobald eine Adresse eine Zeit lang keine weiteren Anfragen mehr stellt, verwirft unser Server den zugehörigen Zähler automatisch; eine darüberhinausgehende Aufbewahrung findet nicht statt.',
        'Diese Ratenbegrenzung gilt für alle Anfragen an diese Website, außer für fehlerhafte Adressen, die unser Server vorher abweist.',
        // Umami
        'nichts auf Ihrem Endgerät gespeichert oder ausgelesen.',
        'Stattdessen meldet unser Webserver Aufrufe einer Seite an Umami',
        'Die IP-Adresse und den vollständigen User-Agent speichert Umami nicht, sondern nur die daraus abgeleiteten Angaben (Land, Region, Stadt, Browser, Betriebssystem) zusammen mit der pseudonymen Kennung.',
        'die Kennung wechselt jeden Monat.',
        'Sie können der Verarbeitung jederzeit widersprechen, indem Sie in Ihrem Browser „Do Not Track“ oder „Global Privacy Control“ aktivieren, oder indem Sie uns kontaktieren.',
        // the content service
        'Das geschieht nur, wenn wir einen solchen Dienst eingerichtet haben. Ist keiner eingerichtet, findet kein Abruf statt, und die Website zeigt diese Inhalte nicht.',
        'Der Abruf enthält keine Daten über Sie, also weder Ihre IP-Adresse noch Ihren User-Agent, die verweisende Adresse oder ein Cookie.',
        'Der Dienst sieht die Adresse des Servers dieser Website.',
        'Eine Kopie bedient alle Besucher.',
        'Der Server hält die abgerufenen Inhalte im Arbeitsspeicher und speichert sie nicht auf einem Datenträger.',
        'Ein Neustart verwirft die Kopie.',
        'Ihr Browser nimmt dazu keinen Kontakt zu einem anderen Server auf: Er lädt die Inhalte von unserer eigenen Domain.',
      ],
    ],
    [
      'en',
      [
        'this website sets no cookies and therefore shows no cookie banner.',
        'If you change the colour scheme, your browser stores that choice in its local storage on your device.',
        'Your browser loads no third-party services and loads everything exclusively from our own server.',
        'We use no advertising services.',
        'without any script running in your browser',
        'We therefore do not ask for consent and show no cookie banner.',
        'or like the system), your browser stores this choice in its local storage (localStorage) on your device',
        'On your next visit, your browser reads the choice from there.',
        'You can delete it in your browser settings.',
        'do not access information stored there, and do not use device fingerprinting in the browser either.',
        'where an address makes too many requests, further requests from it are briefly refused.',
        'Once an address has made no further requests for a while, our server automatically discards the associated counter; no further retention takes place.',
        'This rate limiting applies to every request to this website, except malformed addresses, which our server refuses beforehand.',
        'and nothing is stored on or read from your device.',
        'Instead, our web server reports page requests to Umami',
        'Umami does not store the IP address or the full user agent, only the information derived from them (country, region, city, browser, operating system) together with the pseudonymous identifier.',
        'the identifier changes every month.',
        'You can object to this processing at any time by activating "Do Not Track" or "Global Privacy Control" in your browser, or by contacting us.',
        'This happens only if we have set up such a service. If none is set up, no call is made and the site does not show this content.',
        'The call carries no data about you, so neither your IP address nor your user agent, the referring address or a cookie.',
        "The service sees the address of this site's server.",
        'One copy serves every visitor.',
        'The server keeps the loaded content in memory and does not write it to a storage device.',
        'A restart discards the copy.',
        'Your browser contacts no other server for it: it loads the content from our own domain.',
      ],
    ],
  ] as const)(
    'pins every sentence about client storage and server behaviour in %s',
    async (locale, clauses) => {
      const text = await textOf('privacy', locale)

      expect(clauses.filter((clause) => !text.includes(clause))).toEqual([])
    },
  )

  it.each([
    [
      'de',
      'Dieses Interesse haben wir gegen Ihre Rechte und Interessen abgewogen; die Daten werden auf das dafür Erforderliche beschränkt.',
      'Wir haben ein berechtigtes Interesse daran, unsere Website vor Überlastung und missbräuchlichen Zugriffen zu schützen.',
      'Wir zählen, um zu verstehen, wie die Website genutzt wird.',
    ],
    [
      'en',
      'We have weighed this interest against your rights and interests; the data is limited to what this requires.',
      'We have a legitimate interest in protecting our website against overload and abusive access.',
      'We count in order to understand how the website is used.',
    ],
  ] as const)(
    'states the interest and the weighing for the logs and the counting in %s',
    async (locale, weighing, rateLimitInterest, countingInterest) => {
      const text = await textOf('privacy', locale)

      // once for the logs, once for the counting
      expect(text.split(weighing)).toHaveLength(3)
      expect(text).toContain(rateLimitInterest)
      expect(text).toContain(countingInterest)
    },
  )

  it.each([
    [
      'de',
      'Darin festgehalten werden:',
      [
        'Zeitpunkt der Anfrage',
        'IP-Adresse in voller Länge. Hinter dem vorgeschalteten Ingress ist das die Adresse, die dieser als Ihre meldet.',
        'eine zufällige, von unserem Server vergebene Anfrage-Kennung, mit der sich zusammengehörige Protokollzeilen einer einzelnen Anfrage zuordnen lassen',
        'Anfragemethode (z. B. GET)',
        'was angefragt wurde, als internes Muster: bei einem Seitenaufruf, welche Seite in welcher Sprache (z. B. „das Impressum auf Deutsch“), bei allen übrigen Anfragen die jeweilige Art der Anfrage (z. B. eine Design- oder Bilddatei, die Sitemap, der Abruf der Inhalte). In keinem Fall die vollständige aufgerufene Adresse mit allen enthaltenen Parametern',
        'HTTP-Statuscode und übertragene Datenmenge',
        'Bearbeitungsdauer der Anfrage',
      ],
      /user-agent|referrer|verweisende/i,
      'Dies sind:',
      [
        'IP-Adresse',
        'Datum und Uhrzeit der Serveranfrage',
        'Anfragezeile (aufgerufene Seite bzw. Datei mit etwaigen Parametern, Anfragemethode und Protokollversion)',
        'HTTP-Statuscode und übertragene Datenmenge',
        'Browsertyp und Browserversion sowie verwendetes Betriebssystem (User-Agent)',
        'Referrer URL, sofern Ihr Browser sie übermittelt',
      ],
    ],
    [
      'en',
      'It records:',
      [
        'the time of the request',
        'the IP address in full. Behind the ingress in front of the application it is the address the ingress reports as yours.',
        'a random request id our server assigns, so that log lines belonging to one request can be matched to each other',
        'the request method (for example, GET)',
        'what was requested, as an internal pattern: for a page view, which page in which language (for example "the imprint in German"); for every other request, the kind of request it was (for example a design or image file, the sitemap, the retrieval of the content). Never the full address requested with all its parameters',
        'the HTTP status code and the amount of data transferred',
        'how long the request took to answer',
      ],
      /user agent|referrer|referring/i,
      'This is:',
      [
        'the IP address',
        'the date and time of the server request',
        'the request line (page or file requested, with any parameters, request method and protocol version)',
        'the HTTP status code and the amount of data transferred',
        'browser type and version, and operating system used (user agent)',
        'the referrer URL, where your browser transmits it',
      ],
    ],
  ] as const)(
    'lists the exact fields of the application log and the ingress log in %s',
    async (locale, appEnd, appFields, notLogged, ingressEnd, ingressFields) => {
      const { container } = await renderAt(`/${locale}/privacy`, locale)
      const listAfter = (end: string) => {
        const p = [...container.querySelectorAll('p')].find((el) =>
          squash(el.textContent).endsWith(end),
        )
        expect(p, end).toBeDefined()
        const ul = p?.nextElementSibling
        expect(ul?.tagName).toBe('UL')
        return [...(ul?.querySelectorAll('li') ?? [])].map((li) => squash(li.textContent))
      }

      const app = listAfter(appEnd)
      expect(app).toEqual(appFields)
      // the user agent and the referrer are in the ingress log only
      expect(app.join(' ')).not.toMatch(notLogged)
      expect(listAfter(ingressEnd)).toEqual(ingressFields)
    },
  )

  it.each([
    [
      'de',
      [
        'aufgerufene Seite als Routenmuster der Website, nicht als angefragter Pfad und ohne angehängte Parameter (ohne Seitentitel)',
        'Herkunft der Referrer URL (Protokoll, Domain und gegebenenfalls Port, ohne Pfad und Parameter), sofern Sie von einer anderen Website kommen und Ihr Browser sie übermittelt',
        'bevorzugte Sprache Ihres Browsers',
        'Browsertyp und Browserversion sowie verwendetes Betriebssystem (User-Agent)',
        'IP-Adresse, gekürzt auf das Netz /24 (IPv4) bzw. /48 (IPv6); die vollständige IP-Adresse erhält Umami nicht',
        'der Hostname dieser Website und die Kennung der Website bei Umami',
      ],
    ],
    [
      'en',
      [
        "the page requested, as the website's route pattern rather than the requested path and without any attached parameters (without the page title)",
        'the origin of the referrer URL (protocol, domain and, where present, port, without path and parameters), where you come from another website and your browser transmits it',
        "your browser's preferred language",
        'browser type and version, and operating system used (user agent)',
        'IP address, shortened to the /24 network (IPv4) or the /48 network (IPv6); Umami does not receive the full IP address',
        'the host name of this website and the identifier of the website at Umami',
      ],
    ],
  ] as const)('lists what the server reports to Umami in %s', async (locale, items) => {
    const { container } = await renderAt(`/${locale}/privacy`, locale)
    const umami = container.querySelector('h3#umami')?.parentElement
    const listed = [...(umami?.querySelectorAll('li') ?? [])].map((li) => squash(li.textContent))

    expect(listed).toEqual(items)
  })

  it.each([
    ['de', 'Widerspruch nach Art. 21 Abs. 1 DSGVO', 'Widerspruch nach Art. 21 Abs. 2 DSGVO'],
    ['en', 'objection under Art. 21(1) GDPR', 'objection under Art. 21(2) GDPR'],
  ] as const)('keeps the two objection paragraphs of Art. 21 in %s', async (locale, one, two) => {
    const { container } = await renderAt(`/${locale}/privacy`, locale)
    const uppercase = [...container.querySelectorAll('p.uppercase')].map((p) =>
      squash(p.textContent),
    )

    expect(uppercase).toHaveLength(2)
    expect(uppercase[0]).toContain(one)
    expect(uppercase[1]).toContain(two)
  })

  it.each([
    ['de', 'nach 30 Tagen', 'Art. 6 Abs. 1 lit. f DSGVO'],
    ['en', 'after 30 days', 'Art. 6(1)(f) GDPR'],
  ] as const)('states retention and legal basis in %s', async (locale, ...needles) => {
    const text = await textOf('privacy', locale)

    for (const needle of needles) {
      expect(text).toContain(needle)
    }
  })

  it.each([
    ['de', 'eigener Hardware in Deutschland', ['zu Hause', 'Hetzner', 'anonyme']],
    ['en', 'own hardware in Germany', ['at home', 'Hetzner', 'anonymous']],
  ] as const)('states the location as %s and nothing else', async (locale, own, gone) => {
    const text = await textOf('privacy', locale)

    expect(text).toContain(own)
    for (const phrase of gone) {
      expect(text).not.toContain(phrase)
    }
  })

  it('states the server to server call for the cv content in both languages', async () => {
    for (const [locale, needle] of [
      ['de', 'von Server zu Server'],
      ['en', 'from server to server'],
    ] as const) {
      expect(await textOf('privacy', locale)).toContain(needle)
    }
  })

  it('names the certificates among the loaded content, in both languages', async () => {
    for (const [locale, needle] of [
      ['de', 'Projekten, Fähigkeiten, Werkzeugen und Zertifikaten'],
      ['en', 'projects, skills, tools and certificates'],
    ] as const) {
      expect(await textOf('privacy', locale)).toContain(needle)
    }
  })

  it('states that the cv call needs a configured service, in both languages', async () => {
    for (const [locale, needle] of [
      ['de', 'nur, wenn wir einen solchen Dienst eingerichtet haben'],
      ['en', 'only if we have set up such a service'],
    ] as const) {
      expect(await textOf('privacy', locale)).toContain(needle)
    }
  })

  // The call also carries what an HTTP client adds on its own (Accept, Host, the
  // Go User-Agent, Accept-Encoding), so the text must not claim "only" the
  // language and the ETag, and must name the read trigger and the stale copy.
  it.each([
    [
      'de',
      [
        'Außer den technisch üblichen Bestandteilen einer HTTP-Anfrage enthält er nur die gewünschte Sprache',
        'Nichts davon stammt von Ihnen',
        'Ein Besuch kann einen Abruf auslösen',
        'wann eine Anfrage einging, nicht, wer sie gestellt hat',
        'meldet er einen Fehler oder sendet er ein unbrauchbares Dokument',
        'die zuletzt abgerufene Kopie',
      ],
      ['Er enthält nur die gewünschte Sprache'],
    ],
    [
      'en',
      [
        'Besides the technically usual parts of an HTTP request, it carries only the requested language',
        'None of it comes from you',
        'A visit can trigger a call',
        'when a request came in, not who made it',
        'reports an error or sends an unusable document',
        'the last copy it loaded',
      ],
      ['It carries only the requested language'],
    ],
  ] as const)(
    'qualifies what the cv call carries and states its trigger and stale copy in %s',
    async (locale, needles, gone) => {
      const text = await textOf('privacy', locale)

      for (const needle of needles) {
        expect(text).toContain(needle)
      }
      for (const phrase of gone) {
        expect(text).not.toContain(phrase)
      }
    },
  )

  it.each(locales)('does not name a cookie the site sets in %s', async (locale) => {
    const text = await textOf('privacy', locale)

    // The site sets no cookie, so no cookie is named and none of the old cookie wording stays.
    for (const phrase of ['govue-language', 'Sprach-Cookie', 'language cookie', 'lasts one year']) {
      expect(text).not.toContain(phrase)
    }
  })

  it.each([
    [
      'de',
      [
        'Kontaktdatei',
        'vCard',
        'WhatsApp',
        'Instagram',
        'Facebook',
        'Proof of Work',
        'Impressionen',
        'Instagram-Beiträge',
        'Telefax',
        'Business-Konto',
        'Allgemeine Geschäftsbedingungen',
        'ungültig aufgebauten Adresse',
        'Wenn Sie mir',
        'erhalte ich',
        'Hetzner',
        'Streitbeilegung',
      ],
    ],
    [
      'en',
      [
        'contact file',
        'vCard',
        'WhatsApp',
        'Instagram',
        'Facebook',
        'proof of work',
        'Impressions',
        'Instagram posts',
        'fax',
        'Business account',
        'Terms and Conditions',
        'invalidly built address',
        'write me',
        'I receive',
        'Hetzner',
        'dispute resolution',
      ],
    ],
  ] as const)(
    'drops what ostendorf.tech has and this site has no basis for in %s',
    async (locale, dropped) => {
      const text = await textOf('privacy', locale)

      expect(dropped.filter((phrase) => text.includes(phrase))).toEqual([])
    },
  )

  // The contact form section is a draft the owner has not reviewed. These clauses keep it from
  // drifting from cmd/api/contact.go: no storage, mail only, memory only counters, no cookie.
  it.each([
    [
      'de',
      [
        'Wir speichern Ihre Angaben nicht in einer Datenbank oder einer Datei auf dem Server.',
        'Der Versand läuft über den Mailserver mail.ostendorf.cloud und eine verschlüsselte Verbindung.',
        'beruht auf Ihrer Einwilligung, die Sie mit dem Kästchen erteilen (Art. 6 Abs. 1 lit. a DSGVO)',
        'Von jeder gelösten Aufgabe merkt sich unser Server nur einen Prüfwert im Arbeitsspeicher',
        'Der Prüfwert wird bei einem Neustart verworfen.',
        'Die Zähler existieren ausschließlich im Arbeitsspeicher, werden nicht auf Festplatte geschrieben und nicht an Dritte übermittelt.',
        'Das Formular setzt kein Cookie und speichert nichts in Ihrem Browser.',
        'Es werden keine Dienste von Drittanbietern geladen.',
      ],
    ],
    [
      'en',
      [
        'We do not store your details in a database or a file on the server.',
        'The email goes out through the mail server mail.ostendorf.cloud over an encrypted connection.',
        'is based on your consent, which you give with the box (Art. 6(1)(a) GDPR)',
        'For each solved task our server keeps only a check value in memory',
        'The check value is discarded on a restart.',
        'The counters exist only in memory, are not written to disk and are not transmitted to third parties.',
        'The form sets no cookie and stores nothing in your browser.',
        'No third-party services are loaded.',
      ],
    ],
  ] as const)(
    'pins the claims about what the contact form does with the data in %s',
    async (locale, clauses) => {
      const text = await textOf('privacy', locale)

      expect(clauses.filter((clause) => !text.includes(clause))).toEqual([])
    },
  )

  it.each([
    ['de', ['GitHub', 'LinkedIn', 'Stackmeister']],
    ['en', ['GitHub', 'LinkedIn', 'Stackmeister']],
  ] as const)('names every service the start page links to in %s', async (locale, names) => {
    const text = await textOf('privacy', locale)

    for (const name of names) {
      expect(text).toContain(name)
    }
  })
})
