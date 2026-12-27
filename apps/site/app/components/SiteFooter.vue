<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
const { t } = useI18n()
const settings = useSiteSettings()
const year = useCopyrightYear()
</script>

<template>
  <CustomSiteFooter
    class="site-footer"
    container-class="frame"
    :copyright="t('footer.copyright', { year })"
    :repository-url="settings.repositoryUrl"
    :imprint-url="settings.imprintUrl"
    :privacy-url="settings.privacyUrl"
    :repository-label="t('footer.repository')"
    :docs-label="t('work.links.docs')"
    :imprint-label="t('footer.imprint')"
    :privacy-label="t('footer.privacy')"
    :links-label="t('footer.label')"
    :legal-label="t('footer.legalLabel')"
  />
</template>
