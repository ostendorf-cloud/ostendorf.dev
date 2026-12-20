// SPDX-License-Identifier: Apache-2.0

import {
  characterCount,
  ContactError,
  createContactClient,
  describeError,
  fieldKeys,
  formFields,
  genericKey,
  limits,
  solverKey,
  type FormField,
  type LimitedField,
} from '../utils/contact'
import { ChallengeError, createChallengeSolver } from '../utils/pow'

export type ContactPhase = 'idle' | 'solving' | 'sending' | 'sent' | 'unavailable'

// The state and the steps of the contact form. The component shows them and holds no logic. The
// requests go through shared/contact.ts, never from the component.
export function useContactForm() {
  const { t, locale } = useI18n()
  const baseURL = useRuntimeConfig().app.baseURL

  const values = reactive({ name: '', email: '', message: '', consent: false, website: '' })
  const fieldErrors = ref<Partial<Record<FormField, string>>>({})
  const problem = ref('')
  const phase = ref<ContactPhase>('idle')

  const client = createContactClient({ base: `${baseURL}api` })
  const solver = createChallengeSolver({ fetchChallenge: (signal) => client.createChallenge(signal) })
  onBeforeUnmount(() => solver.dispose())

  const busy = computed(() => phase.value === 'solving' || phase.value === 'sending')

  function fieldText(code: keyof typeof fieldKeys, field: FormField): string {
    const max = field in limits ? limits[field as LimitedField] : 0
    return t(fieldKeys[code], { max })
  }

  function validate(): boolean {
    const errors: Partial<Record<FormField, string>> = {}
    for (const field of ['name', 'email', 'message'] as const) {
      const value = values[field]
      if (value.trim() === '') errors[field] = fieldText('required', field)
      else if (characterCount(value) > limits[field]) errors[field] = fieldText('too_long', field)
    }
    if (!values.consent) errors.consent = fieldText('consent_required', 'consent')
    fieldErrors.value = errors
    return Object.keys(errors).length === 0
  }

  function fail(error: unknown): void {
    if (error instanceof ContactError) {
      if (error.code === 'not_configured') {
        phase.value = 'unavailable'
        return
      }
      const named = formFields.filter((field) => error.fields[field] !== undefined)
      if (error.code === 'validation_failed' && named.length > 0) {
        fieldErrors.value = Object.fromEntries(
          named.map((field) => [field, fieldText(error.fields[field]!, field)]),
        )
        return
      }
      const { key, wait } = describeError(error)
      problem.value = t(key, { wait: wait ? t(wait.key, { n: wait.n }) : '' })
      return
    }
    if (error instanceof ChallengeError) {
      if (error.kind !== 'aborted') problem.value = t(solverKey)
      return
    }
    problem.value = t(genericKey)
  }

  /** Starts the challenge on the first focus, so it is solved by the time the visitor sends. */
  function prepare(): void {
    if (phase.value !== 'idle') return
    solver.prepare().catch((error: unknown) => {
      // Only a form that is not set up changes the page here. Another failure comes again on send.
      if (error instanceof ContactError && error.code === 'not_configured') phase.value = 'unavailable'
    })
  }

  async function submit(): Promise<boolean> {
    problem.value = ''
    fieldErrors.value = {}
    if (!validate()) return false
    phase.value = 'solving'
    try {
      const proof = await solver.solved()
      phase.value = 'sending'
      await client.createMessage({
        name: values.name,
        email: values.email,
        message: values.message,
        consent: values.consent,
        language: locale.value.startsWith('de') ? 'de' : 'en',
        website: values.website,
        proof,
      })
    } catch (error) {
      // The solution is spent whatever the answer was.
      phase.value = 'idle'
      fail(error)
      if (phase.value === 'idle') prepare()
      return false
    }
    phase.value = 'sent'
    return true
  }

  function reset(): void {
    values.name = ''
    values.email = ''
    values.message = ''
    values.consent = false
    values.website = ''
    fieldErrors.value = {}
    problem.value = ''
    phase.value = 'idle'
  }

  return { values, fieldErrors, problem, phase, busy, prepare, submit, reset }
}
