// SPDX-License-Identifier: Apache-2.0

import { defineConfig, devices } from '@playwright/test'

// The suite runs against a file server that serves the build with the placeholders of the image,
// as the container does: `scripts/site_server.py` reads the settings of the base image
// (STATIC_SERVER_*) and writes the values into the files when it starts. `task check:site-e2e`
// builds the site first.
const port = 4273
// A second server for the same build with no setting at all: no legal link, no email, no source link.
const barePort = 4274
// A third server whose API has a host of its own.
const apiHostPort = 4275

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: { trace: 'off' },
  projects: [
    {
      name: 'chromium',
      testIgnore: ['**/bare.spec.ts', '**/api-host.spec.ts'],
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${port}` },
    },
    {
      name: 'bare',
      testMatch: '**/bare.spec.ts',
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${barePort}` },
    },
    {
      name: 'api-host',
      testMatch: '**/api-host.spec.ts',
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${apiHostPort}` },
    },
  ],
  webServer: [
    {
      command: 'python ../../scripts/site_server.py',
      url: `http://127.0.0.1:${port}/en-US`,
      reuseExistingServer: false,
      env: {
        STATIC_SERVER_DIR: '.output/public',
        STATIC_SERVER_MANIFEST: '../../build/site/static-server.yaml',
        STATIC_SERVER_LISTEN_ADDR: `127.0.0.1:${port}`,
        STATIC_SERVER_PUBLIC_URL: `http://127.0.0.1:${port}`,
        STATIC_SERVER_VAR_REPOSITORY_URL: 'https://github.com/example/site',
        STATIC_SERVER_VAR_IMPRINT_URL: `http://127.0.0.1:${port}/imprint`,
        STATIC_SERVER_VAR_PRIVACY_URL: `http://127.0.0.1:${port}/privacy`,
        STATIC_SERVER_VAR_OPERATOR_NAME: 'Example Person',
        STATIC_SERVER_VAR_OPERATOR_STREET: 'Example Street 1',
        STATIC_SERVER_VAR_OPERATOR_POSTAL_CODE: '12345',
        STATIC_SERVER_VAR_OPERATOR_CITY: 'Example City',
        STATIC_SERVER_VAR_OPERATOR_EMAIL: 'operator@example.org',
        STATIC_SERVER_VAR_PRIVACY_HETZNER_HOSTING: 'true',
        STATIC_SERVER_VAR_PRIVACY_CLOUDFLARE: 'true',
        STATIC_SERVER_VAR_PRIVACY_HETZNER_MAIL: 'true',
        STATIC_SERVER_VAR_PRIVACY_CONTACT_MICROSOFT: 'true',
        STATIC_SERVER_VAR_CONTACT_EMAIL: 'me@example.com',
      },
    },
    {
      command: 'python ../../scripts/site_server.py',
      url: `http://127.0.0.1:${barePort}/en-US`,
      reuseExistingServer: false,
      env: {
        STATIC_SERVER_DIR: '.output/public',
        STATIC_SERVER_MANIFEST: '../../build/site/static-server.yaml',
        STATIC_SERVER_LISTEN_ADDR: `127.0.0.1:${barePort}`,
        STATIC_SERVER_PUBLIC_URL: `http://127.0.0.1:${barePort}`,
        // An empty value removes the link that the image has by default.
        STATIC_SERVER_VAR_REPOSITORY_URL: '',
      },
    },
    {
      command: 'python ../../scripts/site_server.py',
      url: `http://127.0.0.1:${apiHostPort}/site/en-US`,
      reuseExistingServer: false,
      env: {
        STATIC_SERVER_DIR: '.output/public',
        STATIC_SERVER_MANIFEST: '../../build/site/static-server.yaml',
        STATIC_SERVER_LISTEN_ADDR: `127.0.0.1:${apiHostPort}`,
        STATIC_SERVER_PUBLIC_URL: `http://127.0.0.1:${apiHostPort}/site`,
        STATIC_SERVER_VAR_API_URL: 'https://api.example.com',
        // Complete legal pages without any optional privacy section.
        STATIC_SERVER_VAR_OPERATOR_NAME: 'Example Person',
        STATIC_SERVER_VAR_OPERATOR_STREET: 'Example Street 1',
        STATIC_SERVER_VAR_OPERATOR_POSTAL_CODE: '12345',
        STATIC_SERVER_VAR_OPERATOR_CITY: 'Example City',
        STATIC_SERVER_VAR_OPERATOR_EMAIL: 'operator@example.com',
        STATIC_SERVER_VAR_CONTACT_EMAIL: 'me@example.com',
      },
    },
  ],
})
