/** The operator of the site, as the imprint and the privacy text name them.
 *  One place, so the two pages cannot disagree. */
export const operator = {
  name: 'Simon Ostendorf',
  street: 'Frankenstr. 8',
  postalCode: '52070',
  city: 'Aachen',
  country: 'Germany',
  phone: '+49 1573 0971784',
  phoneHref: 'tel:+4915730971784',
  email: 'simon@ostendorf.dev',
  vatId: 'DE362164357',
} as const

/** What this site keeps in the visitor's browser, named in the privacy text. It sets no
 *  cookie. The theme key equals govue's THEME_STORAGE_KEY, and a test keeps the two equal. */
export const storage = {
  themeKey: 'govue-theme',
} as const
