// SPDX-License-Identifier: Apache-2.0

import { buildHead } from '../../shared/seo'
import { ogHeight, ogPath, ogWidth } from '../../shared/og'

export function usePageHead(path: string, title: string, description: string) {
  const { t, locale } = useI18n()
  const settings = useSiteSettings()

  useHead(() =>
    buildHead({
      settings,
      locale: locale.value,
      path,
      title: t(title),
      description: t(description),
      image: {
        // The site address holds the base path already.
        url: `${settings.siteUrl}${ogPath(locale.value)}`,
        width: ogWidth,
        height: ogHeight,
        alt: t('meta.imageAlt'),
      },
    }),
  )
}
