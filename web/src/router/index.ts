import { createRouter, type RouteRecordRaw, type RouterHistory, type Router } from 'vue-router'

import { detectPreferredLocale } from '../lib/language'
import { routeTable } from '../lib/routeTable'

/** views maps each routes.json entry's name to the view component that
 *  renders it: a frontend-only concern routes.json has no use for.
 *  router/index.test.ts checks that every name routes.json carries has
 *  an entry here; a name with none falls back to the 404 view below
 *  rather than crashing the app. */
export const views: Record<string, () => Promise<unknown>> = {
  home: () => import('../views/HomeView.vue'),
  projects: () => import('../views/ProjectsView.vue'),
  project: () => import('../views/ProjectView.vue'),
  skills: () => import('../views/SkillsView.vue'),
  contact: () => import('../views/ContactView.vue'),
  imprint: () => import('../views/ImprintView.vue'),
  privacy: () => import('../views/PrivacyView.vue'),
}

const notFoundView = () => import('../views/NotFoundView.vue')

/** NOT_FOUND_ROUTE_NAME is the 404 page's own router name: it answers no
 *  path of its own, so it is deliberately not part of routes.json (see
 *  internal/routes/routes.go) and is the one route this file still
 *  writes by hand instead of deriving from the table. lib/seo.ts has its
 *  own equivalent, NOT_FOUND. */
export const NOT_FOUND_ROUTE_NAME = 'not-found'

/** routePath is the router path pattern for slug, the home page's own
 *  empty slug included. Only the home page ends in a slash: every other
 *  route has the exact /<code>/<page> path govue serves (see
 *  web/src/lib/legal.ts). */
export function routePath(slug: string): string {
  return slug === '' ? '/:locale(de|en)/' : `/:locale(de|en)/${slug}`
}

/** pageRoutes builds one vue-router route per routes.json entry: adding a
 *  page there is now enough to route to it here too, as long as a
 *  matching entry also exists in views above (router/index.test.ts is
 *  the check for that). Exported for that test. */
export const pageRoutes: RouteRecordRaw[] = routeTable.map((entry) => ({
  path: routePath(entry.slug),
  name: entry.name,
  component: views[entry.name] ?? notFoundView,
}))

const routes: RouteRecordRaw[] = [
  ...pageRoutes,
  {
    path: '/:locale(de|en)/:pathMatch(.*)*',
    name: NOT_FOUND_ROUTE_NAME,
    component: notFoundView,
  },
  {
    // No locale prefix at all, "/" included: redirected to the preferred
    // locale's home page, the same rule the server applies to "/" itself.
    path: '/:pathMatch(.*)*',
    redirect: () => `/${detectPreferredLocale(navigatorLanguages())}/`,
  },
]

/** navigatorLanguages reads the browser's language preference, or an empty
 *  list when run outside a browser, such as the prerender script. */
function navigatorLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') {
    return []
  }
  return navigator.languages ?? [navigator.language]
}

/** createAppRouter builds the router over history, so the client supplies
 *  a browser history and the prerender script supplies a memory one. */
export function createAppRouter(history: RouterHistory): Router {
  return createRouter({ history, routes })
}
