export function loadLocalData<T>(
  key: string,
  validate: (value: unknown) => value is T,
  fallback: T,
  label: string,
): { value: T; error: string | null } {
  try {
    const saved = localStorage.getItem(key)
    if (saved === null) return { value: fallback, error: null }
    const parsed: unknown = JSON.parse(saved)
    if (!validate(parsed)) throw new Error(`Invalid saved ${label} data`)
    return { value: parsed, error: null }
  } catch (error) {
    console.error(`Could not load pfHealth ${label}.`, error)
    return {
      value: fallback,
      error: `Could not load saved ${label}. Existing data has not been overwritten. Check browser storage permissions or restore your saved data, then reload.`,
    }
  }
}

export function saveLocalData(key: string, value: unknown): string | null {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return null
  } catch (error) {
    console.error('Could not save pfHealth data.', error)
    return 'Could not save changes on this device. No changes were applied. Check browser storage permissions and free space, then try again.'
  }
}
