import { useEffect, useState } from 'react'
import { CharacterEditor } from './CharacterEditor'
import type { Editor } from './CharacterEditor'
import { CharacterTile } from './CharacterTile'
import { characterStorageKey, createCharacterId, loadCharacters, saveCharacters } from './characters'
import type { Character } from './characters'
import { SettingsPage } from './SettingsPage'
import { loadSettings, saveSettings, settingsStorageKey } from './settings'

function App() {
  const [characterData, setCharacterData] = useState(loadCharacters)
  const { characters } = characterData
  const [storageError, setStorageError] = useState<string | null>(null)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [settingsData, setSettingsData] = useState(loadSettings)
  const { settings } = settingsData
  const [settingsError, setSettingsError] = useState<string | null>(null)
  const [settingsDirty, setSettingsDirty] = useState(false)
  const [settingsRevision, setSettingsRevision] = useState(0)
  const [syncNotice, setSyncNotice] = useState<string | null>(null)
  const [updateStatus, setUpdateStatus] = useState(() => {
    const result = new URL(window.location.href).searchParams.get('pfhealth-update')
    return result === 'updated' ? 'Update installed.' : result === 'current' ? 'App is up to date.' : ''
  })
  const showingSettings = window.location.pathname === '/settings' || window.location.pathname === '/settings/'
  const visibleError = showingSettings
    ? settingsData.error || settingsError
    : characterData.error || storageError || settingsData.error || settingsError

  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get('pfhealth-update') === 'updated' || url.searchParams.get('pfhealth-update') === 'current') {
      url.searchParams.delete('pfhealth-update')
      window.history.replaceState(window.history.state, '', url)
    }

    function refreshData(key: string | null, external: boolean) {
      if (key === null || key === characterStorageKey) {
        const latest = loadCharacters()
        setCharacterData((current) => latest.error ? { ...current, error: latest.error } : latest)
        setStorageError(null)
        if (!latest.error) {
          setEditor((current) => current && current.kind !== 'add' &&
            !latest.characters.some((character) => character.id === current.character.id) ? null : current)
        }
      }
      if (key === null || key === settingsStorageKey) {
        const latest = loadSettings()
        setSettingsData((current) => latest.error ? { ...current, error: latest.error } : latest)
        setSettingsError(null)
        if (!latest.error) {
          if (external) {
            setUpdateStatus((status) => status === 'Checking for updates...'
              ? 'Update check canceled because settings changed. Try again.' : status)
          }
          setSettingsRevision((revision) => revision + 1)
          setSettingsDirty(false)
        }
      }
      if (external) {
        setSyncNotice(key === null ? 'Reset in another tab'
          : key === settingsStorageKey ? 'Settings synced; draft replaced' : 'Updated in another tab')
      }
    }

    function syncStorage(event: StorageEvent) {
      if (event.storageArea !== window.localStorage) return
      if (event.key === null || event.key === characterStorageKey || event.key === settingsStorageKey) {
        refreshData(event.key, true)
      }
    }

    function restorePage(event: PageTransitionEvent) {
      // History restoration can otherwise show stale local settings or characters.
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', restorePage)
    window.addEventListener('storage', syncStorage)
    refreshData(null, false)
    return () => {
      window.removeEventListener('pageshow', restorePage)
      window.removeEventListener('storage', syncStorage)
    }
  }, [])

  function commit(update: (current: Character[]) => Character[], id?: string): string | null {
    setSyncNotice(null)
    const latest = loadCharacters()
    if (latest.error) {
      setCharacterData((current) => ({ ...current, error: latest.error }))
      return latest.error
    }
    if (id && !latest.characters.some((character) => character.id === id)) {
      const error = 'This character was removed in another tab. No changes were applied.'
      setCharacterData(latest)
      setStorageError(error)
      setEditor(null)
      return error
    }
    const next = update(latest.characters)
    const error = saveCharacters(next)
    setStorageError(error)
    setCharacterData(error ? latest : { characters: next, error: null })
    return error
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="header-brand">
          <h1><a className="brand-link" href="/" aria-label="pfHealth">pf<span>Health</span></a></h1>
        </div>
        <div className="header-actions">
          <p className="save-status" role="status" aria-label="Save status">
            <span className="local-dot" aria-hidden="true" />
            {visibleError ? 'Changes not saved' : settingsDirty ? 'Unsaved settings' : syncNotice || 'Stored'}
          </p>
          <a
            className={showingSettings ? 'settings-link is-active' : 'settings-link'}
            href={showingSettings ? '/' : '/settings'}
            aria-label={showingSettings ? 'Back to tracker' : 'Settings'}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9.5 3-.6 2.2-1.5.9-2.2-.6-2.4 4.1 1.6 1.6V13l-1.6 1.6 2.4 4.1 2.2-.6 1.5.9.6 2.2h5l.6-2.2 1.5-.9 2.2.6 2.4-4.1-1.6-1.6v-1.8l1.6-1.6-2.4-4.1-2.2.6-1.5-.9-.6-2.2Z" />
              <circle cx="12" cy="12.1" r="3" />
            </svg>
          </a>
        </div>
      </header>

      {visibleError && <p className="storage-error error-message" role="alert">{visibleError}</p>}

      {showingSettings ? (
        <SettingsPage
          key={settingsRevision}
          settings={settings}
          loadError={settingsData.error}
          hasUnsavedChanges={settingsDirty}
          updateStatus={updateStatus}
          onUpdateStatus={setUpdateStatus}
          onDirty={() => {
            setSettingsDirty(true)
            setSyncNotice(null)
            setUpdateStatus('')
          }}
          onSave={(next) => {
            const latest = loadSettings()
            if (latest.error) {
              setSettingsData((current) => ({ ...current, error: latest.error }))
              return
            }
            const error = saveSettings(next)
            setSettingsError(error)
            if (!error) {
              setSettingsData({ settings: next, error: null })
              setSettingsDirty(false)
            }
          }}
        />
      ) : (
        <section className="party" aria-label="Character party" tabIndex={0}>
          <ul className="tile-list">
            {characters.map((character) => (
              <li key={character.id}>
                <CharacterTile
                  character={character}
                  settings={settings}
                  onEdit={(field) => setEditor({ kind: field, character })}
                  onAdjust={(delta) =>
                    commit((current) => current.map((item) => item.id === character.id
                      ? { ...item, currentHp: Math.max(0, Math.min(item.maxHp, item.currentHp + delta)) }
                      : item), character.id)
                  }
                  onBmChange={(bm) => {
                    commit((current) => current.map((item) => item.id === character.id
                      ? { ...item, bm } : item), character.id)
                  }}
                />
              </li>
            ))}
            <li className="add-tile">
              <button
                type="button"
                className="add-character"
                disabled={Boolean(characterData.error)}
                onClick={() => setEditor({ kind: 'add' })}
                aria-label="Add character"
              >
                <span className="add-icon" aria-hidden="true">+</span>
              </button>
            </li>
          </ul>
        </section>
      )}

      {editor && (
        <CharacterEditor
          editor={editor}
          onClose={() => setEditor(null)}
          onRemove={(id) => {
            const error = commit((current) => current.filter((character) => character.id !== id), id)
            if (!error) setEditor(null)
            return error
          }}
          onSave={(name, maxHp) => {
            const error = commit((current) => editor.kind === 'add'
              ? [...current, { id: createCharacterId(), name, maxHp, currentHp: maxHp, bm: false }]
              : current.map((character) => character.id === editor.character.id
                ? editor.kind === 'name' ? { ...character, name }
                  : { ...character, maxHp, currentHp: Math.min(character.currentHp, maxHp) }
                : character), editor.kind === 'add' ? undefined : editor.character.id)
            if (!error) setEditor(null)
            return error
          }}
        />
      )}
    </main>
  )
}

export default App
