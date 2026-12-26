// SPDX-License-Identifier: Apache-2.0

import { defaultLocale, languages } from './settings'

export function startOptions(baseURL: string, siteUrl: string) {
  const base = baseURL.replace(/\/+$/, '')
  return { locales: languages, defaultLocale, base, siteUrl, icon: `${base}/favicon.svg` }
}
