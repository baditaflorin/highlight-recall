import { describe, expect, it } from 'vitest'
import { buildImportResult } from './text'
import { relativeDueLabel } from './date'
import {
  dueHighlights,
  firstReviewLabel,
  initialReviewState,
  recallForecast,
  scheduleNewHighlights,
  scheduleReview,
} from './spacedRepetition'

describe('spaced repetition scheduler', () => {
  it('graduates a new highlight with a good review', () => {
    const now = new Date('2026-05-08T08:00:00.000Z')
    const next = scheduleReview(initialReviewState(now.toISOString()), 'good', now)

    expect(next.repetitions).toBe(1)
    expect(next.intervalDays).toBe(1)
    expect(next.dueAt).toBe('2026-05-09T08:00:00.000Z')
  })

  it('resets repetitions and counts lapses when reviewed again', () => {
    const now = new Date('2026-05-08T08:00:00.000Z')
    const next = scheduleReview(
      {
        dueAt: now.toISOString(),
        intervalDays: 8,
        ease: 2.5,
        repetitions: 3,
        lapses: 0,
      },
      'again',
      now,
    )

    expect(next.repetitions).toBe(0)
    expect(next.intervalDays).toBe(0)
    expect(next.lapses).toBe(1)
    expect(next.ease).toBeLessThan(2.5)
  })

  it('never schedules a "hard" first review further out than "good" or "easy", regardless of the interval saved at import', () => {
    const now = new Date('2026-05-08T08:00:00.000Z')

    // Cards saved by older versions have a random 0-14 day interval from
    // their import. It is not a signal about recall difficulty. Every value
    // should produce the same
    // "hard" first-review interval, and that interval must never exceed
    // what "good" or "easy" would schedule for the identical highlight.
    for (let jitter = 0; jitter <= 14; jitter += 1) {
      const fresh = { dueAt: now.toISOString(), intervalDays: jitter, ease: 2.5, repetitions: 0, lapses: 0 }

      const hard = scheduleReview(fresh, 'hard', now)
      const good = scheduleReview(fresh, 'good', now)
      const easy = scheduleReview(fresh, 'easy', now)

      expect(hard.intervalDays).toBe(1)
      expect(hard.intervalDays).toBeLessThanOrEqual(good.intervalDays)
      expect(hard.intervalDays).toBeLessThanOrEqual(easy.intervalDays)
    }
  })

  it('still scales "hard" off the real previous interval on later reviews', () => {
    const now = new Date('2026-05-08T08:00:00.000Z')
    const reviewed = {
      dueAt: now.toISOString(),
      intervalDays: 8,
      ease: 2.5,
      repetitions: 2,
      lapses: 0,
    }

    const next = scheduleReview(reviewed, 'hard', now)

    expect(next.intervalDays).toBe(10) // ceil(8 * 1.2)
    expect(next.repetitions).toBe(3)
  })

  const sentence =
    'This sentence is long enough to clear the eighteen word and ninety character minimums so it can become a useful review card for a future reader.'
  const cards = (count: number) =>
    buildImportResult({
      fileName: 'book.txt',
      kind: 'text',
      checksum: 'x',
      sections: Array.from({ length: count }, () => ({ text: sentence })),
    }).highlights
  const now = new Date(2026, 5, 4, 17, 0)

  it('makes a small import due on the day it is added', () => {
    const highlights = scheduleNewHighlights(cards(20), now.toISOString())

    expect(dueHighlights(highlights, now)).toHaveLength(20)
    expect(firstReviewLabel(20)).toBe('Due today.')
  })

  it('shares a large import over the next days, a week at most', () => {
    const perDay = (count: number) =>
      recallForecast(scheduleNewHighlights(cards(count), now.toISOString()), 14, now)
        .map((day) => day.count)
        .filter(Boolean)

    expect(perDay(21)).toEqual([11, 10])
    expect(firstReviewLabel(21)).toBe('11 due today, the rest over the next 1 day.')
    expect(perDay(45)).toEqual([15, 15, 15])
    expect(firstReviewLabel(45)).toBe('15 due today, the rest over the next 2 days.')
    expect(perDay(400)).toHaveLength(7)
    expect(Math.max(...perDay(400))).toBe(58)
  })

  it('shows a card on its day from the morning on, and names the day right', () => {
    const [card] = scheduleNewHighlights(cards(1), now.toISOString())
    const reviewed = { ...card, review: scheduleReview(card.review, 'good', now) }
    const nextMorning = new Date(2026, 5, 5, 8, 0)

    expect(relativeDueLabel(card.review.dueAt, now)).toBe('Due today')
    expect(relativeDueLabel(card.review.dueAt, new Date(2026, 5, 4, 9, 0))).toBe('Due today')
    expect(relativeDueLabel(reviewed.review.dueAt, now)).toBe('Due tomorrow')
    expect(dueHighlights([reviewed], now)).toHaveLength(0)
    expect(dueHighlights([reviewed], nextMorning)).toHaveLength(1)
    expect(relativeDueLabel(reviewed.review.dueAt, new Date(2026, 5, 7, 8, 0))).toBe(
      'Due 2 days ago',
    )
  })
})
