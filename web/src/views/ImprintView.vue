<script setup lang="ts">
import { GovueLegalPage, useLanguage } from '@ostendorf-cloud/govue'

import ImprintTextDe from '../legal/ImprintTextDe.vue'
import ImprintTextEn from '../legal/ImprintTextEn.vue'

// The site's own imprint text. govue supplies the page shell and no words.
// The texts follow ostendorf.tech and live per language in legal/, the facts
// in legal/operator.ts, which the privacy text shares. See web/AGENTS.md,
// "The legal texts follow ostendorf.tech".
// There is no dispute resolution section, on purpose.
// No navigate prop: the language switch is a full page load, every language
// is its own prerendered page with its own head.
const { locale } = useLanguage()
</script>

<template>
  <GovueLegalPage page="imprint" :skip-link="false" :back-href="`/${locale}/`">
    <ImprintTextDe v-if="locale === 'de'" />
    <ImprintTextEn v-else />
  </GovueLegalPage>
</template>
