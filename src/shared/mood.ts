// Humeur du pet, décidée par le process main (game/mood.ts) et jouée par le pet (pet/behavior.ts).

/**
 * Humeur durable (change rarement, envoyée seulement quand elle change) :
 *  - normal : se promène, s'assoit ;
 *  - coding : tape sur son mini-clavier (tu codes) ;
 *  - focus  : longue session → il va dans un coin et tape sans bouger (ne pas te distraire) ;
 *  - sleep  : plus aucune entrée sur le PC depuis un moment → il dort ;
 *  - sad    : rien codé hier ni aujourd'hui.
 */
export type PetMood = 'normal' | 'coding' | 'focus' | 'sleep' | 'sad'

/** Réaction ponctuelle (quelques secondes), puis retour à l'humeur. */
export type PetReaction = 'happy' | 'panic'

export const PET_MOODS: readonly PetMood[] = ['normal', 'coding', 'focus', 'sleep', 'sad']
