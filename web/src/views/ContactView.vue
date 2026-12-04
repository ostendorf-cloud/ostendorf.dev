<script setup lang="ts">
import { useRouter } from 'vue-router'
import { createClient, GovueContactForm, GovuePage, useLanguage } from '@ostendorf-cloud/govue'

import { useCopy } from '../lib/copy'
import type { Locale } from '../lib/language'
import { usePageMeta } from '../lib/pageMeta'
import { pageMeta } from '../lib/seo'

// The form, the proof of work and its worker are govue's. The site adds the
// copy and the consent text only. The consent and form texts are drafts until
// the owner has reviewed them.
const { locale } = useLanguage()
const copy = useCopy()
const router = useRouter()
usePageMeta('contact', () => pageMeta(locale.value as Locale, 'contact'))

// No cookie goes to the contact routes and none comes back: the form is
// stateless, so the client omits credentials and carries no CSRF token.
const client = createClient({ credentials: 'omit' })

const privacyHref = () => router.resolve({ name: 'privacy', params: { locale: locale.value } }).href
</script>

<template>
  <GovuePage width="shell" :title="copy.contactTitle" :lead="copy.contactLead">
    <GovueContactForm
      :client="client"
      :privacy-href="privacyHref()"
      require-consent
      :consent-label="copy.contactConsent"
    >
      <template #title>{{ copy.contactFormTitle }}</template>
    </GovueContactForm>
  </GovuePage>
</template>
