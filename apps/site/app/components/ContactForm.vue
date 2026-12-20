<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
// The form of the contact page. It shows the state of useContactForm and holds no logic of its own.
const { t } = useI18n()
const links = useSiteLinks()
const form = useContactForm()
const { values, fieldErrors, problem, phase, busy } = form

const ids = {
  name: useId(),
  email: useId(),
  message: useId(),
  consent: useId(),
  honeypot: useId(),
}
const formEl = ref<HTMLFormElement | null>(null)
const statusEl = ref<HTMLElement | null>(null)
const problemEl = ref<HTMLElement | null>(null)

const status = computed(() => {
  if (phase.value === 'sent') return t('contact.success')
  if (phase.value === 'solving') return t('contact.solving')
  if (phase.value === 'sending') return t('contact.sending')
  return ''
})

const linkClass =
  'font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none rounded-sm'

// After a send, focus goes to where the visitor has to look next: the success text, the first
// field with an error or the failure text.
async function onSubmit(): Promise<void> {
  const sent = await form.submit()
  await nextTick()
  if (sent) {
    statusEl.value?.focus()
    return
  }
  const invalid = formEl.value?.querySelector<HTMLElement>('[aria-invalid="true"]')
  if (invalid) invalid.focus()
  else problemEl.value?.focus()
}

async function another(): Promise<void> {
  form.reset()
  await nextTick()
  formEl.value?.querySelector<HTMLElement>('input[name="name"]')?.focus()
}
</script>

<template>
  <section class="flex flex-col gap-4" :aria-labelledby="ids.name + '-title'">
    <h2 :id="ids.name + '-title'" class="text-xl font-semibold">{{ t('contact.formTitle') }}</h2>

    <!-- Always in the page, so a change of its text is announced. It takes focus after a send,
         because the form that had it is gone by then. -->
    <p
      ref="statusEl"
      role="status"
      aria-live="polite"
      tabindex="-1"
      :class="status ? 'text-base' : 'sr-only'"
    >
      {{ status }}
    </p>

    <div v-if="phase === 'unavailable'" class="flex flex-col gap-2" data-testid="unavailable">
      <p role="alert">{{ t('contact.unavailable') }}</p>
      <p v-if="links.email && links.emailAddress" :data-ss-any="links.emailAddress">
        {{ t('contact.unavailableOther') }}
        <a :class="linkClass" :href="links.email">{{ links.emailAddress }}</a>
      </p>
    </div>

    <div v-else-if="phase === 'sent'" class="flex flex-col items-start gap-2">
      <UiButton variant="secondary" @click="another">{{ t('contact.another') }}</UiButton>
    </div>

    <form
      v-else
      ref="formEl"
      class="relative flex flex-col gap-5"
      novalidate
      :aria-labelledby="ids.name + '-title'"
      :aria-busy="busy ? 'true' : undefined"
      @focusin="form.prepare()"
      @submit.prevent="onSubmit"
    >
      <UiField>
        <UiFieldLabel :for="ids.name">{{ t('contact.field.name') }}</UiFieldLabel>
        <UiInput
          :id="ids.name"
          v-model="values.name"
          name="name"
          autocomplete="name"
          required
          :disabled="busy"
          :aria-invalid="fieldErrors.name ? 'true' : undefined"
          :aria-describedby="fieldErrors.name ? ids.name + '-error' : undefined"
        />
        <UiFieldError v-if="fieldErrors.name" :id="ids.name + '-error'">{{ fieldErrors.name }}</UiFieldError>
      </UiField>

      <UiField>
        <UiFieldLabel :for="ids.email">{{ t('contact.field.email') }}</UiFieldLabel>
        <UiInput
          :id="ids.email"
          v-model="values.email"
          type="email"
          name="email"
          autocomplete="email"
          inputmode="email"
          required
          :disabled="busy"
          :aria-invalid="fieldErrors.email ? 'true' : undefined"
          :aria-describedby="fieldErrors.email ? ids.email + '-error' : undefined"
        />
        <UiFieldError v-if="fieldErrors.email" :id="ids.email + '-error'">{{ fieldErrors.email }}</UiFieldError>
      </UiField>

      <UiField>
        <UiFieldLabel :for="ids.message">{{ t('contact.field.message') }}</UiFieldLabel>
        <UiTextarea
          :id="ids.message"
          v-model="values.message"
          name="message"
          rows="6"
          required
          :disabled="busy"
          :aria-invalid="fieldErrors.message ? 'true' : undefined"
          :aria-describedby="fieldErrors.message ? ids.message + '-error' : undefined"
        />
        <UiFieldError v-if="fieldErrors.message" :id="ids.message + '-error'">{{
          fieldErrors.message
        }}</UiFieldError>
      </UiField>

      <!-- The honeypot sits off screen and out of the accessibility tree. It is never display none or
           hidden: a bot that skips an invisible field by that test still fills this one. -->
      <div class="absolute -left-[9999px] size-px overflow-hidden" aria-hidden="true">
        <label :for="ids.honeypot">{{ t('contact.field.honeypot') }}</label>
        <input
          :id="ids.honeypot"
          v-model="values.website"
          type="text"
          name="website"
          tabindex="-1"
          autocomplete="off"
        />
      </div>

      <div class="flex flex-col gap-2">
        <div class="flex items-start gap-3">
          <UiCheckbox
            :id="ids.consent"
            v-model="values.consent"
            name="consent"
            class="mt-0.5"
            :disabled="busy"
            :aria-invalid="fieldErrors.consent ? 'true' : undefined"
            :aria-describedby="fieldErrors.consent ? ids.consent + '-error' : undefined"
          />
          <UiLabel :for="ids.consent" class="leading-snug font-normal">{{ t('contact.consent') }}</UiLabel>
        </div>
        <UiFieldError v-if="fieldErrors.consent" :id="ids.consent + '-error'">{{
          fieldErrors.consent
        }}</UiFieldError>
      </div>

      <p v-if="links.privacy" :data-ss-any="links.privacy" class="text-sm text-muted-foreground">
        {{ t('contact.privacyIntro') }}
        <a :class="linkClass" :href="links.privacy" target="_blank" rel="noopener noreferrer"
          >{{ t('contact.privacy') }}<span class="sr-only"> {{ t('footer.newTab') }}</span></a
        >
      </p>

      <div ref="problemEl" role="alert" tabindex="-1" class="text-sm text-destructive">
        <p v-if="problem">{{ t('contact.failure') }} {{ problem }}</p>
      </div>

      <UiButton type="submit" :disabled="busy" class="self-start">{{ t('contact.submit') }}</UiButton>
    </form>
  </section>
</template>
