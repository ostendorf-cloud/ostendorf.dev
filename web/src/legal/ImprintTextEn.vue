<script setup lang="ts">
import { phoneHref, useOperator } from './operator'

// Null without the server's meta tag, the prerender included. The facts then stay out.
const operator = useOperator()
</script>

<template>
  <div class="flex flex-col gap-6 text-text">
    <p class="text-text-muted">
      This English text is a convenience translation. The German version is the legally binding one.
      <a class="text-accent-text hover:underline" href="/de/imprint" lang="de" hreflang="de"
        >View the German version</a
      >
    </p>

    <p v-if="!operator" role="status">
      The details of the operator of this website are inserted when the page loads and are not
      available right now. Please reload the page with JavaScript enabled.
    </p>

    <template v-else>
      <section class="flex flex-col gap-3">
        <p>
          {{ operator.name }}<br />
          {{ operator.street }}<br />
          {{ operator.postalCode }} {{ operator.city
          }}<template v-if="operator.country">, {{ operator.country }}</template>
        </p>
        <p v-if="operator.representative">Represented by: {{ operator.representative }}</p>
        <p v-if="operator.register">Register: {{ operator.register }}</p>
      </section>

      <section class="flex flex-col gap-3">
        <h2 class="text-xl font-semibold text-text">Contact</h2>
        <p>
          <template v-if="operator.phone"
            >Phone:
            <a class="text-accent-text hover:underline" :href="phoneHref(operator.phone)">{{
              operator.phone
            }}</a><br
          /></template>
          Email:
          <a class="text-accent-text hover:underline" :href="`mailto:${operator.email}`">{{
            operator.email
          }}</a>
        </p>
      </section>

      <section v-if="operator.vatId" class="flex flex-col gap-3">
        <h2 class="text-xl font-semibold text-text">VAT ID</h2>
        <p>VAT identification number per Section 27a of the German VAT Act: {{ operator.vatId }}</p>
      </section>

      <section class="flex flex-col gap-3">
        <h2 class="text-xl font-semibold text-text">
          Editorially responsible under Section 18(2) of the German Interstate Media Treaty (MStV)
        </h2>
        <p>
          {{ operator.contentResponsible ?? operator.name }}<br />
          {{ operator.street }}<br />
          {{ operator.postalCode }} {{ operator.city
          }}<template v-if="operator.country">, {{ operator.country }}</template>
        </p>
      </section>
    </template>
  </div>
</template>
