import { expect, test } from '@playwright/test'
import { addCharacter, hold } from './helpers.js'

test.use({ hasTouch: true })

test('shows only an accessible plus action when the party is empty', async ({ page }) => {
  await page.goto('/')
  const party = page.getByRole('region', { name: 'Character party', exact: true })
  await expect(party).toHaveText('+')
  await expect(party.getByRole('listitem')).toHaveCount(1)
  const add = party.getByRole('button', { name: 'Add character', exact: true })
  await expect(add).toHaveText('+')
  await expect(add.locator('.add-icon')).toHaveCSS('border-top-width', '0px')
  await add.press('Enter')
  await expect(page.getByRole('dialog', { name: 'New character', exact: true })).toBeVisible()
})

test('applies signed integer HP adjustments only on submit, clamps bounds, and persists each character', async ({ page }) => {
  await page.goto('/')
  const hero = await addCharacter(page, 'Kyra')
  const other = await addCharacter(page, 'Valeros', '30')
  const hp = hero.getByLabel('Current HP for Kyra')
  const submit = hero.getByRole('button', { name: /Submit/ })

  await expect(submit).toHaveText('0')
  await expect(submit).toBeDisabled()
  await expect(hero.getByRole('textbox')).toHaveCount(0)
  await expect(hero.locator('.place-control > span')).toHaveText(['10', '5', '1'])
  await other.getByRole('button', { name: 'Increase adjustment by 5 HP', exact: true }).click()
  await hero.getByRole('button', { name: 'Decrease adjustment by 10 HP', exact: true }).click()
  await hero.getByRole('button', { name: 'Increase adjustment by 1 HP', exact: true }).click()
  await expect(submit).toHaveText('-9')
  await expect(hp).toHaveText('20')
  await submit.click()
  await expect(hp).toHaveText('11')
  await expect(hp).toHaveCSS('color', 'rgb(255, 123, 114)')
  await expect(other.getByLabel('Current HP for Valeros')).toHaveText('30')
  await expect(other.getByRole('button', { name: /Submit/ })).toHaveText('+5')
  await expect(submit).toHaveText('0')
  await expect(submit).toBeDisabled()

  for (let count = 0; count < 3; count++) {
    await hero.getByRole('button', { name: 'Increase adjustment by 1 HP', exact: true }).click()
  }
  await expect(submit).toHaveText('+3')
  await submit.click()
  await expect(hp).toHaveText('14')
  await expect(submit).toHaveText('0')
  await expect(submit).toBeDisabled()
  await hero.getByRole('button', { name: 'Increase adjustment by 10 HP', exact: true }).click()
  await submit.click()
  await expect(hp).toHaveText('20')
  await expect(hp).toHaveCSS('color', 'rgb(243, 242, 236)')
  await expect(submit).toHaveText('0')
  await expect(submit).toBeDisabled()

  for (const step of [10, 10, 5]) {
    await hero.getByRole('button', { name: `Decrease adjustment by ${step} HP`, exact: true }).click()
  }
  await expect(submit).toHaveText('-25')
  await submit.click()
  await expect(hp).toHaveText('0')
  await expect(submit).toHaveText('0')
  await expect(submit).toBeDisabled()
  await hero.getByRole('button', { name: 'Decrease adjustment by 1 HP', exact: true }).click()
  await submit.click()
  await expect(hp).toHaveText('0')
  await expect(submit).toHaveText('0')
  await expect(submit).toBeDisabled()

  await hero.getByRole('button', { name: 'Increase adjustment by 10 HP', exact: true }).click()
  await hero.getByRole('button', { name: 'Decrease adjustment by 10 HP', exact: true }).click()
  await expect(submit).toHaveText('0')
  await expect(submit).toBeDisabled()
  await page.reload()
  await expect(submit).toHaveText('0')
  await expect(hp).toHaveText('0')
  await expect(other.getByLabel('Current HP for Valeros')).toHaveText('30')
})

