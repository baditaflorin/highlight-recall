import type { Highlight, ReviewGrade, ReviewState } from './types'
import { addDays, daysUntil, nowIso } from './date'

const NEW_PER_DAY = 20
const MAX_FIRST_DAYS = 7

// A new card is due on the day it is added. Only an import of more than
// NEW_PER_DAY cards is shared out, in reading order, over the next few days
// (a week at most, so a long book gives more than NEW_PER_DAY a day).
export function firstReviewDays(count: number) {
  return Math.min(MAX_FIRST_DAYS, Math.max(1, Math.ceil(count / NEW_PER_DAY)))
}

export const initialReviewState = (createdAt = nowIso(), daysFromNow = 0): ReviewState => ({
  dueAt: addDays(new Date(createdAt), daysFromNow).toISOString(),
  intervalDays: 0,
  ease: 2.5,
  repetitions: 0,
  lapses: 0,
})

export function scheduleNewHighlights(highlights: Highlight[], createdAt = nowIso()): Highlight[] {
  const days = firstReviewDays(highlights.length)
  return highlights.map((highlight, index) => ({
    ...highlight,
    review: initialReviewState(createdAt, Math.floor((index * days) / highlights.length)),
  }))
}

export function firstReviewLabel(count: number) {
  const days = firstReviewDays(count)
  if (count === 0) return ''
  if (days === 1) return 'Due today.'
  const today = Math.ceil(count / days)
  return `${today} due today, the rest over the next ${days - 1} day${days === 2 ? '' : 's'}.`
}

export function scheduleReview(state: ReviewState, grade: ReviewGrade, reviewedAt = new Date()) {
  const next = { ...state }
  const oldEase = state.ease

  if (grade === 'again') {
    next.repetitions = 0
    next.intervalDays = 0
    next.ease = Math.max(1.3, oldEase - 0.2)
    next.lapses = state.lapses + 1
  }

  if (grade === 'hard') {
    next.repetitions = state.repetitions + 1
    // Cards saved by older versions carry a random 0-14 day interval from
    // their import, which says nothing about recall strength. Basing the very
    // first "hard" interval on it let it balloon past "good" (fixed at 1 day)
    // or "easy" (fixed at 3 days). Anchor the first repetition to a fixed
    // short interval like the other grades do.
    next.intervalDays =
      state.repetitions === 0 ? 1 : Math.max(1, Math.ceil(Math.max(1, state.intervalDays) * 1.2))
    next.ease = Math.max(1.3, oldEase - 0.15)
  }

  if (grade === 'good') {
    next.repetitions = state.repetitions + 1
    next.intervalDays =
      state.repetitions === 0 ? 1 : Math.ceil(Math.max(1, state.intervalDays) * oldEase)
    next.ease = oldEase
  }

  if (grade === 'easy') {
    next.repetitions = state.repetitions + 1
    next.intervalDays =
      state.repetitions === 0 ? 3 : Math.ceil(Math.max(1, state.intervalDays) * (oldEase + 0.3))
    next.ease = Math.min(3.2, oldEase + 0.15)
  }

  const dueAt = addDays(reviewedAt, next.intervalDays)
  next.dueAt = dueAt.toISOString()
  next.lastReviewedAt = reviewedAt.toISOString()

  return next
}

// Due from the start of its day, not from the hour of the last review: a card
// reviewed in the evening is there the next morning, as the forecast says.
export function dueHighlights(highlights: Highlight[], at = new Date()) {
  return highlights
    .filter((highlight) => daysUntil(highlight.review.dueAt, at) <= 0)
    .sort((a, b) => new Date(a.review.dueAt).getTime() - new Date(b.review.dueAt).getTime())
}

export function reviewLoad(highlights: Highlight[], at = new Date()) {
  const due = dueHighlights(highlights, at).length
  const learned = highlights.filter((highlight) => highlight.review.repetitions > 0).length
  const lapses = highlights.reduce((total, highlight) => total + highlight.review.lapses, 0)

  return { due, learned, lapses }
}

export function recallForecast(highlights: Highlight[], days = 14, startAt = new Date()) {
  const forecast = []
  for (let i = 0; i <= days; i++) {
    const date = addDays(startAt, i)
    // Cards from earlier days wait in today's queue, so they count as today.
    const dueCount = highlights.filter(
      (h) => Math.max(0, daysUntil(h.review.dueAt, startAt)) === i,
    ).length
    forecast.push({ date: date.toISOString(), count: dueCount })
  }
  return forecast
}
