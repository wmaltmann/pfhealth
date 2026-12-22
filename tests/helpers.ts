import { expect } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

export async function addCharacter(page: Page, name: string, maxHp = '20') {
  await page.getByRole('button', { name: 'Add character', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill(name)
  await dialog.getByRole('textbox', { name: 'Max HP', exact: true }).fill(maxHp)
  await dialog.getByRole('button', { name: 'Add character' }).click()
  await expect(dialog).not.toBeVisible()
  return page.getByRole('article', { name: `${name} character`, exact: true })
}

export async function hold(page: Page, target: Locator, duration = 500) {
  await target.hover()
  await page.mouse.down()
  await page.waitForTimeout(duration)
  await page.mouse.up()
}
