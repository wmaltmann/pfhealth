import { useEffect, useRef, useState } from 'react'
import { checkForAppUpdates } from './appUpdate'
import type { Settings } from './settings'

const lanCertificateUrl = '/pfhealth-root-ca.crt'

interface SettingsPageProps {
  settings: Settings
  loadError: string | null
  hasUnsavedChanges: boolean
  updateStatus: string
  onUpdateStatus: (status: string) => void
  onDirty: () => void
  onSave: (settings: Settings) => void
}

export function SettingsPage({
  settings, loadError, hasUnsavedChanges, updateStatus, onUpdateStatus, onDirty, onSave,
}: SettingsPageProps) {
  const [draft, setDraft] = useState({
    counter1: String(settings.increments[0]),
    counter2: String(settings.increments[1]),
    counter3: String(settings.increments[2]),
    redThreshold: String(settings.redThreshold),
    orangeThreshold: String(settings.orangeThreshold),
    yellowThreshold: String(settings.yellowThreshold),
  })
  const [error, setError] = useState<string | null>(null)
  const [certificateAvailable, setCertificateAvailable] = useState(false)
  const [checkingUpdates, setCheckingUpdates] = useState(false)
  const updateRequest = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => updateRequest.current?.abort()
  }, [])

  useEffect(() => {
    let request: AbortController | undefined

    function checkCertificate() {
      request?.abort()
      request = new AbortController()
      const { signal } = request
      setCertificateAvailable(false)
      fetch(lanCertificateUrl, { cache: 'no-store', signal })
        .then(async (response) => {
          if (!response.ok) return false
          const bytes = new Uint8Array(await response.arrayBuffer())
          return bytes.length > 256 && bytes[0] === 0x30
        })
        .then((available) => {
          if (!signal.aborted) setCertificateAvailable(available)
        })
        .catch(() => {
          if (!signal.aborted) setCertificateAvailable(false)
        })
    }

    function hideCertificate() {
      request?.abort()
      setCertificateAvailable(false)
    }

    checkCertificate()
    window.addEventListener('online', checkCertificate)
    window.addEventListener('offline', hideCertificate)
    return () => {
      request?.abort()
      window.removeEventListener('online', checkCertificate)
      window.removeEventListener('offline', hideCertificate)
    }
  }, [])

  function isWholeNumber(value: string) {
    return /^\d+$/.test(value) && Number.isSafeInteger(Number(value))
  }

  async function checkUpdates() {
    if (hasUnsavedChanges) {
      onUpdateStatus('Finish or correct unsaved settings before checking for updates.')
      return
    }
    const request = new AbortController()
    updateRequest.current = request
    setCheckingUpdates(true)
    onUpdateStatus('Checking for updates...')
    try {
      const result = await checkForAppUpdates(request.signal)
      if (request.signal.aborted) return
      onUpdateStatus('Update checked. Reloading...')
      const url = new URL(window.location.href)
      url.searchParams.set('pfhealth-update', result)
      window.location.replace(url)
    } catch (error) {
      if (!request.signal.aborted) {
        onUpdateStatus(error instanceof Error ? error.message : 'Could not check for updates. Try again.')
        setCheckingUpdates(false)
      }
    }
  }

  function updateDraft(field: keyof typeof draft, value: string) {
    const next = { ...draft, [field]: value }
    setDraft(next)
    onDirty()
    const counters = [next.counter1, next.counter2, next.counter3]
    if (counters.some((counter) => !isWholeNumber(counter) || Number(counter) < 1)) {
      setError('Each counter increment must be a positive whole number.')
      return
    }
    const thresholds = [next.redThreshold, next.orangeThreshold, next.yellowThreshold]
    if (thresholds.some((threshold) => !isWholeNumber(threshold))) {
      setError('Color thresholds must be whole numbers of zero or more.')
      return
    }
    if (Number(next.orangeThreshold) < Number(next.redThreshold)) {
      setError('The orange threshold must be at least the red threshold.')
      return
    }
    setError(null)
    onSave({
      increments: [Number(next.counter1), Number(next.counter2), Number(next.counter3)],
      redThreshold: Number(next.redThreshold),
      orangeThreshold: Number(next.orangeThreshold),
      yellowThreshold: Number(next.yellowThreshold),
    })
  }

  return (
    <section className="settings-page" aria-label="Settings">
      <form
        noValidate
        onSubmit={(event) => event.preventDefault()}
      >
        <div className="settings-grid">
          <fieldset className="settings-panel" disabled={Boolean(loadError) || checkingUpdates}>
            <legend>Counter increments</legend>
            <div className="settings-fields">
              {(['counter1', 'counter2', 'counter3'] as const).map((field, index) => (
                <label className="editor-field" key={field}>
                  Counter {index + 1}
                  <input
                    aria-label={`Counter ${index + 1} increment`}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={draft[field]}
                    onChange={(event) => updateDraft(field, event.target.value)}
                  />
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="settings-panel" disabled={Boolean(loadError) || checkingUpdates}>
            <legend>HP bar colors</legend>
            <div className="settings-fields">
              {([
                { field: 'redThreshold', label: 'Red', color: 'red', hint: 'From 0' },
                { field: 'orangeThreshold', label: 'Orange', color: 'orange', hint: 'From 0' },
                { field: 'yellowThreshold', label: 'Yellow', color: 'yellow', hint: 'From max' },
              ] as const).map(({ field, label, color, hint }) => (
                <label className="editor-field" key={field}>
                  <span><span className={`color-swatch swatch-${color}`} aria-hidden="true" />{label}</span>
                  <input
                    aria-label={`${label} threshold`}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={draft[field]}
                    onChange={(event) => updateDraft(field, event.target.value)}
                  />
                  <span className="field-hint">{hint}</span>
                </label>
              ))}
            </div>
            <p className="field-hint">
              Priority: red, orange, yellow. Orange must be at least red.
            </p>
          </fieldset>
        </div>
        {error && <p className="settings-validation error-message" role="alert">{error}</p>}
      </form>
      <div className="settings-actions">
        <button className="update-button" type="button" disabled={checkingUpdates} onClick={checkUpdates}>
          Check for updates
        </button>
        {certificateAvailable && (
          <a className="certificate-link" href={lanCertificateUrl}>Download LAN certificate</a>
        )}
        {updateStatus && <p className="update-status" role="status" aria-label="Update status">{updateStatus}</p>}
      </div>
    </section>
  )
}
