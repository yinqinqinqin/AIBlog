export const DEFAULT_DOUBAO_MODEL = 'doubao-seedream-5.5'
export const SEEDREAM55 = 'doubao-seedream-5-5-261028'

export function normalizeSeedream(model: string) {
  return /^doubao-seedream-5[.-]5$/i.test(model.trim()) ? SEEDREAM55 : model.trim()
}

export function singleOnly(model: string) {
  return /^doubao-seedream-5-5(?:-|$)/i.test(normalizeSeedream(model))
}
