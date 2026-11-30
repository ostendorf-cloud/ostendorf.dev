<script setup lang="ts">
import { GovueLegalPage, useLanguage } from '@ostendorf-cloud/govue'

import PrivacyTextDe from '../legal/PrivacyTextDe.vue'
import PrivacyTextEn from '../legal/PrivacyTextEn.vue'

// The site's own privacy text. It follows ostendorf.tech and lives per
// language in legal/. Each statement is checked against the code and
// docs/analytics.md. Hosting, retention, the ingress log and the legal basis
// are the operator's own promise, not properties of the code. Change the texts
// only together with docs/analytics.md and web/AGENTS.md, "The legal texts
// follow ostendorf.tech".
// No navigate prop: the language switch is a full page load, every language
// is its own prerendered page with its own head.
const { locale } = useLanguage()
</script>

<template>
  <GovueLegalPage page="privacy" :skip-link="false" :back-href="`/${locale}/`">
    <PrivacyTextDe v-if="locale === 'de'" />
    <PrivacyTextEn v-else />
  </GovueLegalPage>
</template>
