// SPDX-License-Identifier: Apache-2.0

import { employer, profiles } from '../../shared/profile'

// The employer and the profile links of the home page. They are the same in both languages and are
// plain links: the page loads nothing from them. The email link is not here, because its address
// is a setting of the running site (shared/settings.ts).
export function useProfile() {
  return { employer, profiles }
}
