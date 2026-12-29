// SPDX-License-Identifier: Apache-2.0

// `task site:pictures`: takes the pictures of the site that the README shows, from the built site in
// English: the first view, the products and the page on a phone, each in light and dark. The server
// gets example values, never a real address. Run it again after the look or the CV data changed.
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium, type Page } from '@playwright/test'

const site = fileURLToPath(new URL('..', import.meta.url))
const outDir = fileURLToPath(new URL('../../../.github/assets/site', import.meta.url))
const port = 4275
const origin = `http://127.0.0.1:${port}`

const server = spawn('python', ['../../scripts/site_server.py'], {
  cwd: site,
  stdio: 'ignore',
  env: {
    ...process.env,
    STATIC_SERVER_DIR: '.output/public',
    STATIC_SERVER_MANIFEST: '../../build/site/static-server.yaml',
    STATIC_SERVER_LISTEN_ADDR: `127.0.0.1:${port}`,
    STATIC_SERVER_PUBLIC_URL: origin,
    STATIC_SERVER_VAR_REPOSITORY_URL: 'https://github.com/example/site',
    STATIC_SERVER_VAR_IMPRINT_URL: 'https://legal.example.com/imprint',
    STATIC_SERVER_VAR_PRIVACY_URL: 'https://legal.example.com/privacy',
    STATIC_SERVER_VAR_CONTACT_EMAIL: 'me@example.com',
  },
})

async function ready() {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`pictures: the server stopped, is port ${port} in use?`)
    try {
      if ((await fetch(`${origin}/en-US`)).ok) return
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('pictures: the server did not answer')
}

const views: { name: string; width: number; height: number; prepare?: (page: Page) => Promise<void> }[] = [
  { name: 'first-view', width: 1360, height: 900 },
  {
    name: 'products',
    width: 1360,
    height: 900,
    prepare: async (page) => {
      await page.locator('#products h2').evaluate((section) => section.scrollIntoView({ behavior: 'instant' }))
    },
  },
  { name: 'phone', width: 390, height: 844 },
]

try {
  await ready()
  await mkdir(outDir, { recursive: true })
  const browser = await chromium.launch()
  for (const theme of ['light', 'dark']) {
    for (const view of views) {
      const context = await browser.newContext({ viewport: { width: view.width, height: view.height } })
      await context.addInitScript((value) => window.localStorage.setItem('ui-color-mode', value), theme)
      const page = await context.newPage()
      await page.goto(`${origin}/en-US`, { waitUntil: 'networkidle' })
      await page.evaluate(() => document.fonts.ready)
      await view.prepare?.(page)
      await page.waitForFunction(() => [...document.images].every((image) => {
        const { top, bottom } = image.getBoundingClientRect()
        return bottom < 0 || top >= innerHeight || !image.currentSrc.startsWith('data:')
      }))
      await page.evaluate(async () => {
        await Promise.all([...document.images]
          .filter((image) => {
            const { top, bottom } = image.getBoundingClientRect()
            return bottom >= 0 && top < innerHeight
          })
          .map((image) => image.decode()))
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        await Promise.all(document.getAnimations().map((animation) => animation.finished))
      })
      const path = `${outDir}/${view.name}-${theme}.png`
      await page.screenshot({ path })
      console.log(`pictures: ${path}`)
      await context.close()
    }
  }
  await browser.close()
} finally {
  server.kill()
}
