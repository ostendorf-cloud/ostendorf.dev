// SPDX-License-Identifier: Apache-2.0

import { startPage } from '#ui/start-page'
import { startOptions } from '../../../shared/start-page'

export default defineEventHandler((event) => {
  setHeader(event, 'Content-Type', 'text/html; charset=utf-8')
  const config = useRuntimeConfig(event)
  return startPage({
    ...startOptions(config.app.baseURL, config.public.siteUrl),
    title: 'Privacy policy / Datenschutzerklärung',
    path: '/privacy',
  })
})
