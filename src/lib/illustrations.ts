// Hand-drawn illustrations, dropped in public/illustrations/.
// Key: a creature's name (as in program.ts / cards.ts) or an exercise id; value: the file name.
// Anything without an entry falls back to its icon.
export const ILLUSTRATIONS: Record<string, string> = {}

export const illustrationFor = (key: string) => {
  const file = ILLUSTRATIONS[key]
  return file ? `${import.meta.env.BASE_URL}illustrations/${file}` : undefined
}
