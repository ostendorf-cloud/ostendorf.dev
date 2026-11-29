import { computed, type ComputedRef } from 'vue'
import { useLanguage } from '@ostendorf-cloud/govue'

import type { Locale } from './language'

/** Copy is the site's own short texts outside the legal pages and the home
 *  page: the header, the footer, the 404 page and the data pages. govue's own components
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
  navProjects: string
  projectsTitle: string
  projectsLead: string
  projectsEmpty: string
  projectDetails: string
  projectBack: string
  projectUnknown: string
  projectLanguages: string
  projectRelease: string
  projectRepository: string
  /** The shared texts of every page that reads the cv data. */
  dataLoading: string
  dataUnavailableTitle: string
  dataUnavailableText: string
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
    navProjects: 'Projects',
    projectsTitle: 'Projects',
    projectsLead: 'What I build, with the languages and the latest release from GitHub.',
    projectsEmpty: 'There are no projects to show yet.',
    projectDetails: 'Details',
    projectBack: 'All projects',
    projectUnknown: 'This project does not exist.',
    projectLanguages: 'Languages',
    projectRelease: 'Latest release',
    projectRepository: 'Repository on GitHub',
    dataLoading: 'Loading',
    dataUnavailableTitle: 'Not available right now',
    dataUnavailableText: 'This content could not be loaded. Please try again later.',
  },
  de: {
    navLabel: 'Hauptnavigation',
    navHome: 'Startseite',
    siteName: 'Simon Ostendorf',
    note: (year) => `© ${year} Simon Ostendorf`,
    notFoundTitle: 'Seite nicht gefunden',
    notFoundLead: 'Die gesuchte Seite existiert nicht.',
    notFoundBack: 'Zurück zur Startseite',
    navProjects: 'Projekte',
    projectsTitle: 'Projekte',
    projectsLead: 'Woran ich baue, mit Sprachen und letztem Release von GitHub.',
    projectsEmpty: 'Es gibt noch keine Projekte zu zeigen.',
    projectDetails: 'Details',
    projectBack: 'Alle Projekte',
    projectUnknown: 'Dieses Projekt gibt es nicht.',
    projectLanguages: 'Sprachen',
    projectRelease: 'Letztes Release',
    projectRepository: 'Repository auf GitHub',
    dataLoading: 'Wird geladen',
    dataUnavailableTitle: 'Gerade nicht verfügbar',
    dataUnavailableText:
      'Dieser Inhalt konnte nicht geladen werden. Bitte versuchen Sie es später noch einmal.',
  },
}

/** useCopy is the copy of the active language, reactive to a language change. */
export function useCopy(): ComputedRef<Copy> {
  const { locale } = useLanguage()
  return computed(() => copies[locale.value as Locale] ?? copies.en)
}
