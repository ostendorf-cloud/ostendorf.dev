// SPDX-License-Identifier: Apache-2.0

// The settings of the site, in one place. The page, the sitemap and the canonical links read the
// addresses from here, and nothing else holds an address.
//
// The image is built once. Its build sets every variable to a placeholder of the file server, and
// the file server writes the real value into the files when the container starts. A build for
// development or for the tests takes the defaults below.

export const languages = [
  { code: 'en-US', name: 'English' },
  { code: 'de-DE', name: 'Deutsch' },
] as const
export const locales = languages.map(({ code }) => code)
export type LocaleCode = (typeof locales)[number]
export const defaultLocale: LocaleCode = 'en-US'

export interface Settings {
  /** The public address of this site, with its path. Canonical links, alternate links and the sitemap carry it. */
  siteUrl: string
  /** The source repository. Empty means no link. */
  repositoryUrl: string
  /** The imprint and the privacy policy, hosted by the operator. Empty means no link. */
  imprintUrl: string
  privacyUrl: string
  /** The address of the email link on the home page. Empty means no link. */
  contactEmail: string
  /** The public address of the API on a host of its own. Empty means the API is below `/api` of this site. */
  apiUrl: string
}

const defaults: Settings = {
  siteUrl: 'https://example.com',
  repositoryUrl: 'https://github.com/ostendorf-cloud/ostendorf.dev',
  imprintUrl: '',
  privacyUrl: '',
  contactEmail: '',
  apiUrl: '',
}

// The environment variable of each setting.
export const variables: Record<keyof Settings, string> = {
  siteUrl: 'SITE_URL',
  repositoryUrl: 'REPOSITORY_URL',
  imprintUrl: 'IMPRINT_URL',
  privacyUrl: 'PRIVACY_URL',
  contactEmail: 'CONTACT_EMAIL',
  apiUrl: 'API_URL',
}

// A setting that may be empty, and a setting that is a plain value and no address.
const optional: (keyof Settings)[] = ['repositoryUrl', 'imprintUrl', 'privacyUrl', 'contactEmail', 'apiUrl']
const plain: (keyof Settings)[] = ['contactEmail']

/**
 * The placeholder of the variable privacy_contact_microsoft. It is one whole string, because the file
 * server does not find a marker that code builds from parts.
 */
export const contactMicrosoftPlaceholder = 'https://__ss_privacy_contact_microsoft__.invalid'

/** Checks that a value is an http or https address and returns it without a trailing slash. */
export function normalizeUrl(name: string, value: string): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(`${name} is not an address: ${value}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${name} must start with http:// or https://: ${value}`)
  }
  if (url.search !== '' || url.hash !== '') {
    throw new Error(`${name} must have no query and no fragment: ${value}`)
  }
  return value.replace(/\/+$/, '')
}

/** Reads the settings from the environment of the build. An empty variable counts as unset. */
export function readSettings(env: Record<string, string | undefined>): Settings {
  const result = { ...defaults }
  for (const key of Object.keys(variables) as (keyof Settings)[]) {
    const name = variables[key]
    const value = env[name]?.trim()
    if (!value && optional.includes(key)) {
      result[key] = defaults[key]
    } else if (plain.includes(key)) {
      result[key] = value ?? ''
    } else {
      result[key] = normalizeUrl(name, value || defaults[key])
    }
  }
  return result
}

/** The address of a page of this site in one locale. The path starts with a slash, or is empty for the home page. */
export function pageUrl(settings: Settings, locale: string, path = ''): string {
  return `${settings.siteUrl}/${locale}${path}`
}

/** The address that the version of the API follows, without a trailing slash. The base URL ends with a slash. */
export function apiBase(settings: Settings, baseURL: string): string {
  return settings.apiUrl === '' ? `${baseURL}api` : settings.apiUrl.replace(/\/+$/, '')
}

/** The `mailto:` address of the email link, or null without a contact address. */
export function mailtoLink(settings: Settings): string | null {
  return settings.contactEmail === '' ? null : `mailto:${settings.contactEmail}`
}
