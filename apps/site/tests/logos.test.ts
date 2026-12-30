// SPDX-License-Identifier: Apache-2.0

import { readFileSync, readdirSync } from 'node:fs'
import { expect, it } from 'vitest'

const directory = new URL('../public/logos/', import.meta.url)
const logos = readdirSync(directory).filter((file) => file.endsWith('.svg'))

it.each(logos)('%s resolves local SVG paint references', (file) => {
  const svg = readFileSync(new URL(file, directory), 'utf8')
  const ids = new Set([...svg.matchAll(/\sid=["']([^"']+)["']/g)].map((match) => match[1]))
  const references = [...svg.matchAll(/url\(\s*["']?#([^\s"')]+)["']?\s*\)/g)]
  const missing = references.map((match) => match[1]).filter((id) => !ids.has(id))

  expect([...new Set(missing)]).toEqual([])
})
