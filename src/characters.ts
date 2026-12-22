import { loadLocalData, saveLocalData } from './storage'

export interface Character {
  id: string
  name: string
  maxHp: number
  currentHp: number
  bm: boolean
}

type StoredCharacter = Omit<Character, 'bm'> & { bm?: boolean }

export const characterStorageKey = 'pfhealth.characters.v1'

export function createCharacterId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0')).join('')
}

function isStoredCharacter(value: unknown): value is StoredCharacter {
  if (typeof value !== 'object' || value === null) return false
  return (
    'id' in value && typeof value.id === 'string' && value.id.length > 0 &&
    'name' in value && typeof value.name === 'string' && value.name.trim().length > 0 &&
    'maxHp' in value && typeof value.maxHp === 'number' &&
    Number.isSafeInteger(value.maxHp) && value.maxHp > 0 &&
    'currentHp' in value && typeof value.currentHp === 'number' &&
    Number.isSafeInteger(value.currentHp) && value.currentHp >= 0 &&
    value.currentHp <= value.maxHp &&
    (!('bm' in value) || typeof value.bm === 'boolean')
  )
}

export function loadCharacters(): { characters: Character[]; error: string | null } {
  const { value, error } = loadLocalData(
    characterStorageKey,
    (parsed): parsed is StoredCharacter[] => Array.isArray(parsed) && parsed.every(isStoredCharacter) &&
      new Set(parsed.map((character) => character.id)).size === parsed.length,
    [],
    'characters',
  )
  return { characters: value.map((character) => ({ ...character, bm: character.bm ?? false })), error }
}

export function saveCharacters(characters: Character[]): string | null {
  return saveLocalData(characterStorageKey, characters)
}

