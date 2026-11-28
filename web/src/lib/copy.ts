import { computed, type ComputedRef } from 'vue'
import { useLanguage } from '@ostendorf-cloud/govue'

import type { Locale } from './language'

/** Copy is the site's own short texts outside the legal pages and the home
 *  page: the header, the footer and the 404 page. govue's own components
 *  (skip link, theme and language switch, footer legal links) read govue's
 *  catalogue and need none of it. */
export interface Copy {
  navLabel: string
  navHome: string
  siteName: string
  note: (year: number) => string
  notFoundTitle: string
  notFoundLead: string
  notFoundBack: string
}

const copies: Record<Locale, Copy> = {
  en: {
    navLabel: 'Main',
    navHome: 'Home',
    siteName: 'Simon Ostendorf',
    note: (year) => `© ${year} Simon Ostendorf`,
    notFoundTitle: 'Page not found',
    notFoundLead: 'The page you were looking for does not exist.',
    notFoundBack: 'Back to the home page',
  },
  de: {
    navLabel: 'Hauptnavigation',
    navHome: 'Startseite',
    siteName: 'Simon Ostendorf',
    note: (year) => `© ${year} Simon Ostendorf`,
    notFoundTitle: 'Seite nicht gefunden',
    notFoundLead: 'Die gesuchte Seite existiert nicht.',
    notFoundBack: 'Zurück zur Startseite',
  },
}

/** useCopy is the copy of the active language, reactive to a language change. */
export function useCopy(): ComputedRef<Copy> {
  const { locale } = useLanguage()
  return computed(() => copies[locale.value as Locale] ?? copies.en)
}
