import { RARITY_LABEL, type CardDef } from '../lib/cards'
import { Glyph } from './Glyph'

const pips = (cost: string) => cost.match(/\d+|[WUBRGC]/g) ?? []

interface Props {
  card: CardDef
  count?: number
  locked?: boolean
  dim?: boolean
  hint?: string
  onClick?: () => void
  delay?: number
}

export function Card({ card, count, locked, dim, hint, onClick, delay }: Props) {
  const className = `mtg-card color-${card.color} rarity-${card.rarity}${locked || dim ? ' locked' : ''}${delay != null ? ' reveal' : ''}`
  return (
    <article className={className} style={delay != null ? { animationDelay: `${delay}ms` } : undefined} onClick={onClick}>
      <div className="mtg-inner">
        <header className="mtg-title">
          <span>{locked ? '???' : card.name}</span>
          <span className="mtg-cost">
            {pips(card.cost).map((p, i) => (
              <i key={i} className={`pip pip-${/\d/.test(p) ? 'N' : p}`}>{/\d/.test(p) ? p : ''}</i>
            ))}
          </span>
        </header>
        <div className="mtg-art" aria-hidden="true"><Glyph art={locked ? '❔' : card.art} className="card-art" /></div>
        <div className="mtg-type">
          <span>{card.type}</span>
          <i className="gem" title={RARITY_LABEL[card.rarity]} />
        </div>
        <div className="mtg-text">
          {locked ? <p>{hint}</p> : (
            <>
              <p>{card.text}</p>
              {card.flavor && <p className="flavor">{card.flavor}</p>}
            </>
          )}
        </div>
      </div>
      {count != null && count > 1 && <span className="mtg-count">×{count}</span>}
    </article>
  )
}
