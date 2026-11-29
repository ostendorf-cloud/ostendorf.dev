import { onBeforeUnmount, onMounted, watchEffect } from 'vue'
import { useLanguage } from '@ostendorf-cloud/govue'

import type { Locale } from './language'
import { fullTitle, pageUrls, type PageMeta, type PageRoute } from './seo'

/** usePageMeta sets the browser tab title and the meta description from
 *  source while the page is shown, and puts back what it found when the page
 *  goes. The prerender writes both into the head already, so it only acts
 *  after mount, in the browser: a data page needs it for the title of a
 *  project it learns from the API, and for the way back to the index.
 *
 *  The canonical link, the hreflang alternates and og:url are set from the
 *  route, not from the head at mount: a client side navigation leaves the head
 *  of the previous page in place. search is the query string, with its
 *  question mark, that makes the page's URL the one of its own content, or an
 *  empty string while the page shows the shell, so a crawler that runs
 *  scripts does not take the page for a copy of the shell. Only tags the head
 *  already has are written. */
export function usePageMeta(
  route: PageRoute,
  source: () => PageMeta,
  search: () => string = () => '',
): void {
  const { locale } = useLanguage()

  onMounted(() => {
    const tag = document.head.querySelector<HTMLMetaElement>('meta[name="description"]')
    const before = { title: document.title, description: tag?.content }
    const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    const alternates = [
      ...document.head.querySelectorAll<HTMLLinkElement>('link[rel="alternate"][hreflang]'),
    ]
    const ogUrl = document.head.querySelector<HTMLMetaElement>('meta[property="og:url"]')
    const urlsBefore = {
      canonical: canonical?.getAttribute('href'),
      alternates: alternates.map((link) => link.getAttribute('href')),
      ogUrl: ogUrl?.getAttribute('content'),
    }

    watchEffect(() => {
      const meta = source()
      document.title = fullTitle(route, meta)
      if (tag) {
        tag.content = meta.description
      }

      const urls = pageUrls(locale.value as Locale, route, search())
      canonical?.setAttribute('href', urls.canonical)
      for (const link of alternates) {
        const href = urls.alternates[link.getAttribute('hreflang') ?? '']
        if (href !== undefined) {
          link.setAttribute('href', href)
        }
      }
      ogUrl?.setAttribute('content', urls.ogUrl)
    })

    onBeforeUnmount(() => {
      document.title = before.title
      if (tag && before.description !== undefined) {
        tag.content = before.description
      }
      restore(canonical, 'href', urlsBefore.canonical)
      alternates.forEach((link, i) => restore(link, 'href', urlsBefore.alternates[i]))
      restore(ogUrl, 'content', urlsBefore.ogUrl)
    })
  })
}

function restore(element: Element | null, attribute: string, value: string | null | undefined) {
  if (element && value !== null && value !== undefined) {
    element.setAttribute(attribute, value)
  }
}