test('persists each characters BM flag with a red X without submitting or affecting HP', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 })
  await page.goto('/')
  const hero = await addCharacter(page, 'Kyra')
  const other = await addCharacter(page, 'Valeros', '30')
  await hero.getByRole('button', { name: 'Decrease adjustment by 5 HP', exact: true }).click()
  const bm = hero.getByRole('checkbox', { name: 'BM', exact: true })
  const mark = hero.locator('.bm-checkbox svg')
  const submit = hero.getByRole('button', { name: /Submit/ })
  await expect(bm).not.toBeChecked()
  await expect(mark).toBeHidden()
  await hero.getByText('BM', { exact: true }).tap()
  await expect(bm).toBeChecked()
  await expect(mark).toBeVisible()
  await expect(mark).toHaveCSS('stroke', 'rgb(255, 123, 114)')
  await expect(other.getByRole('checkbox', { name: 'BM', exact: true })).not.toBeChecked()
  await expect(hero.getByLabel('Current HP for Kyra')).toHaveText('20')
  await expect(submit).toHaveText('-5')
  await bm.press('Space')
  await expect(bm).not.toBeChecked()
  await expect(mark).toBeHidden()
  await bm.press('Space')
  await expect(bm).toBeChecked()
  await submit.click()
  await expect(hero.getByLabel('Current HP for Kyra')).toHaveText('15')
  await expect(bm).toBeChecked()
  await expect(other.getByLabel('Current HP for Valeros')).toHaveText('30')
  await page.reload()
  await expect(bm).toBeChecked()
  await expect(hero.getByLabel('Current HP for Kyra')).toHaveText('15')
})

test('edits with a short hold, ignores taps and drags, validates max HP, and supports keyboard editing', async ({ page }) => {
  await page.goto('/')
  const hero = await addCharacter(page, 'Ezren', '40')
  const name = hero.getByRole('button', { name: 'Edit name for Ezren' })
  const dialog = page.getByRole('dialog')

  await name.click()
  await expect(dialog).not.toBeVisible()
  await name.hover()
  await page.mouse.down()
  await page.mouse.move(20, 20)
  await page.waitForTimeout(500)
  await page.mouse.up()
  await expect(dialog).not.toBeVisible()

  await hold(page, name)
  await expect(dialog).toHaveAccessibleName('Name')
  await expect(dialog.locator('.editor-field')).toHaveText('')
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Merisiel')
  await dialog.getByRole('button', { name: 'Save changes' }).click()

  const renamed = page.getByRole('article', { name: 'Merisiel character' })
  await hold(page, renamed.getByRole('button', { name: /Edit max HP/ }))
  await expect(dialog).toHaveAccessibleName('Max HP')
  await expect(dialog.locator('.editor-field')).toHaveText('')
  await expect(dialog.locator('.eyebrow, .field-hint')).toHaveCount(0)
  const maximum = dialog.getByRole('textbox', { name: 'Max HP' })
  await maximum.fill('0')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Max HP must be a positive whole number.')
  await maximum.fill('12')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(renamed.getByLabel('Current HP for Merisiel')).toHaveText('12')
  await expect(renamed.getByRole('button', { name: /Edit max HP/ })).toContainText('12')

  await renamed.getByRole('button', { name: 'Edit name for Merisiel' }).press('Enter')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await page.reload()
  await expect(renamed.getByLabel('Current HP for Merisiel')).toHaveText('12')
})

test('fits the new character dialog in 320px landscape without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Add character', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'New character', exact: true })
  for (const width of [844, 667, 568, 480]) {
    await page.setViewportSize({ width, height: 320 })
    const layout = await dialog.evaluate((element) => {
      const bounds = element.getBoundingClientRect()
      return {
        top: bounds.top,
        bottom: bounds.bottom,
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight,
      }
    })
    expect(layout.top).toBeGreaterThanOrEqual(12)
    expect(layout.bottom).toBeLessThanOrEqual(308)
    expect(layout.scrollHeight).toBeLessThanOrEqual(layout.clientHeight)
    for (const control of await dialog.locator('input, button').all()) {
      const bounds = await control.boundingBox()
      expect(bounds!.width).toBeGreaterThanOrEqual(44)
      expect(bounds!.height).toBeGreaterThanOrEqual(44)
      expect(bounds!.y).toBeGreaterThanOrEqual(layout.top)
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(layout.bottom)
    }
  }
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Kyra')
  await dialog.getByRole('button', { name: 'Add character' }).tap()
  await expect(dialog).not.toBeVisible()
  await expect(page.getByLabel('Current HP for Kyra')).toHaveText('20')
})

