import { legalRouteDefs, type RouteDef } from '@ostendorf-cloud/govue'

/** The public routes govue's sitemap and the legal check are built from:
 *  the home page, the project pages, the skills page, the contact page and the legal pages,
 *  without terms: the
 *  site sells nothing and has none. govue's frontend serves exactly the pages
 *  the sitemap lists, so the project detail shell is listed too. legal.test.ts
 *  proves this list and internal/routes/routes.json name the same pages. */
export const siteRouteDefs: RouteDef[] = [
  { path: '/', public: true },
  { path: '/projects', public: true },
  { path: '/project', public: true },
  { path: '/skills', public: true },
  { path: '/contact', public: true },
  ...legalRouteDefs({}),
]
