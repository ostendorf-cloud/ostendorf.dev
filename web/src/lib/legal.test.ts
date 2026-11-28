import { describe, expect, it } from 'vitest'

import { siteRouteDefs } from './legal'
import { routeTable } from './routeTable'

// siteRouteDefs feeds govue's sitemap, which govue-check-legal compares with
// the pages it finds. It has to name every page routes.json lists.
describe('siteRouteDefs', () => {
  it('lists every page of the route table and nothing else', () => {
    const want = routeTable.map((entry) => (entry.slug === '' ? '/' : `/${entry.slug}`)).sort()
    const got = siteRouteDefs.map((def) => def.path).sort()

    expect(got).toEqual(want)
  })

  it('marks every page public', () => {
    for (const def of siteRouteDefs) {
      expect(def.public, `${def.path} is not public`).toBe(true)
    }
  })
})