test('cancels every dialog on a backdrop click or tap without saving, but ignores inside clicks and drags out', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Add character', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0)
  const name = dialog.getByRole('textbox', { name: 'Name', exact: true })
  await name.fill('Discarded character')
  await dialog.click({ position: { x: 12, y: 12 } })
  await expect(dialog).toBeVisible()
  await name.hover()
  await page.mouse.down()
  await page.mouse.move(8, 8, { steps: 5 })
  await page.mouse.up()
  await expect(dialog).toBeVisible()
  await page.mouse.click(8, 8)
  await expect(dialog).not.toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(0)

  const hero = await addCharacter(page, 'Kyra')
  const saved = await page.evaluate(() => localStorage.getItem('pfhealth.characters.v1'))
  for (const edit of [
    { button: 'Edit name for Kyra', field: 'Name', draft: 'Discarded name', original: 'Kyra' },
    { button: 'Edit max HP for Kyra, currently 20', field: 'Max HP', draft: '1', original: '20' },
  ]) {
    const trigger = hero.getByRole('button', { name: edit.button, exact: true })
    await trigger.press('Enter')
    await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0)
    await dialog.getByRole('textbox', { name: edit.field, exact: true }).fill(edit.draft)
    await page.touchscreen.tap(8, 8)
    await expect(dialog).not.toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('pfhealth.characters.v1'))).toBe(saved)
    await trigger.press('Enter')
    await expect(dialog.getByRole('textbox', { name: edit.field, exact: true })).toHaveValue(edit.original)
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
  }
  await page.reload()
  await expect(hero.getByLabel('Current HP for Kyra')).toHaveText('20')
  await expect(hero.getByRole('button', { name: /Edit max HP/ })).toHaveText('/20')
})

test('requires a completed hold to remove only the selected character, persists removal, and handles an empty party', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 })
  await page.goto('/')
  await addCharacter(page, 'Kyra', '20')
  await addCharacter(page, 'Kyra', '30')
  const second = page.getByRole('article', { name: 'Kyra character' }).nth(1)
  await hold(page, second.getByRole('button', { name: 'Edit name for Kyra' }))
  const editor = page.getByRole('dialog')
  expect(await editor.evaluate((dialog) => dialog.scrollHeight <= dialog.clientHeight)).toBe(true)
  await expect(editor.getByText('YOUR PARTY', { exact: true })).toHaveCount(0)
  const remove = editor.getByRole('button', { name: 'Remove character' })
  await expect(remove).toHaveText('')
  const heading = await editor.locator('.dialog-heading').boundingBox()
  const title = await editor.getByRole('heading', { name: 'Name', exact: true }).boundingBox()
  const removeBounds = await remove.boundingBox()
  expect(removeBounds!.width).toBeGreaterThanOrEqual(44)
  expect(removeBounds!.height).toBeGreaterThanOrEqual(44)
  expect(removeBounds!.x + removeBounds!.width).toBeCloseTo(heading!.x + heading!.width, 0)
  expect(removeBounds!.y + removeBounds!.height / 2).toBeCloseTo(title!.y + title!.height / 2, 0)
  await remove.click()
  await remove.press('Enter')
  await page.waitForTimeout(800)
  await expect(editor).toHaveAccessibleName('Name')
  await expect(editor.getByRole('button', { name: 'Keep character' })).toHaveCount(0)
  await expect(page.locator('.character-card')).toHaveCount(2)

  await remove.hover()
  await page.mouse.down()
  await page.waitForTimeout(200)
  await page.mouse.up()
  await page.waitForTimeout(650)
  await expect(page.locator('.character-card')).toHaveCount(2)

  await remove.hover()
  await page.mouse.down()
  await page.mouse.move(removeBounds!.x - 20, removeBounds!.y - 20)
  await page.waitForTimeout(800)
  await page.mouse.up()
  await expect(page.locator('.character-card')).toHaveCount(2)

  await remove.hover()
  await page.mouse.down()
  await page.waitForTimeout(200)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await page.waitForTimeout(650)
  await expect(editor).not.toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(2)

  await second.getByRole('button', { name: 'Edit name for Kyra' }).press('Enter')
  await editor.getByRole('textbox', { name: 'Name', exact: true }).fill('')
  await hold(page, remove, 800)
  await expect(editor).not.toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByRole('button', { name: /Edit max HP/ })).toHaveText('/20')
  await page.reload()
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByRole('button', { name: /Edit max HP/ })).toHaveText('/20')

  await page.getByRole('button', { name: 'Edit name for Kyra' }).press('Enter')
  await remove.focus()
  await page.keyboard.down('Space')
  await page.waitForTimeout(200)
  await page.keyboard.up('Space')
  await page.waitForTimeout(650)
  await expect(page.locator('.character-card')).toHaveCount(1)
  await page.keyboard.down('Enter')
  await page.waitForTimeout(200)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.waitForTimeout(650)
  await page.keyboard.up('Enter')
  await expect(page.locator('.character-card')).toHaveCount(1)
  await page.keyboard.down('Enter')
  await page.waitForTimeout(800)
  await page.keyboard.up('Enter')
  await expect(page.getByRole('article')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Add character', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('article')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Character party', exact: true })).toHaveText('+')
})

