<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { BriefcaseBusiness, Cloud, CodeXml, Container, FolderSync, KeyRound, Server, Wrench } from '@lucide/vue'

defineProps<{ name?: string }>()
const icons = new Map(Object.entries({ Cloud, CodeXml, Container, FolderSync, KeyRound, Server, Wrench }))
</script>

<template>
  <component :is="icons.get(name ?? '') ?? BriefcaseBusiness" aria-hidden="true" />
</template>
