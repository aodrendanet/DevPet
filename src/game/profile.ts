// Profil montré aux amis ("carte") : nom du pet, humeur du moment, aura, traînée, record d'arcade,
// succès et herbier. Module PUR : ce qui part sur le serveur se décide dans `buildCard`, ce qui en
// revient (données d'un autre joueur) passe par `parseCard`.
import { type FriendCard, VIBES, type Vibe } from '@shared/friends'
import type { GameView } from '@shared/game'
import { ACHIEVEMENTS } from './achievements'
import { MAX_SCORE } from './arcade'
import { SPECIES } from './garden'
import { slotOf } from './shop'

export const MAX_NAME = 14
export const DEFAULT_NAME = 'Devpet'

/** Nom du pet : lettres, chiffres, espaces, tirets et apostrophes ; '' si rien d'utilisable. */
export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return [...raw.normalize('NFC').replace(/[^\p{L}\p{N} '-]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, MAX_NAME).join('').trim()
}

export const isVibe = (v: unknown): v is Vibe => (VIBES as readonly unknown[]).includes(v)

export function buildCard(view: GameView, look: { aura: string | null; trail: string | null }): FriendCard {
  return {
    petName: view.petName,
    vibe: view.vibe,
    aura: look.aura,
    trail: look.trail,
    best: view.arcade.best,
    weekBest: view.arcade.weekBest,
    week: view.arcade.week,
    achievements: view.achievements.filter((a) => a.unlockedAt !== null).map((a) => a.id),
    plants: view.garden.species.filter((s) => s.grown > 0).map((s) => s.id)
  }
}

/** Carte reçue du serveur → carte sûre à afficher (null : rien d'exploitable). */
export function parseCard(raw: unknown): FriendCard | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const score = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(MAX_SCORE, Math.floor(v)) : 0)
  const effect = (v: unknown, slot: 'aura' | 'trail'): string | null => (typeof v === 'string' && slotOf(v) === slot ? v : null)
  const known = (v: unknown, ids: readonly string[]): string[] => (Array.isArray(v) ? ids.filter((id) => v.includes(id)) : [])
  return {
    petName: cleanName(r.petName),
    vibe: isVibe(r.vibe) ? r.vibe : null,
    aura: effect(r.aura, 'aura'),
    trail: effect(r.trail, 'trail'),
    best: score(r.best),
    weekBest: score(r.weekBest),
    week: typeof r.week === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.week) ? r.week : '',
    achievements: known(r.achievements, ACHIEVEMENTS.map((a) => a.id)),
    plants: known(r.plants, SPECIES.map((s) => s.id))
  }
}
