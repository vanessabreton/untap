import { useState } from 'react'
import { ART } from '../lib/art.generated'
import { ICONS } from '../lib/icons.generated'

interface Props {
  art: string
  className?: string
}

// Engraved-style illustration: a tinted silhouette with an ink outline and hatched shading.
// Falls back to the raw emoji when no illustration is mapped.
// Public-domain engraving when one is available: ink lines over a colour wash shaped like the subject.
// Engravings only read at illustration size; small icons keep the crisp silhouettes.
const ILLUSTRATION = /\b(fight-art|arena-art|boss-art|army-art|booster-pack|victory-creature|card-art|sheet-portrait|manicule|fleuron|lab)\b/

export function Glyph({ art, className = '' }: Props) {
  const [broken, setBroken] = useState(false)
  const engraving = !broken && (ILLUSTRATION.test(className) || !ICONS[art]) ? ART[art] : undefined
  if (engraving) {
    const src = `${import.meta.env.BASE_URL}art/${engraving.slug}`
    return (
      <span className={`engraving ${className}`} aria-hidden="true">
        {engraving.fill && <span className="engraving-fill" style={{ maskImage: `url(${src}-fill.webp)`, WebkitMaskImage: `url(${src}-fill.webp)` }} />}
        <img src={`${src}.webp`} alt="" draggable={false} onError={() => setBroken(true)} />
      </span>
    )
  }
  const body = ICONS[art]
  // A missing engraving with no icon behind it (an ornament) simply disappears.
  if (!body) return ART[art] ? null : <span className={`glyph-emoji ${className}`} aria-hidden="true">{art}</span>
  return (
    <svg className={`glyph ${className}`} viewBox="-24 -24 560 560" aria-hidden="true" focusable="false">
      <g className="glyph-fill" dangerouslySetInnerHTML={{ __html: body }} />
      <g className="glyph-hatch" dangerouslySetInnerHTML={{ __html: body }} />
    </svg>
  )
}

export function GlyphDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <pattern id="hatch" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(-40)">
          <rect width="5" height="14" fill="#2b1d10" />
        </pattern>
        <linearGradient id="shade-g" x1="0" y1="0" x2=".8" y2="1">
          <stop offset=".45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity=".85" />
        </linearGradient>
        <mask id="shade" maskContentUnits="objectBoundingBox">
          <rect width="1" height="1" fill="url(#shade-g)" />
        </mask>
      </defs>
    </svg>
  )
}
