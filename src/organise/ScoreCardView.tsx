// One printed score card (score-cards-print.md WI-3): who and where, what the
// task is, a QR code to the pilot's capture screen, and a table of blank boxes
// for the scorer. It is paper, so it draws black on white whatever the app's
// colour scheme; scoreCards.css sizes it for print.

import { memo, type CSSProperties } from 'react'
import { QrCode } from './QrCode'
import type { ScoreCard } from './scoreCards'

export interface CardHeader {
  /** "Winter Open · Riverside field · 14 to 15 March 2026" */
  line: string
}

export const ScoreCardView = memo(function ScoreCardView({
  card,
  header,
  url,
}: {
  card: ScoreCard
  header: CardHeader
  url: string
}) {
  return (
    <article
      className="score-card"
      style={{ '--n': card.rows.length } as CSSProperties}
      aria-label={`${card.name}, ${placeText(card)}`}
    >
      <header className="score-card__head">
        <div>
          <div className="score-card__comp">{header.line}</div>
          <div className="score-card__pilot">{card.name}</div>
        </div>
        <div className="score-card__number">No. {card.competitorNumber}</div>
      </header>

      <div className="score-card__mid">
        <div className="score-card__task">
          <div className="score-card__tags">
            <span className="score-card__tag">Round {card.roundOrdinal}</span>
            {card.multiTask && <span className="score-card__tag">Task-round {card.taskRoundOrdinal}</span>}
            <span className="score-card__tag score-card__tag--solid">Group {card.groupOrdinal}</span>
            {card.spot !== undefined && (
              <span className="score-card__tag score-card__tag--solid">Spot {card.spot}</span>
            )}
          </div>
          <div className="score-card__task-name">{card.taskName}</div>
          <div>{card.taskLines.join('. ')}.</div>
        </div>
        <QrCode text={url} label={`Opens ${card.name}'s ${placeText(card)}`} />
      </div>

      <table className="score-card__table">
        <thead>
          <tr>
            <th className="score-card__flight">Flt</th>
            {card.hasTargets && <th className="score-card__target">Target</th>}
            {card.columns.map((column) => (
              <th key={column.name} className={column.input === 'yesNo' ? 'score-card__yn' : undefined}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {card.rows.map((row) => (
            <tr key={row.flight}>
              <td className="score-card__flight">{row.flight}</td>
              {card.hasTargets && <td className="score-card__target">{row.target ?? ''}</td>}
              {card.columns.map((column) => (
                <td key={column.name} className={column.input === 'yesNo' ? 'score-card__yn' : undefined}>
                  {column.input === 'yesNo' ? 'Y / N' : ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <footer className="score-card__foot">
        <span className="score-card__line score-card__line--wide">Notes / penalty</span>
        <span className="score-card__line">Timed by</span>
      </footer>
    </article>
  )
})

function placeText(card: ScoreCard): string {
  return `round ${card.roundOrdinal}${card.multiTask ? `, task-round ${card.taskRoundOrdinal}` : ''}, ${card.taskName}`
}
