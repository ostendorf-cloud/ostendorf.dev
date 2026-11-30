<script setup lang="ts">
import { operator } from './operator'
</script>

<template>
  <div class="flex flex-col gap-6 text-text">
    <p class="text-text-muted">Rechtlich verbindlich ist die deutsche Fassung.</p>

    <section class="flex flex-col gap-3">
      <p>
        {{ operator.name }}<br />
        {{ operator.street }}<br />
        {{ operator.postalCode }} {{ operator.city }}
      </p>
    </section>

    <section class="flex flex-col gap-3">
      <h2 class="text-xl font-semibold text-text">Kontakt</h2>
      <p>
        Telefon:
        <a class="text-accent-text hover:underline" :href="operator.phoneHref">{{
          operator.phone
        }}</a><br />
        E-Mail:
        <a class="text-accent-text hover:underline" :href="`mailto:${operator.email}`">{{
          operator.email
        }}</a>
      </p>
    </section>

    <section class="flex flex-col gap-3">
      <h2 class="text-xl font-semibold text-text">Umsatzsteuer-ID</h2>
      <p>Umsatzsteuer-Identifikationsnummer gemäß §27a Umsatzsteuergesetz: {{ operator.vatId }}</p>
    </section>

    <section class="flex flex-col gap-3">
      <h2 class="text-xl font-semibold text-text">
        Redaktionell verantwortlich nach § 18 Abs. 2 MStV
      </h2>
      <p>
        {{ operator.name }}<br />
        {{ operator.street }}<br />
        {{ operator.postalCode }} {{ operator.city }}
      </p>
    </section>
  </div>
</template>
