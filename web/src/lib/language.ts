import {
  createGovueI18n,
  isLocaleCode,
  localeCodes,
  localeFromPath,
  type GovueI18n,
  type LocaleCode,
} from '@ostendorf-cloud/govue'
import type { Router } from 'vue-router'

/** Locale is one language of this site: govue's catalogue codes, "en" and
 *  "de". Every page exists once per language, under "/en/" and "/de/". */
export type Locale = LocaleCode

export const SUPPORTED_LOCALES: readonly Locale[] = localeCodes

/** The language of "/" and of an address without a language prefix, unless
 *  the visitor's browser names another one. It is not govue's own default
 *  (German): cmd/frontend sets the same value as language.Config.Default. */
export const DEFAULT_LOCALE: Locale = 'en'

/** isLocale narrows a route param to a language code. */
export function isLocale(value: unknown): value is Locale {
  return isLocaleCode(value)
}

/** localeOfPath is the language of a served path: the prefix, and the
 *  default language when the path has none. */
export function localeOfPath(path: string): Locale {
  return localeFromPath(path) ?? DEFAULT_LOCALE
}

/** detectPreferredLocale picks the language for an address with no prefix
 *  from the browser's list, the first one the site has, the same rule the
 *  server applies to "/" through its Accept-Language header. */
export function detectPreferredLocale(languages: readonly string[]): Locale {
  for (const tag of languages) {
    const primary = tag.split('-')[0]?.toLowerCase()
    if (isLocale(primary)) {
      return primary
    }
  }
  return DEFAULT_LOCALE
}

/** createSiteI18n is govue's language layer for one page. The language comes
 *  from the path alone and nothing is stored: the visitor's choice is the
 *  address, so no cookie and no local storage entry is written for it. */
export function createSiteI18n(locale: Locale): GovueI18n {
  return createGovueI18n({ locale, storage: { kind: 'none' }, formality: 'formal' })
}

/** followRoute keeps the language equal to the address after every client
 *  side navigation: the browser's Back button, and a link such as the
 *  header's brand link from a German page to the English home page. The
 *  language switch itself needs no help, it is a full page load. */
export function followRoute(router: Router, i18n: GovueI18n): void {
  router.afterEach((to) => {
    const locale = localeOfPath(to.path)
    i18n.language.setLocale(locale, { persist: false })
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale
    }
  })
}
