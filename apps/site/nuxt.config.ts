// SPDX-License-Identifier: Apache-2.0

import { defaultLocale, readSettings } from './shared/settings'

// The addresses are build-time settings, read in one place: shared/settings.ts.
const settings = readSettings(process.env)
// The site ostendorf.dev. A static site: every page is rendered to HTML at build time.
export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },
  telemetry: false,

  // The shared UI library.
  extends: ['@ostendorf-cloud/ui'],

  modules: ['@nuxt/eslint', '@nuxtjs/i18n'],

  // The tokens of the site, loaded after the layer. They override the defaults of the library.
  css: ['~/assets/css/site.css'],

  typescript: { strict: true, typeCheck: false },

  devServer: { host: '127.0.0.1', port: 3000 },

  runtimeConfig: { public: { ...settings } },

  nitro: {
    // `task dev`: the API runs on its own port, and the site asks the same origin for `/api`, as the
    // cluster and `task up` do. The proxy strips the prefix, because the API serves `/v1/...`.
    devProxy: { '/api': 'http://127.0.0.1:8080' },
    prerender: {
      // The root page that leads to a language, the two files for search engines and the page for
      // an unknown address. The pages of the languages are found through their links.
      routes: ['/index.html', '/en-US', '/de-DE', '/en-US/contact', '/de-DE/contact', '/robots.txt', '/sitemap.xml', '/404.html'],
      failOnError: true,
    },
  },

  app: {
    head: {
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
    },
  },

  i18n: {
    strategy: 'prefix',
    defaultLocale,
    baseUrl: settings.siteUrl,
    locales: [
      { code: 'en-US', language: 'en-US', name: 'English', file: 'en-US.json' },
      { code: 'de-DE', language: 'de-DE', name: 'Deutsch', file: 'de-DE.json' },
    ],
    // First visit: the path, then the stored choice, then the browser, then the default.
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'ostendorf_dev_locale',
      cookieSecure: !import.meta.dev,
      redirectOn: 'root',
      alwaysRedirect: false,
      fallbackLocale: defaultLocale,
    },
  },
})
