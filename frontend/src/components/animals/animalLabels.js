export const healthStates = ['healthy', 'watch', 'treatment', 'quarantine']

export function animalLabel(t, group, key) {
  const name = key.charAt(0).toUpperCase() + key.slice(1)
  return t('animalsPage.' + group + name, { defaultValue: name })
}