test('supports touch hold removal and cancels early release and touch cancellation', async ({ page, context }) => {
  await page.goto('/')
  const hero = await addCharacter(page, 'Kyra')
  await hero.getByRole('button', { name: 'Edit name for Kyra' }).press('Enter')
  const remove = page.getByRole('dialog').getByRole('button', { name: 'Remove character' })
  const bounds = await remove.boundingBox()
  const touchPoints = [{ id: 1, x: bounds!.x + bounds!.width / 2, y: bounds!.y + bounds!.height / 2 }]
  const session = await context.newCDPSession(page)
  for (const type of ['touchEnd', 'touchCancel'] as const) {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
    await page.waitForTimeout(200)
    await session.send('Input.dispatchTouchEvent', { type, touchPoints: [] })
    await page.waitForTimeout(650)
    await expect(page.locator('.character-card')).toHaveCount(1)
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
  await page.waitForTimeout(800)
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(0)
  await session.detach()
})

test('keeps the character when saving a removal fails', async ({ page }) => {
  await page.goto('/')
  const hero = await addCharacter(page, 'Kyra')
  const saved = await page.evaluate(() => localStorage.getItem('pfhealth.characters.v1'))
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Storage full', 'QuotaExceededError')
    }
  })
  await hero.getByRole('button', { name: 'Edit name for Kyra' }).press('Enter')
  const editor = page.getByRole('dialog')
  await hold(page, editor.getByRole('button', { name: 'Remove character' }), 800)
  await expect(editor).toHaveAccessibleName('Name')
  await expect(editor.getByRole('alert')).toContainText('Could not save changes on this device')
  expect(await page.evaluate(() => localStorage.getItem('pfhealth.characters.v1'))).toBe(saved)
  await page.keyboard.press('Escape')
  await expect(hero.getByLabel('Current HP for Kyra')).toHaveText('20')
  await page.reload()
  await expect(hero.getByLabel('Current HP for Kyra')).toHaveText('20')
})

test('stacks tiles in portrait and keeps HP controls working when rotating', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.addInitScript(() => {
    localStorage.setItem('pfhealth.characters.v1', JSON.stringify([
      { id: 'one', name: 'First', maxHp: 20, currentHp: 20, bm: false },
      { id: 'two', name: 'Second', maxHp: 20, currentHp: 20, bm: false },
      { id: 'three', name: 'Third', maxHp: 20, currentHp: 20, bm: false },
    ]))
  })
  await page.goto('/')
  const first = page.getByRole('article', { name: 'First character' })
  const second = page.getByRole('article', { name: 'Second character' })
  const third = page.getByRole('article', { name: 'Third character' })
  const add = page.getByRole('button', { name: 'Add character', exact: true })

  for (const viewport of [
    { width: 280, height: 568 },
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
  ]) {
    await page.setViewportSize(viewport)
    const [firstBox, secondBox, thirdBox, addBox] = await Promise.all([
      first.boundingBox(), second.boundingBox(), third.boundingBox(), add.boundingBox(),
    ])
    expect(firstBox!.x).toBeCloseTo(secondBox!.x, 0)
    expect(secondBox!.x).toBeCloseTo(thirdBox!.x, 0)
    expect(secondBox!.y).toBeGreaterThanOrEqual(firstBox!.y + firstBox!.height)
    expect(thirdBox!.y).toBeGreaterThanOrEqual(secondBox!.y + secondBox!.height)
    expect(addBox!.y).toBeGreaterThanOrEqual(thirdBox!.y + thirdBox!.height)
    expect(firstBox!.x).toBeGreaterThanOrEqual(0)
    expect(firstBox!.x + firstBox!.width).toBeLessThanOrEqual(viewport.width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
    for (const control of await first.locator('button, input').all()) {
      const bounds = await control.boundingBox()
      expect(bounds!.width).toBeGreaterThanOrEqual(44)
      expect(bounds!.height).toBeGreaterThanOrEqual(44)
    }
    await add.scrollIntoViewIfNeeded()
    await expect(add).toBeInViewport({ ratio: 1 })
  }

  await first.getByRole('button', { name: 'Decrease adjustment by 10 HP' }).click()
  await first.getByRole('button', { name: /Submit/ }).click()
  await expect(first.getByLabel('Current HP for First')).toHaveText('10')
  await page.setViewportSize({ width: 844, height: 390 })
  const firstBox = await first.boundingBox()
  const secondBox = await second.boundingBox()
  expect(secondBox!.x).toBeGreaterThanOrEqual(firstBox!.x + firstBox!.width)
  expect(secondBox!.y).toBeCloseTo(firstBox!.y, 0)
  await expect(first.getByLabel('Current HP for First')).toHaveText('10')
})

