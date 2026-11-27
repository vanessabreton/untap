import { illustrationFor } from '../lib/illustrations'
import { Glyph } from './Glyph'

// A card's picture: the hand-drawn illustration when there is one, else the icon.
export function Art({ id, icon, className = '' }: { id: string; icon: string; className?: string }) {
  const src = illustrationFor(id)
  if (src) return <img className={`art-img ${className}`} src={src} alt="" draggable={false} />
  return <Glyph art={icon} className={className} />
}
