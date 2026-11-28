<script setup lang="ts">
import { computed } from 'vue'
import { GovueFooter } from '@ostendorf-cloud/govue'

import { useCopy } from '../lib/copy'

// No link to simon-ostendorf.de or ostendorf.tech here, on purpose: see
// AGENTS.md for the decision and its reasoning. simon-ostendorf.de is
// the hub that already carries the outbound links between all three
// sites, so this footer does not restate them.
const copy = useCopy()
const note = computed(() => copy.value.note(new Date().getFullYear()))
</script>

<template>
  <!-- The imprint and the privacy page, in the active language: govue's
       build check (govue-check-legal) fails a prerendered page without them. -->
  <GovueFooter :legal="['imprint', 'privacy']" :note="note" />
</template>
