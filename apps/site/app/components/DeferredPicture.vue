<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
// Reserve the same space with or without scripts. Only mount the interactive
// version when it is close enough to be seen.
const near = useNearViewport(useTemplateRef('picture'))
</script>

<template>
  <div ref="picture">
    <slot v-if="near && $slots.expanded" name="expanded" />
    <picture v-else class="block">
      <source
        v-if="!near"
        media="(scripting: enabled)"
        srcset="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
      />
      <slot />
    </picture>
  </div>
</template>
