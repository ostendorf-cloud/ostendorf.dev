import { inject, type InjectionKey } from 'vue'

/** The operator of the site, as the imprint and the privacy text name them. The facts are
 *  not in this repository: the frontend server writes them into a meta tag of every page at
 *  start, from the deployment's OPERATOR_ variables, through govue's operator package.
 *  The field names are the JSON tags of that package's Operator type. */
export interface Operator {
  name: string
  street: string
  postalCode: string
  city: string
  email: string
  country?: string
  phone?: string
  representative?: string
  register?: string
  vatId?: string
  contentResponsible?: string
  dataProtection?: string
}

/** The meta tag the server fills. cmd/frontend/site.go replaces OPERATOR_PLACEHOLDER in
 *  the content attribute, and prerender.ts writes the tag with it. The two must agree. */
export const OPERATOR_META_NAME = 'operator'
export const OPERATOR_PLACEHOLDER = '__OSTENDORF_DEV_OPERATOR__'

const REQUIRED = ['name', 'street', 'postalCode', 'city', 'email'] as const
const OPTIONAL = [
  'country',
  'phone',
  'representative',
  'register',
  'vatId',
  'contentResponsible',
  'dataProtection',
] as const

/** parseOperator reads the content of the meta tag. It returns null for anything else than
 *  an object with the five required strings, among them the unreplaced placeholder of a
 *  build served without the server. An optional value that is not a non empty string is
 *  left out, so its line stays out of the page. A page script must not throw. */
export function parseOperator(content: string | null | undefined): Operator | null {
  if (!content) {
    return null
  }
  let data: unknown
  try {
    data = JSON.parse(content)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) {
    return null
  }
  const record = data as Record<string, unknown>
  const found: Record<string, string> = {}
  for (const key of REQUIRED) {
    const value = record[key]
    if (typeof value !== 'string' || value.trim() === '') {
      return null
    }
    found[key] = value
  }
  for (const key of OPTIONAL) {
    const value = record[key]
    if (typeof value === 'string' && value.trim() !== '') {
      found[key] = value
    }
  }
  return found as unknown as Operator
}

/** readOperator is the operator of the document, or null when its page carries none. */
export function readOperator(doc: Document): Operator | null {
  const tag = doc.querySelector(`meta[name="${OPERATOR_META_NAME}"]`)
  return parseOperator(tag?.getAttribute('content'))
}

/** phoneHref is the tel: link of a phone number as written: digits and a leading plus
 *  only, so spaces, slashes and brackets of the written form stay out of the link. */
export function phoneHref(phone: string): string {
  const trimmed = phone.trim()
  const digits = trimmed.replace(/\D/g, '')
  return `tel:${trimmed.startsWith('+') ? '+' : ''}${digits}`
}

/** operatorKey carries the operator from main.ts to the legal texts. */
export const operatorKey: InjectionKey<Operator | null> = Symbol('operator')

/** useOperator is the operator the app was started with. It is null in the prerender, which
 *  has no operator, and in a build served without the server. The legal texts then leave the
 *  facts out instead of printing a placeholder. */
export function useOperator(): Operator | null {
  return inject(operatorKey, null)
}

/** What this site keeps in the visitor's browser, named in the privacy text. It sets no
 *  cookie. The theme key equals govue's THEME_STORAGE_KEY, and a test keeps the two equal. */
export const storage = {
  themeKey: 'govue-theme',
} as const
