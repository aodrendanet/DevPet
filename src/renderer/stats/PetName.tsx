// Nom du pet dans l'en-tête, modifiable sur place. Le main nettoie le nom (game/profile.ts).
import { useState } from 'react'
import { DEFAULT_NAME, MAX_NAME } from '@game/profile'
import { Icon } from '../ui/Icon'

export function PetName({ name }: { name: string }): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)
  const save = (): void => {
    if (draft !== null) void window.devpetApp.setPetName(draft)
    setDraft(null)
  }
  if (draft !== null)
    return (
      <input
        type="text"
        className="pet-name-input"
        autoFocus
        maxLength={MAX_NAME}
        value={draft}
        placeholder="Name your pet"
        aria-label="Your pet's name"
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save()
          if (e.key === 'Escape') setDraft(null)
        }}
      />
    )
  return (
    <h1 className="pet-name">
      {name || DEFAULT_NAME}
      <button className="small-btn" onClick={() => setDraft(name)} title="Rename your pet" aria-label="Rename your pet">
        <Icon name="pencil" />
      </button>
    </h1>
  )
}
