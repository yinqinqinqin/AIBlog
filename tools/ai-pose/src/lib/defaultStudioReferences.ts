import type { RecipeState } from '../types/gallery'

// Existing catalog items: a front-facing portrait, a casual outfit and a standard front-facing standing pose.
export const defaultStudioReferenceIds = {
  portrait: 'f2bcf83c430',
  costume: 'SPR-0083',
  pose: 'full_single_P018_front',
} as const

type ReferenceSlot = keyof typeof defaultStudioReferenceIds
export type StudioReferenceDefaults = Partial<Pick<RecipeState, ReferenceSlot>>

const hasCharacter = (recipe: RecipeState) => recipe.mode === 'character' && Boolean(recipe.character)

export function missingStudioReferences(recipe: RecipeState): ReferenceSlot[] {
  return (Object.keys(defaultStudioReferenceIds) as ReferenceSlot[]).filter(slot => !recipe[slot] && !(slot === 'portrait' && hasCharacter(recipe)))
}

export function fillStudioReferences(recipe: RecipeState, defaults: StudioReferenceDefaults): RecipeState {
  const mode = hasCharacter(recipe) ? 'character' : 'mix'
  if (!missingStudioReferences(recipe).length && recipe.mode === mode) return recipe
  return {
    ...recipe,
    mode,
    portrait: recipe.portrait ?? (hasCharacter(recipe) ? null : defaults.portrait ?? null),
    costume: recipe.costume ?? defaults.costume ?? null,
    pose: recipe.pose ?? defaults.pose ?? null,
  }
}
