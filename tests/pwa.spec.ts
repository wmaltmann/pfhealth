import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { expect, test } from '@playwright/test'
import { addCharacter } from './helpers.js'

test('checks and installs a new service worker without losing data, and reports connection failures', async ({ page, context }) => {
  const dist = resolve('dist')
  let version = 1
  let failInstallation = false
  const mime: Record<string, string> = {
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.webmanifest': 'application/manifest+json',
  }
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1')
    const path = resolve(dist, `.${url.pathname === '/' || url.pathname === '/settings' ? '/index.html' : url.pathname}`)
    if (!path.startsWith(`${dist}${sep}`)) {
      response.writeHead(400).end()
      return
    }
    readFile(path).then((content) => {
      response.writeHead(200, {
        'Content-Type': mime[extname(path)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      })
      if (url.pathname === '/sw.js') {
        response.end(failInstallation
          ? 'self.addEventListener("install", event => event.waitUntil(Promise.reject(new Error("test install failed"))))'
          : Buffer.concat([content, Buffer.from(`\n// test version ${version}\n`)]))
      } else {
        response.end(content)
      }
    }).catch(() => response.writeHead(404).end())
  })
  await new Promise<void>((resolveServer) => server.listen(0, '127.0.0.1', resolveServer))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Test server did not start.')

  try {
    await page.goto(`http://127.0.0.1:${address.port}/`)
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((resolveWorker) => {
          navigator.serviceWorker.addEventListener('controllerchange', () => resolveWorker(), { once: true })
        })
      }
    })
    const hero = await addCharacter(page, 'Update hero')
    await hero.getByRole('button', { name: 'Decrease adjustment by 5 HP' }).click()
    await hero.getByRole('button', { name: /Submit/ }).click()
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await page.getByRole('textbox', { name: 'Counter 1 increment' }).fill('13')

    const status = page.getByRole('status', { name: 'Update status' })
    await page.getByRole('button', { name: 'Check for updates' }).click()
    await expect(status).toHaveText('App is up to date.')
    await expect(page.getByRole('textbox', { name: 'Counter 1 increment' })).toHaveValue('13')

    version = 2
    await page.getByRole('button', { name: 'Check for updates' }).click()
    await expect(status).toHaveText('Update installed.', { timeout: 15_000 })
    await expect(page.getByRole('textbox', { name: 'Counter 1 increment' })).toHaveValue('13')

    failInstallation = true
    await page.getByRole('button', { name: 'Check for updates' }).click()
    await expect(status).toHaveText('The update could not be installed. Try again.', { timeout: 15_000 })
    await expect(page.getByRole('button', { name: 'Check for updates' })).toBeEnabled()

    await context.setOffline(true)
    await page.getByRole('button', { name: 'Check for updates' }).click()
    await expect(status).toHaveText('Could not reach the app host. Connect to it and try again.')
    await page.reload()
    await expect(page.getByRole('textbox', { name: 'Counter 1 increment' })).toHaveValue('13')
    await page.getByRole('link', { name: 'pfHealth', exact: true }).click()
    await expect(page.getByLabel('Current HP for Update hero')).toHaveText('15')
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolveServer, reject) => server.close((error) => error ? reject(error) : resolveServer()))
  }
})

test('downloads the LAN certificate instead of opening the app when controlled by the service worker', async ({ page }) => {
  const certificate = Buffer.alloc(300)
  certificate[0] = 0x30
  await page.route('**/pfhealth-root-ca.crt', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/x-x509-ca-cert',
      body: certificate,
    }),
  )
  await page.goto('/settings')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
          once: true,
        })
      })
    }
  })
  const link = page.getByRole('link', { name: 'Download LAN certificate' })
  await expect(link).toBeVisible()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    link.click(),
  ])
  expect(download.suggestedFilename()).toBe('pfhealth-root-ca.crt')
  const stream = await download.createReadStream()
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  expect(Buffer.concat(chunks)).toEqual(certificate)
  await expect(page).toHaveURL(/\/settings$/)
})

test('installs an app shell that can reload and reopen offline', async ({ page, context }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto('/')
  await expect(page).toHaveTitle('pfHealth')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('pfHealth')
  await page.getByRole('button', { name: 'Add character', exact: true }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Offline hero')
  await page.getByRole('dialog').getByRole('button', { name: 'Add character', exact: true }).click()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
          once: true,
        })
      })
    }
  })

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('pfHealth')
  const hero = page.getByRole('article', { name: 'Offline hero character' })
  await hero.getByRole('button', { name: 'Decrease adjustment by 10 HP', exact: true }).click()
  await hero.getByRole('button', { name: /Submit/ }).click()
  await expect(hero.getByLabel('Current HP for Offline hero')).toHaveText('10')
  await hero.getByRole('checkbox', { name: 'BM', exact: true }).check()

  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await page.getByRole('textbox', { name: 'Counter 1 increment' }).fill('13')
  await page.getByRole('link', { name: 'pfHealth', exact: true }).click()
  await expect(hero.locator('.place-control > span')).toHaveText(['13', '5', '1'])

  const reopened = await context.newPage()
  reopened.on('pageerror', (error) => errors.push(error.message))
  await reopened.goto('/settings')
  await reopened.reload()
  await expect(reopened.getByRole('textbox', { name: 'Counter 1 increment' })).toHaveValue('13')
  await reopened.getByRole('link', { name: 'pfHealth', exact: true }).click()
  await expect(reopened.getByRole('heading', { level: 1 })).toHaveText('pfHealth')
  await expect(reopened.getByLabel('Current HP for Offline hero')).toHaveText('10')
  await expect(reopened.getByRole('checkbox', { name: 'BM', exact: true })).toBeChecked()
  await reopened.getByRole('button', { name: 'Edit name for Offline hero' }).press('Enter')
  const editor = reopened.getByRole('dialog')
  await editor.getByRole('button', { name: 'Remove character' }).focus()
  await reopened.keyboard.down('Space')
  await reopened.waitForTimeout(800)
  await reopened.keyboard.up('Space')
  await expect(reopened.getByRole('article')).toHaveCount(0)
  await reopened.reload()
  await expect(reopened.getByRole('article')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('publishes install metadata and icons', async ({ page, request }) => {
  await page.goto('/')
  const manifestUrl = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(manifestUrl).toBeTruthy()
  const response = await request.get(manifestUrl!)
  expect(response.ok()).toBe(true)
  const manifest = await response.json()
  expect(manifest).toMatchObject({
    name: 'pfHealth',
    short_name: 'pfHealth',
    start_url: '/',
    scope: '/',
    display: 'standalone',
  })
  expect(manifest.icons).toEqual(expect.arrayContaining([
    expect.objectContaining({ sizes: '192x192', purpose: 'any' }),
    expect.objectContaining({ sizes: '512x512', purpose: 'any' }),
    expect.objectContaining({ sizes: '512x512', purpose: 'maskable' }),
  ]))
  for (const icon of manifest.icons) {
    const iconResponse = await request.get(icon.src)
    expect(iconResponse.ok()).toBe(true)
    expect(iconResponse.headers()['content-type']).toContain('image/png')
  }
})
