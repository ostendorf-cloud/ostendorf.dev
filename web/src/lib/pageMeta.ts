import { onBeforeUnmount, onMounted, watchEffect } from 'vue'

import { fullTitle, type PageMeta, type PageRoute } from './seo'

/** The head tags that name a page's own URL: the canonical link, the hreflang
 *  alternates and og:url. */
const URL_TAGS: readonly { selector: string; attribute: 'href' | 'content' }[] = [
  { selector: 'link[rel="canonical"]', attribute: 'href' },
  { selector: 'link[rel="alternate"][hreflang]', attribute: 'href' },
  { selector: 'meta[property="og:url"]', attribute: 'content' },
]

/** usePageMeta sets the browser tab title and the meta description from
 *  source while the page is shown, and puts back what it found when the page
 *  goes. The prerender writes both into the head already, so it only acts
 *  after mount, in the browser: a data page needs it for the title of a
 *  project it learns from the API, and for the way back to the index.
 *
 *  search is the query string, with its question mark, that makes the page's
 *  URL the one of its own content, or an empty string while the page shows
 *  the shell. The canonical link, the alternates and og:url then name that
 *  URL, so a crawler that runs scripts does not take the page for a copy of
 *  the shell. */
export function usePageMeta(
  route: PageRoute,
  source: () => PageMeta,
  search: () => string = () => '',
): void {
  onMounted(() => {
    const tag = document.head.querySelector<HTMLMetaElement>('meta[name="description"]')
    const before = { title: document.title, description: tag?.content }
    const urls = URL_TAGS.flatMap(({ selector, attribute }) =>
      [...document.head.querySelectorAll<HTMLElement>(selector)].flatMap((element) => {
        const value = element.getAttribute(attribute)
        return value === null ? [] : [{ element, attribute, value }]
      }),
    )

    watchEffect(() => {
      const meta = source()
      document.title = fullTitle(route, meta)
      if (tag) {
        tag.content = meta.description
      }
      const query = search()
      for (const { element, attribute, value } of urls) {
        element.setAttribute(attribute, value + query)
      }
    })

    onBeforeUnmount(() => {
      document.title = before.title
      if (tag && before.description !== undefined) {
        tag.content = before.description
      }
      for (const { element, attribute, value } of urls) {
        element.setAttribute(attribute, value)
      }
    })
  })
}
