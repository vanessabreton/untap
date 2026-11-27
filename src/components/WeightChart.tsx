import { useRef, useState } from 'react'
import { addDays, daysBetween, formatShort, formatWeight } from '../lib/dates'
import type { TrendPoint } from '../lib/weight'

interface Props {
  points: TrendPoint[]
  periodStarts: string[]
  from: string
  to: string
}

const W = 340
const H = 200
const PAD = { top: 12, right: 12, bottom: 24, left: 36 }
const X_ANCHORS = ['start', 'middle', 'end'] as const

export function WeightChart({ points, periodStarts, from, to }: Props) {
  const [hover, setHover] = useState<TrendPoint | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const visible = points.filter((p) => p.date >= from && p.date <= to)
  if (visible.length === 0) return <p className="empty">Pas encore de pesée sur cette période.</p>

  const values = visible.flatMap((p) => [p.weight, p.trend])
  const min = Math.floor(Math.min(...values) - 0.5)
  const max = Math.ceil(Math.max(...values) + 0.5)
  const span = Math.max(1, daysBetween(from, to))
  const x = (date: string) => PAD.left + (daysBetween(from, date) / span) * (W - PAD.left - PAD.right)
  const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * (H - PAD.top - PAD.bottom)

  const step = Math.max(1, Math.ceil((max - min) / 4))
  const ticks: number[] = []
  for (let v = min; v <= max; v += step) ticks.push(v)

  const xTicks = [0, 0.5, 1].map((f) => addDays(from, Math.round(span * f)))
  const trendPath = visible.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.trend).toFixed(1)}`).join('')

  const onMove = (e: React.PointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect()
    const px = ((e.clientX - rect.left) / rect.width) * W
    const nearest = visible.reduce((a, b) => (Math.abs(x(b.date) - px) < Math.abs(x(a.date) - px) ? b : a))
    setHover(nearest)
  }

  return (
    <figure className="chart">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Pesées quotidiennes et tendance du poids"
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line className="grid" x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} />
            <text className="axis" x={PAD.left - 6} y={y(v) + 3} textAnchor="end">{v}</text>
          </g>
        ))}
        {xTicks.map((d, i) => (
          <text key={d} className="axis" x={x(d)} y={H - 6} textAnchor={X_ANCHORS[i]}>{formatShort(d)}</text>
        ))}
        {periodStarts.filter((d) => d >= from && d <= to).map((d) => (
          <g key={d}>
            <line className="cycle" x1={x(d)} x2={x(d)} y1={PAD.top} y2={H - PAD.bottom} />
            <text className="axis" x={x(d) + 3} y={PAD.top + 8}>J1</text>
          </g>
        ))}
        {visible.map((p) => (
          <circle key={p.date} className="raw" cx={x(p.date)} cy={y(p.weight)} r={2.5} />
        ))}
        <path className="trend" d={trendPath} />
        {hover && (
          <g>
            <line className="crosshair" x1={x(hover.date)} x2={x(hover.date)} y1={PAD.top} y2={H - PAD.bottom} />
            <circle className="trend-dot" cx={x(hover.date)} cy={y(hover.trend)} r={4} />
          </g>
        )}
      </svg>
      <figcaption className="chart-tip" aria-live="polite">
        {hover ? (
          <>
            <strong>{formatShort(hover.date)}</strong> · pesée {formatWeight(hover.weight)} lb · tendance <strong>{formatWeight(hover.trend)} lb</strong>
          </>
        ) : (
          <span className="legend"><i className="key-trend" /> Tendance <i className="key-raw" /> Pesées <i className="key-cycle" /> Début du cycle</span>
        )}
      </figcaption>
    </figure>
  )
}
