<script setup lang="ts">
import { GovuePage, useLanguage } from '@ostendorf-cloud/govue'

import { useCopy } from '../lib/copy'

const { locale } = useLanguage()
const copy = useCopy()
</script>

<template>
  <GovuePage width="reading" :title="copy.notFoundTitle" :lead="copy.notFoundLead">
    <p>
      <router-link
        class="text-accent-text hover:underline"
        :to="{ name: 'home', params: { locale } }"
      >
        {{ copy.notFoundBack }}
      </router-link>
    </p>
  </GovuePage>
</template>
