// SPDX-License-Identifier: Apache-2.0

import { defaultLocale, languages, readSettings } from './shared/settings'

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

  // The font of the site, bundled, so the site serves it itself. Then the tokens of the site, loaded
  // after the layer. They override the defaults of the library.
  css: ['@fontsource-variable/figtree', '~/assets/css/site.css'],

  typescript: { strict: true, typeCheck: false },

  devServer: { host: '127.0.0.1', port: 3000 },

  runtimeConfig: { public: { ...settings } },

  nitro: {
    devProxy: {
      // The API of `task dev`. It serves its routes with and without this prefix.
      '/api': { target: 'http://127.0.0.1:8080/api' },
    },
    prerender: {
      // The footer addresses are set at run time, so the crawler cannot discover the legal pages.
      routes: [
        '/index.html',
        '/en-US',
        '/de-DE',
        '/projects/index.html',
        '/cv/index.html',
        '/imprint/index.html',
        '/privacy/index.html',
        '/en-US/projects',
        '/de-DE/projects',
        '/en-US/cv',
        '/de-DE/cv',
        '/en-US/imprint',
        '/de-DE/imprint',
        '/en-US/privacy',
        '/de-DE/privacy',
        '/robots.txt',
        '/sitemap.xml',
        '/404.html',
      ],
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
    locales: languages.map(({ code, name }) => ({ code, name, language: code, file: `${code}.json` })),
    detectBrowserLanguage: false,
  },
})
