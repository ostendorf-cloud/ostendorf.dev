import { computed, type ComputedRef } from 'vue'
import { useLanguage } from '@ostendorf-cloud/govue'

import type { SkillLevel, TOOL_GROUPS } from './cv'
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
  navContact: string
  contactTitle: string
  contactLead: string
  contactFormTitle: string
  /** The consent text beside the box. A draft until the owner has reviewed it. */
  contactConsent: string
  navSkills: string
  skillsTitle: string
  skillsLead: string
  skillsEmpty: string
  /** The heading of skills whose category the document does not list, and
   *  the label of a tool group this site has no name for. */
  skillsOther: string
  skillEvidence: string
  /** The mark of a certificate whose validity has ended. */
  certificateExpired: string
  /** The level of a skill in words, by cvd's value. */
  skillLevels: Record<SkillLevel, string>
  toolsTitle: string
  toolGroups: Record<(typeof TOOL_GROUPS)[number], string>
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
    navContact: 'Contact',
    contactTitle: 'Contact',
    contactLead: 'Write to me about a project, a role or a question. I answer by email.',
    contactFormTitle: 'Send a message',
    contactConsent:
      'I agree that my name, email address and message are used to answer my enquiry. I have read the privacy policy.',
    navSkills: 'Skills',
    skillsTitle: 'Skills and tools',
    skillsLead: 'What I work with, how well I know it and where it shows.',
    skillsEmpty: 'There are no skills to show yet.',
    skillsOther: 'Other',
    skillEvidence: 'Evidence',
    certificateExpired: 'expired',
    skillLevels: {
      familiar: 'Familiar',
      working: 'Working knowledge',
      proficient: 'Proficient',
      expert: 'Expert',
    },
    toolsTitle: 'Tools',
    toolGroups: {
      workstation: 'Workstation',
      'editor-shell': 'Editor and shell',
      'command-line': 'Command line tools',
      'homelab-hardware': 'Homelab hardware',
      'homelab-platform': 'Homelab platform',
    },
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
    navContact: 'Kontakt',
    contactTitle: 'Kontakt',
    contactLead:
      'Schreiben Sie mir zu einem Projekt, einer Stelle oder einer Frage. Ich antworte per E-Mail.',
    contactFormTitle: 'Nachricht senden',
    contactConsent:
      'Ich willige ein, dass mein Name, meine E-Mail-Adresse und meine Nachricht zur Beantwortung meiner Anfrage verwendet werden. Die Datenschutzerklärung habe ich gelesen.',
    navSkills: 'Fähigkeiten',
    skillsTitle: 'Fähigkeiten und Werkzeuge',
    skillsLead: 'Womit ich arbeite, wie gut ich es kenne und wo es sich zeigt.',
    skillsEmpty: 'Es gibt noch keine Fähigkeiten zu zeigen.',
    skillsOther: 'Weitere',
    skillEvidence: 'Belege',
    certificateExpired: 'abgelaufen',
    skillLevels: {
      familiar: 'Grundkenntnisse',
      working: 'Gute Kenntnisse',
      proficient: 'Sehr gute Kenntnisse',
      expert: 'Expertenwissen',
    },
    toolsTitle: 'Werkzeuge',
    toolGroups: {
      workstation: 'Arbeitsplatz',
      'editor-shell': 'Editor und Shell',
      'command-line': 'Kommandozeilen-Werkzeuge',
      'homelab-hardware': 'Homelab-Hardware',
      'homelab-platform': 'Homelab-Plattform',
    },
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
