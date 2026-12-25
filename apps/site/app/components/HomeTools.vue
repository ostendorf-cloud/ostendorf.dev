<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { Pause, Play } from '@lucide/vue'
import { toolRows } from '../../shared/tools'

// Three rows of tiles that glide in opposite directions without an end. Each row is written twice,
// so the second copy follows the first. The second one is hidden from assistive technology. The
// movement is in the token file: it stops on hover and with the button, and with reduced motion the
// tiles stand still and wrap. They also do while a tile has the focus of the keyboard, so the
// focused one is in view.
const { t } = useI18n()
const paused = ref(false)
</script>

<template>
  <section id="tools" class="border-t bg-muted">
    <div class="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <h2 class="text-3xl font-semibold tracking-tight sm:text-4xl">{{ t('tools.heading') }}</h2>
        <UiButton variant="outline" class="motion-reduce:hidden" @click="paused = !paused">
          <component :is="paused ? Play : Pause" aria-hidden="true" />
          {{ paused ? t('tools.play') : t('tools.pause') }}
        </UiButton>
      </div>

      <div class="mt-10 flex flex-col gap-1" :data-paused="paused ? 'true' : undefined">
        <div v-for="(row, index) in toolRows" :key="index" class="tool-row">
          <div class="tool-track">
            <ul v-for="copy in 2" :key="copy" class="tool-copy" :aria-hidden="copy === 2 ? 'true' : undefined">
              <li v-for="tool in row" :key="tool.skill">
                <ToolTile :tool="tool" :copy="copy === 2" />
              </li>
            </ul>
          </div>
        </div>
      </div>

      <p class="mt-8 text-sm text-muted-foreground">{{ t('tools.trademarks') }}</p>
    </div>
  </section>
</template>