test('fits large touch controls in mobile landscape and scrolls the add tile after the party', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto('/')
  const first = await addCharacter(page, 'Kyra')
  await addCharacter(page, 'Valeros')
  await addCharacter(page, 'Merisiel')
  const border = await first.evaluate((element) => {
    const style = getComputedStyle(element)
    return {
      topColor: style.borderTopColor,
      sideColor: style.borderRightColor,
      topWidth: style.borderTopWidth,
      sideWidth: style.borderRightWidth,
    }
  })
  expect(border.topColor).toBe(border.sideColor)
  expect(border.topWidth).toBe(border.sideWidth)

  for (const button of [
    first.getByRole('button', { name: 'Decrease adjustment by 10 HP', exact: true }),
    first.getByRole('button', { name: 'Increase adjustment by 1 HP', exact: true }),
    first.getByRole('button', { name: /Submit/ }),
  ]) {
    await button.scrollIntoViewIfNeeded()
    const bounds = await button.boundingBox()
    await page.touchscreen.tap(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2)
  }
  await expect(first.getByLabel('Current HP for Kyra')).toHaveText('11')
  await expect(first.getByRole('button', { name: /Edit max HP/ })).toHaveText('/20')
  const heading = await first.locator('.card-heading').boundingBox()
  const name = await first.getByRole('button', { name: 'Edit name for Kyra' }).boundingBox()
  const hp = await first.getByLabel('Current HP for Kyra').boundingBox()
  expect(heading!.height).toBeLessThanOrEqual(52)
  expect(Math.abs(name!.y - hp!.y)).toBeLessThanOrEqual(4)
  const sizes = await first.evaluate((element) => ({
    current: parseFloat(getComputedStyle(element.querySelector('output')!).fontSize),
    max: parseFloat(getComputedStyle(element.querySelector('.max-hp strong')!).fontSize),
  }))
  expect(sizes.current).toBeGreaterThan(sizes.max)

  for (const viewport of [
    { width: 844, height: 390 },
    { width: 667, height: 375 },
    { width: 568, height: 320 },
    { width: 480, height: 320 },
  ]) {
    await page.setViewportSize(viewport)
    await first.scrollIntoViewIfNeeded()
    const saveStatus = page.getByRole('status', { name: 'Save status' })
    await expect(saveStatus).toHaveText('Stored')
    const statusBounds = await saveStatus.boundingBox()
    const settingsBounds = await page.getByRole('link', { name: 'Settings', exact: true }).boundingBox()
    const card = await first.boundingBox()
    const cardHeading = await first.locator('.card-heading').boundingBox()
    expect(card).not.toBeNull()
    expect(statusBounds!.y + statusBounds!.height).toBeLessThanOrEqual(card!.y)
    const headerInset = viewport.width <= 600 ? 16 : 24
    expect(settingsBounds!.x + settingsBounds!.width).toBeCloseTo(viewport.width - headerInset, 0)
    expect(settingsBounds!.width).toBeGreaterThanOrEqual(44)
    expect(settingsBounds!.height).toBeGreaterThanOrEqual(44)
    expect(statusBounds!.x + statusBounds!.width).toBeLessThanOrEqual(settingsBounds!.x)
    expect(card!.y).toBeGreaterThanOrEqual(0)
    expect(cardHeading!.y - card!.y).toBeLessThanOrEqual(5)
    expect(card!.height).toBeLessThanOrEqual(280)
    expect(card!.y + card!.height).toBeLessThanOrEqual(viewport.height)
    for (const control of await first.locator('button, input').all()) {
      const bounds = await control.boundingBox()
      expect(bounds!.width).toBeGreaterThanOrEqual(44)
      expect(bounds!.height).toBeGreaterThanOrEqual(44)
    }
    const bm = await first.locator('.bm-toggle').boundingBox()
    const submit = await first.getByRole('button', { name: /Submit/ }).boundingBox()
    const actions = await first.locator('.hp-actions').boundingBox()
    expect(bm!.x + bm!.width).toBeLessThan(submit!.x)
    expect(bm!.y + bm!.height / 2).toBeCloseTo(submit!.y + submit!.height / 2, 0)
    expect(submit!.width).toBeGreaterThan(bm!.width)
    expect(submit!.width).toBeLessThan(actions!.width)
    expect(submit!.x + submit!.width).toBeLessThanOrEqual(card!.x + card!.width)
    const layout = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      viewport: innerWidth,
      height: document.documentElement.scrollHeight,
      partyScrolls: (() => {
        const party = document.querySelector('.party')!
        return party.scrollWidth > party.clientWidth
      })(),
    }))
    expect(layout.width).toBe(layout.viewport)
    expect(layout.height).toBeLessThanOrEqual(viewport.height)
    expect(layout.partyScrolls).toBe(true)
    const add = page.getByRole('button', { name: 'Add character', exact: true })
    await add.scrollIntoViewIfNeeded()
    await expect(add).toBeInViewport({ ratio: 1 })
  }
})

