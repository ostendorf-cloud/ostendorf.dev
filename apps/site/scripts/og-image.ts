// SPDX-License-Identifier: Apache-2.0

// `task site:og-images`: makes the picture for link previews, one for each language.
//
// A link preview wants a picture of 1200 by 630 pixels from the own origin. The picture shows the
// name and the role, drawn as SVG and saved as PNG. The texts come from the message files, so the
// picture says what the page says. The files are committed: a build needs no font. Run it again
// after the name or the role changed.
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { locales } from '../shared/settings.ts'
import { ogHeight, ogName, ogWidth } from '../shared/og.ts'
import { employer } from '../shared/profile.ts'

const outDir = fileURLToPath(new URL('../public/og', import.meta.url))
const localeDir = fileURLToPath(new URL('../i18n/locales', import.meta.url))

// The colors of the light theme of the page. This script is the only place besides the token file.
const background = '#fcfeff'
const foreground = '#131c24'
const accent = '#007d5f'
const muted = '#4a5a6a'

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// The line of the role names the employer: `DevOps & Cloud Engineer at {employer}.` without the full stop.
const role = (text: string) => text.replace('{employer}', employer.name).replace(/\.$/, '')

function svg(name: string, role: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ogWidth}" height="${ogHeight}" viewBox="0 0 ${ogWidth} ${ogHeight}" font-family="-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif">
<defs>
<radialGradient id="glow" cx="0.15" cy="0" r="0.8"><stop offset="0" stop-color="${accent}" stop-opacity="0.18"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${ogWidth}" height="${ogHeight}" fill="${background}"/>
<rect width="${ogWidth}" height="${ogHeight}" fill="url(#glow)"/>
<rect x="96" y="232" width="96" height="8" rx="4" fill="${accent}"/>
<text x="96" y="352" font-size="104" font-weight="700" fill="${foreground}">${escape(name)}</text>
<text x="96" y="432" font-size="44" fill="${muted}">${escape(role)}</text>
</svg>`
}

await mkdir(outDir, { recursive: true })
for (const locale of locales) {
  const messages = JSON.parse(await readFile(join(localeDir, `${locale}.json`), 'utf8')) as {
    app: { name: string }
    home: { role: string }
  }
  const target = join(outDir, ogName(locale))
  await sharp(Buffer.from(svg(messages.app.name, role(messages.home.role)))).png({ compressionLevel: 9 }).toFile(target)
  console.log(`og-image: ${locale} -> ${target}`)
}
