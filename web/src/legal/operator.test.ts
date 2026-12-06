import { describe, expect, it } from 'vitest'

import {
  OPERATOR_META_NAME,
  OPERATOR_PLACEHOLDER,
  parseOperator,
  phoneHref,
  readOperator,
} from './operator'
import { fixtureOperator, minimalOperator } from './operator.fixture'

/** metaDocument is a document whose head carries the operator tag with content, the way the
 *  server writes it: JSON, escaped for an attribute, which the parser undoes. */
function metaDocument(content: string): Document {
  const doc = document.implementation.createHTMLDocument('')
  const tag = doc.createElement('meta')
  tag.setAttribute('name', OPERATOR_META_NAME)
  tag.setAttribute('content', content)
  doc.head.append(tag)
  return doc
}

describe('parseOperator', () => {
  it('reads the full operator back', () => {
    expect(parseOperator(JSON.stringify(fixtureOperator))).toEqual(fixtureOperator)
  })

  it('reads an operator with the required fields only', () => {
    expect(parseOperator(JSON.stringify(minimalOperator))).toEqual(minimalOperator)
  })

  it.each([
    ['nothing', undefined],
    ['null', null],
    ['an empty string', ''],
    ['the unreplaced placeholder', OPERATOR_PLACEHOLDER],
    ['a JSON string', '"text"'],
    ['a JSON null', 'null'],
    ['a JSON array', '[]'],
  ])('returns null for %s', (_name, content) => {
    expect(parseOperator(content)).toBeNull()
  })

  it.each(['name', 'street', 'postalCode', 'city', 'email'] as const)(
    'returns null without the required %s',
    (key) => {
      const rest = Object.fromEntries(Object.entries(minimalOperator).filter(([k]) => k !== key))
      expect(parseOperator(JSON.stringify(rest))).toBeNull()
      expect(parseOperator(JSON.stringify({ ...rest, [key]: '  ' }))).toBeNull()
      expect(parseOperator(JSON.stringify({ ...rest, [key]: 7 }))).toBeNull()
    },
  )

  it('leaves out an optional value that is empty or not a string', () => {
    const parsed = parseOperator(
      JSON.stringify({ ...minimalOperator, phone: '', vatId: 3, country: ' ', register: 'R 1' }),
    )

    expect(parsed).toEqual({ ...minimalOperator, register: 'R 1' })
  })

  it('drops a field it does not know', () => {
    const parsed = parseOperator(JSON.stringify({ ...minimalOperator, extra: 'x' }))

    expect(parsed).toEqual(minimalOperator)
  })
})

describe('readOperator', () => {
  it('reads the operator out of the meta tag', () => {
    expect(readOperator(metaDocument(JSON.stringify(fixtureOperator)))).toEqual(fixtureOperator)
  })

  it('keeps a value with markup characters as plain text', () => {
    const hostile = { ...minimalOperator, name: '<b>"Erika" & Co</b>' }

    expect(readOperator(metaDocument(JSON.stringify(hostile)))?.name).toBe('<b>"Erika" & Co</b>')
  })

  it('returns null for a page without the tag', () => {
    expect(readOperator(document.implementation.createHTMLDocument(''))).toBeNull()
  })

  it('returns null for a page that still holds the placeholder', () => {
    expect(readOperator(metaDocument(OPERATOR_PLACEHOLDER))).toBeNull()
  })
})

describe('phoneHref', () => {
  it.each([
    ['+00 000 0000000', 'tel:+000000000000'],
    ['0000 / 000 00', 'tel:000000000'],
    ['  +00 (0) 00  ', 'tel:+00000'],
  ])('turns %s into %s', (phone, want) => {
    expect(phoneHref(phone)).toBe(want)
  })
})
