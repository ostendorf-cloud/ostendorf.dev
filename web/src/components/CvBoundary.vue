<script setup lang="ts">
import { GovueEmptyState, GovueSkeleton } from '@ostendorf-cloud/govue'

import { useCopy } from '../lib/copy'
import type { CvDocument, CvState } from '../lib/cv'

// The one place a data page decides between its three states, so the skills
// view shows the same loading line and the same neutral placeholder as the
// projects views. ADR 0001: a 503 or a network failure is not an error the
// visitor can act on, so it is not styled as one.
defineProps<{ state: CvState }>()

defineSlots<{ default(props: { document: CvDocument }): unknown }>()

const copy = useCopy()
</script>

<template>
  <slot v-if="state.status === 'ready'" :document="state.document" />
  <GovueEmptyState
    v-else-if="state.status === 'unavailable'"
    :title="copy.dataUnavailableTitle"
    :description="copy.dataUnavailableText"
  />
  <div v-else role="status" aria-busy="true">
    <span class="sr-only">{{ copy.dataLoading }}</span>
    <GovueSkeleton :lines="4" />
  </div>
</template>