test('loads legacy BM flags as unchecked and rejects invalid BM data without overwriting it', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('pfhealth.characters.v1', JSON.stringify([
    { id: 'legacy', name: 'Kyra', maxHp: 20, currentHp: 12 },
  ])))
  await page.reload()
  const bm = page.getByRole('checkbox', { name: 'BM', exact: true })
  await expect(bm).not.toBeChecked()
  await expect(page.getByLabel('Current HP for Kyra')).toHaveText('12')
  await bm.check()
  await page.reload()
  await expect(bm).toBeChecked()
  const invalid = JSON.stringify([{ id: 'legacy', name: 'Kyra', maxHp: 20, currentHp: 12, bm: 'yes' }])
  await page.evaluate((value) => localStorage.setItem('pfhealth.characters.v1', value), invalid)
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('Could not load saved characters')
  expect(await page.evaluate(() => localStorage.getItem('pfhealth.characters.v1'))).toBe(invalid)
})

test('preserves invalid saved data and reports the load problem', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('pfhealth.characters.v1', '{"not":"a character list"}')
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Could not load saved characters')
  await expect(page.getByRole('button', { name: 'Add character', exact: true })).toBeDisabled()
  expect(await page.evaluate(() => localStorage.getItem('pfhealth.characters.v1')))
    .toBe('{"not":"a character list"}')
})

test('does not apply HP or BM changes when device storage fails', async ({ page }) => {
  await page.goto('/')
  const hero = await addCharacter(page, 'Kyra')
  await page.evaluate(() => {
    const originalSetItem = Storage.prototype.setItem
    Storage.prototype.setItem = () => {
      throw new DOMException('Storage full', 'QuotaExceededError')
    }
    window.addEventListener('restore-test-storage', () => {
      Storage.prototype.setItem = originalSetItem
    }, { once: true })
  })
  await hero.getByRole('checkbox', { name: 'BM', exact: true }).click()
  await expect(hero.getByRole('checkbox', { name: 'BM', exact: true })).not.toBeChecked()
  await hero.getByRole('button', { name: 'Decrease adjustment by 1 HP', exact: true }).click()
  await hero.getByRole('button', { name: /Submit/ }).click()
  await expect(page.getByRole('alert')).toContainText('Could not save changes on this device')
  await expect(page.getByRole('status', { name: 'Save status' })).toHaveText('Changes not saved')
  await expect(hero.getByLabel('Current HP for Kyra')).toHaveText('20')
  await expect(hero.getByRole('button', { name: /Submit/ })).toHaveText('-1')
  await expect(hero.getByRole('button', { name: /Submit/ })).toBeEnabled()
  await page.evaluate(() => window.dispatchEvent(new Event('restore-test-storage')))
  await hero.getByRole('button', { name: /Submit/ }).click()
  await expect(hero.getByLabel('Current HP for Kyra')).toHaveText('19')
  await expect(hero.getByRole('button', { name: /Submit/ })).toHaveText('0')
  await expect(hero.getByRole('button', { name: /Submit/ })).toBeDisabled()
  await expect(page.getByRole('alert')).toHaveCount(0)
})
