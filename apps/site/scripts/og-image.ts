// SPDX-License-Identifier: Apache-2.0

// `task site:og-images`: makes the picture for link previews, one for each language.
//
// A link preview wants a picture of 1200 by 630 pixels from the own origin. The picture shows the
// name and the headline of the home page, drawn as SVG and saved as PNG. SVG text does not wrap, so
// the line breaks of the headline are set by hand, and the script fails when they no longer make up
// the headline of the message file. The files are committed: a build needs no font. Run it again
// after the name or the headline changed.
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { locales, type LocaleCode } from '../shared/settings.ts'
import { ogHeight, ogName, ogWidth } from '../shared/og.ts'

const outDir = fileURLToPath(new URL('../public/og', import.meta.url))
const localeDir = fileURLToPath(new URL('../i18n/locales', import.meta.url))

// The colors of the hero of the page. This script is the only place besides the token file and the
// brand colors of the tools.
const background = '#1c2450'
const foreground = '#ffffff'
const accent = '#dba283'

const lines: Record<LocaleCode, string[]> = {
  'en-US': ['I build cloud platforms,', 'automate them, and put', 'AI agents to work on both.'],
  'de-DE': ['Ich baue Cloud-Plattformen,', 'automatisiere sie und setze', 'für beides KI-Agenten ein.'],
}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function svg(name: string, headline: string[]): string {
  const rows = headline
    .map((line, index) => `<text x="96" y="${300 + index * 92}" font-size="72" font-weight="600">${escape(line)}</text>`)
    .join('\n')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ogWidth}" height="${ogHeight}" viewBox="0 0 ${ogWidth} ${ogHeight}" font-family="Figtree, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif" fill="${foreground}">
<rect width="${ogWidth}" height="${ogHeight}" fill="${background}"/>
<rect x="96" y="96" width="96" height="8" rx="4" fill="${accent}"/>
<text x="96" y="168" font-size="40" fill="${accent}">${escape(name)}</text>
${rows}
</svg>`
}

await mkdir(outDir, { recursive: true })
for (const locale of locales) {
  const messages = JSON.parse(await readFile(join(localeDir, `${locale}.json`), 'utf8')) as {
    app: { name: string }
    hero: { headline: string }
  }
  if (lines[locale].join(' ') !== messages.hero.headline) {
    throw new Error(`og-image: the line breaks of ${locale} differ from the headline`)
  }
  const target = join(outDir, ogName(locale))
  await sharp(Buffer.from(svg(messages.app.name, lines[locale]))).png({ compressionLevel: 9 }).toFile(target)
  console.log(`og-image: ${locale} -> ${target}`)
}
