// Petits morceaux partagés par les onglets du jeu (boutique, coffres, pet) : monnaies, décor,
// libellés des emplacements et des raretés.
import type { GameView, Rarity, ShopItemView, SlotName } from '@shared/game'
import { useCountUp } from '../ui/celebrate'
import { Icon } from '../ui/Icon'
import type { IconName } from '../ui/icons'
import { EffectCanvas } from './EffectCanvas'
import { PetPreview } from './PetPreview'

export const SLOT_LABEL: Record<SlotName, string> = {
  skin: 'Skin',
  head: 'Head',
  face: 'Face',
  neck: 'Neck',
  back: 'Back',
  aura: 'Aura',
  trail: 'Trail'
}
export const SLOT_ICON: Record<SlotName, IconName> = {
  skin: 'drop',
  head: 'hat',
  face: 'glasses',
  neck: 'bowtie',
  back: 'backpack',
  aura: 'aura',
  trail: 'trail'
}
export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary'
}

export const equippedIds = (g: GameView): string[] => g.shop.filter((i) => i.equipped).map((i) => i.id)

/** Effets portés (ou essayés) parmi une liste d'objets. */
export function effectsOf(game: GameView, ids: readonly string[]): { aura: string | null; trail: string | null } {
  const of = (slot: SlotName): string | null => game.shop.find((i) => i.slot === slot && ids.includes(i.id))?.id ?? null
  return { aura: of('aura'), trail: of('trail') }
}

/** La tenue actuelle, avec `item` à la place de l'objet de son emplacement. */
export function tryOn(game: GameView, item: ShopItemView | null): string[] {
  const outfit = game.shop.filter((i) => i.equipped && (!item?.slot || i.slot !== item.slot)).map((i) => i.id)
  return item?.slot ? [...outfit, item.id] : outfit
}

/** Pièce + montant (qui défile quand il change). */
export function Coins({ value, animate = true }: { value: number; animate?: boolean }): React.JSX.Element {
  const shown = useCountUp(value)
  return (
    <span className="coins">
      <Icon name="coin" />
      {(animate ? shown : value).toLocaleString('en-US')}
    </span>
  )
}

/** Ambre + montant (deuxième monnaie, celle des coffres). */
export function Amber({ value, animate = true }: { value: number; animate?: boolean }): React.JSX.Element {
  const shown = useCountUp(value)
  return (
    <span className="coins amber">
      <Icon name="amber" />
      {(animate ? shown : value).toLocaleString('en-US')}
    </span>
  )
}

/** Le pet avec ses effets (aura, traînée) dessinés derrière lui. */
export function PetWithEffects(props: {
  stage: number
  cosmetics: readonly string[]
  aura: string | null
  trail: string | null
  scale: number
  anim?: Parameters<typeof PetPreview>[0]['anim']
  still?: boolean
}): React.JSX.Element {
  return (
    <div className="pet-fx">
      <EffectCanvas
        aura={props.aura}
        trail={props.trail}
        scale={props.scale}
        still={props.still}
        walking={props.still ? true : props.anim === 'walk'}
      />
      <PetPreview
        stage={props.stage}
        cosmetics={props.cosmetics}
        scale={props.scale}
        anim={props.anim}
        still={props.still}
      />
    </div>
  )
}

/**
 * Décor pixel art (chambre, cabine) avec le pet posé dessus, à la même échelle que lui.
 * `feet` : position des pieds du pet dans le décor, en pixels du décor.
 */
export function Scene(props: {
  src: string
  width: number
  height: number
  feet: { x: number; y: number }
  stage: number
  cosmetics: readonly string[]
  aura?: string | null
  trail?: string | null
  anim?: Parameters<typeof PetPreview>[0]['anim']
  className?: string
}): React.JSX.Element {
  const S = 4
  return (
    <div
      className={`scene ${props.className ?? ''}`}
      style={{
        width: props.width * S,
        height: props.height * S,
        backgroundImage: `url("${props.src}")`
      }}
    >
      <div className="scene-pet" style={{ left: (props.feet.x - 16) * S, top: (props.feet.y - 32) * S }}>
        <PetWithEffects
          stage={props.stage}
          cosmetics={props.cosmetics}
          aura={props.aura ?? null}
          trail={props.trail ?? null}
          scale={S}
          anim={props.anim}
        />
      </div>
    </div>
  )
}

/** Image d'une carte d'objet (boutique, coffres) : le pet qui porte l'objet, figé. */
export function CardArt({ item, game }: { item: ShopItemView; game: GameView }): React.JSX.Element {
  if (item.kind !== 'cosmetic') return <Icon name="snowflake" scale={5} />
  const effect = item.slot === 'aura' || item.slot === 'trail'
  return (
    <div className={item.slot === 'trail' ? 'trail-art' : undefined}>
      <PetWithEffects
        stage={item.slot === 'skin' || effect ? game.stage.stage : 1}
        cosmetics={effect ? [] : [item.id]}
        aura={item.slot === 'aura' ? item.id : null}
        trail={item.slot === 'trail' ? item.id : null}
        scale={2}
        still
      />
    </div>
  )
}
