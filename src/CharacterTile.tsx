import { useState } from 'react'
import type { Character } from './characters'
import { HoldButton } from './HoldButton'
import { hpColor } from './settings'
import type { Settings } from './settings'

interface CharacterTileProps {
  character: Character
  settings: Settings
  onEdit: (field: 'name' | 'maxHp') => void
  onAdjust: (delta: number) => string | null
  onBmChange: (checked: boolean) => void
}

export function CharacterTile({ character, settings, onEdit, onAdjust, onBmChange }: CharacterTileProps) {
  const [adjustment, setAdjustment] = useState(0)
  const signedAdjustment = adjustment > 0 ? `+${adjustment}` : String(adjustment)
  const color = hpColor(character.currentHp, character.maxHp, settings)

  return (
    <article className="character-card" aria-label={`${character.name} character`}>
      <div className="card-heading">
        <h2 className="character-name-heading">
          <HoldButton
            label={`Edit name for ${character.name}`}
            className="character-name"
            title="Hold to edit, or focus and press Enter"
            onHold={() => onEdit('name')}
          >
            {character.name}
          </HoldButton>
        </h2>
        <div className="hp-readout">
          <output
            className={color === 'red' ? 'hp-critical' : undefined}
            aria-label={`Current HP for ${character.name}`}
            aria-live="polite"
          >
            {character.currentHp}
          </output>
          <HoldButton
            label={`Edit max HP for ${character.name}, currently ${character.maxHp}`}
            className="max-hp"
            title="Hold to edit, or focus and press Enter"
            onHold={() => onEdit('maxHp')}
          >
            <span aria-hidden="true">/</span><strong>{character.maxHp}</strong>
          </HoldButton>
        </div>
      </div>
      <div className={`hp-track hp-color-${color}`} aria-hidden="true">
        <div style={{ width: `${character.currentHp / character.maxHp * 100}%` }} />
      </div>

      <form
        className="hp-controls"
        onSubmit={(event) => {
          event.preventDefault()
          if (adjustment !== 0 && onAdjust(adjustment) === null) setAdjustment(0)
        }}
      >
        <div className="place-controls" role="group" aria-label="HP adjustment">
          {settings.increments.map((place, index) => (
            <div className="place-control" key={index} role="group" aria-label={`Counter ${index + 1}: ${place} HP step`}>
              <button
                type="button"
                aria-label={`Increase adjustment by ${place} HP`}
                disabled={!Number.isSafeInteger(adjustment + place)}
                onClick={() => setAdjustment((value) => value + place)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m6 15 6-6 6 6" />
                </svg>
              </button>
              <span aria-hidden="true">{place}</span>
              <button
                type="button"
                aria-label={`Decrease adjustment by ${place} HP`}
                disabled={!Number.isSafeInteger(adjustment - place)}
                onClick={() => setAdjustment((value) => value - place)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
            </div>
          ))}
        </div>
        <div className="hp-actions">
          <label className="bm-toggle">
            <span className="bm-checkbox">
              <input type="checkbox" checked={character.bm} onChange={(event) => onBmChange(event.target.checked)} />
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </span>
            BM
          </label>
          <button
            className="submit-hp primary-button"
            type="submit"
            aria-label={`Submit ${signedAdjustment} HP for ${character.name}`}
            aria-live="polite"
            disabled={adjustment === 0}
          >
            {signedAdjustment}
          </button>
        </div>
      </form>
    </article>
  )
}
