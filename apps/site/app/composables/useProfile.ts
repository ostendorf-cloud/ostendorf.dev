// SPDX-License-Identifier: Apache-2.0

// The employer and the profile links of the home page. They are the same in both languages and are
// plain links: the page loads nothing from them. The email link is not here, because its address
// is a setting of the running site (shared/settings.ts).
export function useProfile() {
  return {
    employer: { name: 'Stackmeister', href: 'https://stackmeister.com' },
    profiles: [
      { label: 'GitHub', handle: 'github.com/simonostendorf', href: 'https://github.com/simonostendorf' },
      { label: 'LinkedIn', handle: 'in/simonostendorf', href: 'https://www.linkedin.com/in/simonostendorf' },
    ],
  }
}
