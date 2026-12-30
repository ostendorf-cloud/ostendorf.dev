<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
defineProps<{ items: readonly string[] }>()

const { t } = useI18n()
const copy = useTemplateRef('copy')
const id = useId()
const expanded = ref(false)
const overflow = ref(false)
let observer: ResizeObserver | undefined

function measure() {
  const element = copy.value
  if (element && !expanded.value) overflow.value = element.scrollHeight > element.clientHeight + 1
}

onMounted(() => {
  observer = new ResizeObserver(measure)
  if (copy.value) observer.observe(copy.value)
})
onUpdated(measure)
onUnmounted(() => observer?.disconnect())
</script>

<template>
  <div class="stack-extras">
    <p :id="id" ref="copy" :data-expanded="expanded ? '' : undefined">
      <strong>{{ t('stack.also') }}</strong> {{ items.join(', ') }}
    </p>
    <UiButton
      v-if="overflow || expanded"
      variant="link"
      class="mt-1 h-11 px-0"
      :aria-expanded="expanded"
      :aria-controls="id"
      @click="expanded = !expanded"
    >
      {{ expanded ? t('stack.showFewer') : t('stack.showAll') }}
    </UiButton>
  </div>
</template>
