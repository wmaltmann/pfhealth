import { loadLocalData, saveLocalData } from './storage'

export interface Settings {
  increments: [number, number, number]
  redThreshold: number
  orangeThreshold: number
  yellowThreshold: number
}

export const settingsStorageKey = 'pfhealth.settings.v1'
const defaults: Settings = {
  increments: [10, 5, 1],
  redThreshold: 15,
  orangeThreshold: 25,
  yellowThreshold: 20,
}

function isNonnegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isSettings(value: unknown): value is Settings {
  return typeof value === 'object' && value !== null &&
    'increments' in value && Array.isArray(value.increments) && value.increments.length === 3 &&
    value.increments.every((step) => isNonnegativeInteger(step) && step > 0) &&
    'redThreshold' in value && isNonnegativeInteger(value.redThreshold) &&
    'orangeThreshold' in value && isNonnegativeInteger(value.orangeThreshold) &&
    value.orangeThreshold >= value.redThreshold &&
    'yellowThreshold' in value && isNonnegativeInteger(value.yellowThreshold)
}

export function loadSettings(): { settings: Settings; error: string | null } {
  const { value, error } = loadLocalData(settingsStorageKey, isSettings, defaults, 'settings')
  return { settings: value, error }
}

export function saveSettings(settings: Settings): string | null {
  return saveLocalData(settingsStorageKey, settings)
}

export function hpColor(currentHp: number, maxHp: number, settings: Settings) {
  if (currentHp <= settings.redThreshold) return 'red'
  if (currentHp <= settings.orangeThreshold) return 'orange'
  if (maxHp - currentHp > settings.yellowThreshold) return 'yellow'
  return 'normal'
}
