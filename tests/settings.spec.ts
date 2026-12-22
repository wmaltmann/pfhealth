import { expect, test } from '@playwright/test'

test('offers the LAN certificate only when the certificate is available', async ({ page, context }) => {
  const certificate = new Uint8Array(300)
  certificate[0] = 0x30
  await page.route('**/pfhealth-root-ca.crt', (route) =>
    route.fulfill({ status: 200, body: Buffer.from(certificate) }),
  )
  await page.goto('/settings')
  const link = page.getByRole('link', { name: 'Download LAN certificate' })
  await expect(link).toBeVisible()
  await expect(link).toHaveAttribute('href', '/pfhealth-root-ca.crt')

  await context.setOffline(true)
  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  await expect(link).toHaveCount(0)
  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(link).toBeVisible()

  await page.unrouteAll()
  await page.route('**/pfhealth-root-ca.crt', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<html>Not a certificate</html>' }),
  )
  await page.reload()
  await expect(link).toHaveCount(0)
})

test('keeps settings accessible without a visible title in either orientation', async ({ page }) => {
  await page.goto('/settings')
  const logo = page.getByRole('link', { name: 'pfHealth', exact: true })
  const region = page.getByRole('region', { name: 'Settings', exact: true })
  const gear = page.getByRole('link', { name: 'Back to tracker', exact: true })

  for (const viewport of [
    { width: 280, height: 568 },
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport)
    await expect(region).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toHaveCount(0)
    const [logoBox, gearBox] = await Promise.all([logo.boundingBox(), gear.boundingBox()])
    expect(gearBox!.y).toBeCloseTo(logoBox!.y, 0)
    expect(gearBox!.width).toBeGreaterThanOrEqual(44)
    expect(gearBox!.height).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
  }
})

test('spaces the update button below settings and centers it in portrait', async ({ page }) => {
  const certificate = new Uint8Array(300)
  certificate[0] = 0x30
  await page.route('**/pfhealth-root-ca.crt', (route) =>
    route.fulfill({ status: 200, body: Buffer.from(certificate) }),
  )
  await page.goto('/settings')
  const button = page.getByRole('button', { name: 'Check for updates' })
  const panel = page.getByRole('group', { name: 'HP bar colors' })
  const link = page.getByRole('link', { name: 'Download LAN certificate' })
  await expect(link).toBeVisible()

  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 480, height: 320 },
    { width: 844, height: 320 },
  ]) {
    await page.setViewportSize(viewport)
    const [buttonBox, panelBox] = await Promise.all([button.boundingBox(), panel.boundingBox()])
    expect(buttonBox!.y - (panelBox!.y + panelBox!.height)).toBeGreaterThanOrEqual(12)
    expect(buttonBox!.height).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
    if (viewport.height > viewport.width) {
      expect(buttonBox!.x + buttonBox!.width / 2).toBeCloseTo(viewport.width / 2, 0)
    } else {
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(viewport.height)
    }
  }
})

test('prevents an update check from discarding an invalid settings draft', async ({ page }) => {
  await page.goto('/settings')
  const first = page.getByRole('textbox', { name: 'Counter 1 increment' })
  await first.fill('')
  await page.getByRole('button', { name: 'Check for updates' }).click()
  await expect(page.getByRole('status', { name: 'Update status' }))
    .toHaveText('Finish or correct unsaved settings before checking for updates.')
  await expect(first).toHaveValue('')
  await expect(page.getByRole('alert')).toHaveText('Each counter increment must be a positive whole number.')
})

test('cancels an update check if settings change in another tab', async ({ page, context }) => {
  await page.goto('/settings')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  const other = await context.newPage()
  await other.goto('/settings')
  let release = () => {}
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/sw.js', async (route) => {
    await gate
    await route.abort()
  })
  try {
    await page.getByRole('button', { name: 'Check for updates' }).click()
    await expect(page.getByRole('status', { name: 'Update status' })).toHaveText('Checking for updates...')
    await other.getByRole('textbox', { name: 'Counter 1 increment' }).fill('13')
    await expect(page.getByRole('status', { name: 'Update status' }))
      .toHaveText('Update check canceled because settings changed. Try again.')
    await expect(page.getByRole('textbox', { name: 'Counter 1 increment' })).toHaveValue('13')
    await expect(page.getByRole('button', { name: 'Check for updates' })).toBeEnabled()
  } finally {
    release()
  }
})

