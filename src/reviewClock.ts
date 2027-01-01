import { answerTimeBreakdown, DEFAULT_SLOW_STEP } from './answerTime';
import type { AnswerTimeBreakdown } from './answerTime';
import type { CardRecord } from './card';
import type { FakeCardSettings } from './settings';

/** `m:ss`, for both clocks and the rating nudge. */
export function formatClock(totalSeconds: number): string {
    const safe = Math.max(0, Math.floor(totalSeconds));
    return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

/** The answering/memorising budget for one card, from the current settings. */
export function recallBudget(
    card: CardRecord,
    settings: FakeCardSettings,
    ocrText = '',
): AnswerTimeBreakdown {
    return answerTimeBreakdown(card, settings.answerTimeBase, {
        secondsPerChunk: settings.answerTimeSecondsPerChunk,
        passes: settings.answerTimePasses,
        firstPassSeconds: settings.answerTimeFirstPass,
        historyWeight: settings.answerTimeHistoryWeight,
        memoryWeight: settings.answerTimeMemoryWeight,
        imageChars: settings.answerTimeImageChars,
    }, ocrText);
}

/** Playback can never shrink the answer budget below this fraction. */
export const MIN_ASSISTED_BUDGET_RATIO = 0.2;

/**
 * The answer budget left after playback was used.
 *
 * Starting a clip applies the percentage discount once; every second played
 * then removes one more second from the budget. The floor keeps the result
 * usable when a long clip was played.
 */
export function assistedBudgetSeconds(
    baseSeconds: number,
    penaltyPercent: number,
    playbackSeconds: number,
): number {
    const base = Number(baseSeconds);
    if (!Number.isFinite(base) || base <= 0) return 0;
    const percent = Number(penaltyPercent);
    const safePercent = Number.isFinite(percent) ? Math.min(80, Math.max(0, percent)) : 30;
    const played = Number(playbackSeconds);
    const safePlayed = Number.isFinite(played) ? Math.max(0, played) : 0;
    return Math.max(
        base * MIN_ASSISTED_BUDGET_RATIO,
        base * (1 - safePercent / 100) - safePlayed,
    );
}

/** Size of one step of overtime, in multiples of the budget. */
export function slowStep(settings: FakeCardSettings): number {
    const value = Number(settings.answerTimeSlowStep);
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_SLOW_STEP;
}

/** Hard points one slow step is worth; 0 turns the scoring off. */
export function slowPointsPerStep(settings: FakeCardSettings): number {
    const value = Number(settings.answerTimeSlowPoints);
    return Number.isFinite(value) && value > 0 ? value : 0;
}

/** A single slow answer can add at most this many slow steps. */
export const MAX_SLOW_STEPS_PER_REVIEW = 2;

/** The question-side answering capsule always stops at twice its budget. */
export const ANSWER_CLOCK_CAP_RATIO = 2;

/**
 * Seconds at which a clock freezes. The question/answering clock is fixed at
 * twice its one-pass budget; the memory clock uses the slow-recall stopping
 * point so its last scoreable slow step can still show. The displayed and
 * recorded time never grows past this value.
 */
export function clockStopSeconds(budgetSeconds: number, settings: FakeCardSettings): number {
    const budget = Math.max(1, Number.isFinite(budgetSeconds) ? budgetSeconds : 1);
    return Math.max(1, Math.floor(slowStopRatio(settings) * budget));
}

/** Effective cap (seconds) for the question-side answering clock: 2x budget. */
export function questionClockCapSeconds(onePassSeconds: number): number {
    const budget = Math.max(1, Number.isFinite(onePassSeconds) ? onePassSeconds : 1);
    return Math.max(1, Math.floor(ANSWER_CLOCK_CAP_RATIO * budget));
}

/**
 * Ratio at which the clock display freezes.
 *
 * It has to wait for the last scoreable slow step, otherwise the badge stops
 * at the first step (+0.5 by default) and never shows the second (+1) even
 * though the rating still records it.
 */
export function slowStopRatio(settings: FakeCardSettings): number {
    return Math.max(1.5, 1 + slowStep(settings) * MAX_SLOW_STEPS_PER_REVIEW);
}

/**
 * Failing points a recall at `ratio` times the budget has earned.
 *
 * One step is `answerTimeSlowStep` budgets past the first: with the defaults
 * (0.5 and 0.5) 1.5x is one step and 2x is two, so 0.5 and 1 point. A very
 * long pause stops accumulating after two steps, so one slow answer cannot
 * add an unbounded pile of Hard points.
 */
export function pointsForRatio(ratio: number, settings: FakeCardSettings): number {
    const perStep = slowPointsPerStep(settings);
    if (perStep <= 0) return 0;
    const step = slowStep(settings);
    const over = ratio - 1;
    if (over < step) return 0;
    const steps = Math.min(MAX_SLOW_STEPS_PER_REVIEW, Math.floor(over / step));
    return Math.round(steps * perStep * 100) / 100;
}
