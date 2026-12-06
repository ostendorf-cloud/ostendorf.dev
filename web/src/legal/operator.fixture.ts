import type { Operator } from './operator'

/** Shared by the tests that render the legal texts. The values are invented, on the reserved
 *  example.org domain: no real person's data belongs in a test. */

/** fixtureOperator has every optional field set, so every line of the texts shows. */
export const fixtureOperator: Operator = {
  name: 'Example Operator',
  street: '1 Example Street',
  postalCode: '00000',
  city: 'Exampletown',
  email: 'contact@example.org',
  country: 'Exampleland',
  phone: '+00 000 0000000',
  representative: 'Max Example',
  register: 'Example register, no. 0',
  vatId: 'XX000000000',
  contentResponsible: 'Rita Example',
  dataProtection: 'privacy@example.org',
}

/** minimalOperator has the five required fields only. */
export const minimalOperator: Operator = {
  name: 'Example Operator',
  street: '1 Example Street',
  postalCode: '00000',
  city: 'Exampletown',
  email: 'contact@example.org',
}
