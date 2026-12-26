<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import {
  cloudflarePlaceholder,
  hetznerHostingPlaceholder,
  hetznerMailPlaceholder,
  operatorPlaceholders,
  selfHostingPlaceholder,
} from '#ui/operator'

const { t, locale } = useI18n()
const switchLocalePath = useSwitchLocalePath()

usePageHead('/privacy', 'privacy.metaTitle', 'privacy.metaDescription')
</script>

<template>
  <CustomLegalPage
    :title="t('privacy.title')"
    :locale="locale"
    :operator="operatorPlaceholders"
    :missing-label="t('legal.missing')"
    :german-to="switchLocalePath('de-DE')"
  >
    <LegalHosting
      :locale="locale"
      :self-hosting="selfHostingPlaceholder"
      :hetzner-hosting="hetznerHostingPlaceholder"
    />
    <LegalCloudflare :locale="locale" :cloudflare="cloudflarePlaceholder" />
    <LegalController :locale="locale" :operator="operatorPlaceholders" />
    <LegalRights :locale="locale" />
    <LegalEncryption :locale="locale" :cloudflare="cloudflarePlaceholder" />
    <LegalLocalStorage :locale="locale" />
    <LegalServerLogs
      :locale="locale"
      :self-hosting="selfHostingPlaceholder"
      :hetzner-hosting="hetznerHostingPlaceholder"
    />
    <section class="flex flex-col gap-3">
      <h2 class="text-xl font-semibold">{{ t('privacy.links.title') }}</h2>
      <p>{{ t('privacy.links.providers') }}</p>
      <p>{{ t('privacy.links.navigation') }}</p>
      <p>{{ t('privacy.links.email') }}</p>
    </section>
    <LegalContact :locale="locale" :hetzner-mail="hetznerMailPlaceholder" />
  </CustomLegalPage>
</template>
