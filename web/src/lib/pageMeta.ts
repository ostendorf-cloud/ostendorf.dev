import { onBeforeUnmount, onMounted, watchEffect } from 'vue'

import { fullTitle, type PageMeta, type PageRoute } from './seo'

/** usePageMeta sets the browser tab title and the meta description from
 *  source while the page is shown, and puts back what it found when the page
 *  goes. The prerender writes both into the head already, so it only acts
 *  after mount, in the browser: a data page needs it for the title of a
 *  project it learns from the API, and for the way back to the index. */
export function usePageMeta(route: PageRoute, source: () => PageMeta): void {
  onMounted(() => {
    const tag = document.head.querySelector<HTMLMetaElement>('meta[name="description"]')
    const before = { title: document.title, description: tag?.content }

    watchEffect(() => {
      const meta = source()
      document.title = fullTitle(route, meta)
      if (tag) {
        tag.content = meta.description
      }
    })

    onBeforeUnmount(() => {
      document.title = before.title
      if (tag && before.description !== undefined) {
        tag.content = before.description
      }
    })
  })
}
