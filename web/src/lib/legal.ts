import { legalRouteDefs, type RouteDef } from '@ostendorf-cloud/govue'

/** The public routes govue's sitemap and the legal check are built from:
 *  the home page and the legal pages, without terms: the site sells
 *  nothing and has none. legal.test.ts proves this list and
 *  internal/routes/routes.json name the same pages. */
export const siteRouteDefs: RouteDef[] = [{ path: '/', public: true }, ...legalRouteDefs({})]