test('opens compact settings from the gear and autosaves counter increments in order', async ({ page }) => {
  await page.goto('/')
  const gear = page.getByRole('link', { name: 'Settings', exact: true })
  await expect(gear).toHaveAttribute('href', '/settings')
  await gear.click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(page.getByRole('button', { name: 'Save settings' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Back to tracker', exact: true })).toHaveAttribute('href', '/')

  for (const [index, value] of ['10', '5', '1'].entries()) {
    await expect(page.getByRole('textbox', { name: `Counter ${index + 1} increment` })).toHaveValue(value)
  }
  for (const [index, value] of ['20', '7', '2'].entries()) {
    await page.getByRole('textbox', { name: `Counter ${index + 1} increment` }).fill(value)
  }
  await expect(page.getByRole('status', { name: 'Save status' })).toHaveText('Stored')
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Counter 2 increment' })).toHaveValue('7')
  for (const viewport of [
    { width: 844, height: 320 },
    { width: 667, height: 320 },
    { width: 568, height: 320 },
    { width: 480, height: 320 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(viewport)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
    if (viewport.height === 320) {
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(320)
    }
    for (const input of await page.getByRole('textbox').all()) {
      const bounds = await input.boundingBox()
      expect(bounds!.width).toBeGreaterThanOrEqual(44)
      expect(bounds!.height).toBeGreaterThanOrEqual(44)
      if (viewport.height === 320) {
        expect(bounds!.y).toBeGreaterThanOrEqual(0)
        expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(320)
      }
    }
  }
  await page.setViewportSize({ width: 844, height: 390 })
  await page.getByRole('link', { name: 'Back to tracker', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)

  await page.getByRole('button', { name: 'Add character', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Settings hero')
  await dialog.getByRole('textbox', { name: 'Max HP' }).fill('100')
  await dialog.getByRole('button', { name: 'Add character' }).click()
  const hero = page.getByRole('article')
  await expect(hero.locator('.place-control > span')).toHaveText(['20', '7', '2'])
  await hero.getByRole('button', { name: 'Decrease adjustment by 7 HP', exact: true }).click()
  await hero.getByRole('button', { name: 'Increase adjustment by 2 HP', exact: true }).click()
  await hero.getByRole('button', { name: /Submit/ }).click()
  await expect(hero.getByLabel('Current HP for Settings hero')).toHaveText('95')

  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('pfhealth.settings.v1')!)
    saved.increments = [3, 3, 1]
    localStorage.setItem('pfhealth.settings.v1', JSON.stringify(saved))
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  })
  await expect(hero.locator('.place-control > span')).toHaveText(['3', '3', '1'])
  await expect(hero.getByLabel('Current HP for Settings hero')).toHaveText('95')
})

test('validates integer settings without writing invalid values', async ({ page }) => {
  await page.goto('/settings')
  const first = page.getByRole('textbox', { name: 'Counter 1 increment' })
  for (const invalid of ['', '0', '-1', '1.5', '9007199254740992']) {
    await first.fill(invalid)
    await expect(page.getByRole('alert')).toHaveText('Each counter increment must be a positive whole number.')
    await expect(page.getByRole('status', { name: 'Save status' })).toHaveText('Unsaved settings')
    expect(await page.evaluate(() => localStorage.getItem('pfhealth.settings.v1'))).toBeNull()
  }
  await first.fill('10')
  await page.getByRole('textbox', { name: 'Orange threshold' }).fill('14')
  await expect(page.getByRole('alert')).toHaveText('The orange threshold must be at least the red threshold.')
  await page.getByRole('textbox', { name: 'Orange threshold' }).fill('25')
  await page.getByRole('textbox', { name: 'Yellow threshold' }).fill('-1')
  await expect(page.getByRole('alert')).toHaveText('Color thresholds must be whole numbers of zero or more.')
  for (const color of ['Red', 'Orange', 'Yellow']) {
    await page.getByRole('textbox', { name: `${color} threshold` }).fill('0')
  }
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Red threshold' })).toHaveValue('0')
})

test('colors the bar through danger, yellow, and green ranges, and colors only critical current HP red', async ({ page }) => {
  const colors = {
    red: 'rgb(255, 123, 114)',
    orange: 'rgb(255, 178, 93)',
    yellow: 'rgb(244, 207, 78)',
    green: 'rgb(123, 220, 150)',
    normal: 'rgb(243, 242, 236)',
  }
  const cases = [
    { name: 'Zero', currentHp: 0, maxHp: 100, before: colors.red, after: colors.red },
    { name: 'Red boundary', currentHp: 15, maxHp: 100, before: colors.red, after: colors.orange },
    { name: 'Above red', currentHp: 16, maxHp: 100, before: colors.orange, after: colors.orange },
    { name: 'Orange boundary', currentHp: 25, maxHp: 100, before: colors.orange, after: colors.yellow },
    { name: 'Above orange', currentHp: 26, maxHp: 100, before: colors.yellow, after: colors.yellow },
    { name: 'Below green zone', currentHp: 79, maxHp: 100, before: colors.yellow, after: colors.yellow },
    { name: 'Green boundary', currentHp: 80, maxHp: 100, before: colors.green, after: colors.yellow },
    { name: 'Updated yellow end', currentHp: 94, maxHp: 100, before: colors.green, after: colors.yellow },
    { name: 'Updated green boundary', currentHp: 95, maxHp: 100, before: colors.green, after: colors.green },
    { name: 'Full', currentHp: 100, maxHp: 100, before: colors.green, after: colors.green },
    { name: 'Overlap', currentHp: 20, maxHp: 20, before: colors.orange, after: colors.orange },
  ]
  await page.goto('/')
  await page.evaluate((characters) => {
    localStorage.setItem('pfhealth.characters.v1', JSON.stringify(characters))
  }, cases.map(({ name, currentHp, maxHp }, index) => ({ id: String(index), name, currentHp, maxHp })))
  await page.reload()
  await expect(page.locator('.hp-track').first()).toHaveCSS('height', '9px')
  for (const entry of cases) {
    const hero = page.getByRole('article', { name: `${entry.name} character`, exact: true })
    await expect(hero.locator('.hp-track > div')).toHaveCSS('background-color', entry.before)
    await expect(hero.getByLabel(`Current HP for ${entry.name}`)).toHaveCSS('color', entry.before === colors.red ? colors.red : colors.normal)
    await expect(hero.locator('.max-hp strong')).toHaveCSS('color', colors.normal)
  }
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Red threshold' })).toHaveValue('15')
  await expect(page.getByRole('textbox', { name: 'Orange threshold' })).toHaveValue('25')
  await expect(page.getByRole('textbox', { name: 'Yellow threshold' })).toHaveValue('20')
  await page.getByRole('textbox', { name: 'Red threshold' }).fill('10')
  await page.getByRole('textbox', { name: 'Orange threshold' }).fill('20')
  await page.getByRole('textbox', { name: 'Yellow threshold' }).fill('5')
  await page.getByRole('link', { name: 'pfHealth', exact: true }).click()
  for (const entry of cases) {
    const hero = page.getByRole('article', { name: `${entry.name} character`, exact: true })
    await expect(hero.locator('.hp-track > div')).toHaveCSS('background-color', entry.after)
    await expect(hero.getByLabel(`Current HP for ${entry.name}`, { exact: true })).toHaveCSS('color', entry.after === colors.red ? colors.red : colors.normal)
    await expect(hero.locator('.max-hp strong')).toHaveCSS('color', colors.normal)
  }
})

test('preserves unreadable settings and prevents overwriting them', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('pfhealth.settings.v1', '{"increments":[10,0,1]}')
  })
  await page.goto('/settings')
  await expect(page.getByRole('alert')).toContainText('Could not load saved settings')
  await expect(page.getByRole('textbox', { name: 'Counter 1 increment' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Save settings' })).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('pfhealth.settings.v1')))
    .toBe('{"increments":[10,0,1]}')
})

test('reports failed settings saves and retains the previously saved values', async ({ page }) => {
  await page.goto('/settings')
  await page.getByRole('textbox', { name: 'Counter 1 increment' }).fill('11')
  const saved = await page.evaluate(() => localStorage.getItem('pfhealth.settings.v1'))
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Storage full', 'QuotaExceededError')
    }
  })
  await page.getByRole('textbox', { name: 'Counter 1 increment' }).fill('99')
  await expect(page.getByRole('alert')).toContainText('Could not save changes on this device')
  await expect(page.getByRole('status', { name: 'Save status' })).toHaveText('Changes not saved')
  expect(await page.evaluate(() => localStorage.getItem('pfhealth.settings.v1'))).toBe(saved)
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Counter 1 increment' })).toHaveValue('11')
})
