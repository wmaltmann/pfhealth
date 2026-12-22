import { useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import type { Character } from './characters'
import { HoldButton } from './HoldButton'

export type Editor = { kind: 'add' } | { kind: 'name' | 'maxHp'; character: Character }

interface CharacterEditorProps {
  editor: Editor
  onClose: () => void
  onSave: (name: string, maxHp: number) => string | null
  onRemove: (id: string) => string | null
}

export function CharacterEditor({ editor, onClose, onSave, onRemove }: CharacterEditorProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const backdropPress = useRef(false)
  const [name, setName] = useState(editor.kind === 'add' ? '' : editor.character.name)
  const [maxHp, setMaxHp] = useState(String(editor.kind === 'add' ? 20 : editor.character.maxHp))
  const [error, setError] = useState<string | null>(null)
  const title = editor.kind === 'add' ? 'New character' : editor.kind === 'name' ? 'Name' : 'Max HP'

  function isBackdrop(event: MouseEvent<HTMLDialogElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    return event.target === event.currentTarget && (
      event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom
    )
  }

  useEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    dialog?.querySelector('input')?.select()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className={`character-dialog${editor.kind === 'add' ? ' new-character-dialog' : ''}`}
      aria-labelledby="editor-title"
      onCancel={onClose}
      onPointerDown={(event) => {
        backdropPress.current = event.isPrimary && event.button === 0 && isBackdrop(event)
      }}
      onPointerCancel={() => { backdropPress.current = false }}
      onClick={(event) => {
        const cancel = backdropPress.current && isBackdrop(event)
        backdropPress.current = false
        if (cancel) onClose()
      }}
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (!name.trim()) {
            setError('Enter a character name.')
            return
          }
          const maximum = Number(maxHp)
          if (!/^\d+$/.test(maxHp) || !Number.isSafeInteger(maximum) || maximum < 1) {
            setError('Max HP must be a positive whole number.')
            return
          }
          setError(onSave(name.trim(), maximum))
        }}
      >
        <div className={`dialog-heading${editor.kind === 'name' ? ' name-editor-heading' : ''}`}>
          <h2 id="editor-title">{title}</h2>
          {editor.kind === 'name' && (
            <HoldButton
              className="remove-character-button"
              label="Remove character"
              title="Hold to remove character"
              description="Hold for 0.7 seconds to remove. Release or move away to cancel. This cannot be undone."
              duration={700}
              keyboardMode="hold"
              onHold={() => setError(onRemove(editor.character.id))}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </HoldButton>
          )}
        </div>
        {editor.kind !== 'maxHp' && (
          <label className="editor-field">
            {editor.kind === 'add' && 'Name'}
            <input
              name="name"
              aria-label="Name"
              autoComplete="off"
              placeholder="Character name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
        )}
        {editor.kind !== 'name' && (
          <label className="editor-field">
            {editor.kind === 'add' && 'Max HP'}
            <input
              name="maxHp"
              aria-label="Max HP"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={maxHp}
              onChange={(event) => setMaxHp(event.target.value)}
            />
          </label>
        )}
        {error && <p className="error-message" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="submit" className="primary-button">
            {editor.kind === 'add' ? 'Add character' : 'Save changes'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
