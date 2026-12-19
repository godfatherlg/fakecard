/**
 * Pure decision helpers for child cards, ported from the True Recall PR and
 * kept free of Obsidian imports so they stay easy to reason about.
 *
 * Ratings arrive newest first, as returned by `ReviewStore.recentForCard()`:
 * 1 = Again, 2 = Hard, 3 = Good, 4 = Easy.
 */
import type { CardRecord } from './card';
import { DEFAULT_DAY_START_HOUR, studyDayKey } from './studyDay';

/**
 * The cutoff a parent card's failing score counts from.
 *
 * A parent that returns after its child cards graduate starts over from the
 * last graduation, so the misses that justified the child flow are not held
 * against it again. New graduations also write `childScoreResetAt`, which
 * keeps the reset even if the graduated children are later removed; older
 * data without `graduatedAt` falls back to the child's `updated` time.
 */
export function effectiveChildScoreReset(
    card: Pick<CardRecord, 'id' | 'childScoreResetAt'>,
    cards: readonly CardRecord[],
): string | undefined {
    let reset = card.childScoreResetAt;
    const manual = reset ? Date.parse(reset) : NaN;
    let best = Number.isFinite(manual) ? manual : -Infinity;
    for (const child of cards) {
        if (child.childOf !== card.id || !child.graduated) continue;
        const at = Date.parse(child.graduatedAt ?? child.updated);
        if (!Number.isFinite(at) || at <= best) continue;
        best = at;
        reset = new Date(at).toISOString();
    }
    return reset;
}

/** The last `streak` ratings are all Good or Easy. */
export function isGraduatable(
    ratings: readonly number[],
    streak: number,
): boolean {
    if (streak <= 0 || ratings.length < streak) return false;
    return ratings.slice(0, streak).every((rating) => rating >= 3);
}

/**
 * How badly the recent reviews went. Hard adds 1 and Again adds `againScore`
 * (0..3), so both keep the failing run going; any Good or Easy ends it.
 *
 * `againScore` is a setting on purpose: Again is the "did not recall it at
 * all" rating, so it normally weighs more than Hard. With 0 an Again still
 * counts as part of the run but never pushes the score towards the threshold.
 */
export function hardStreakScore(
    ratings: readonly number[],
    againScore = 2,
): number {
    let score = 0;
    for (const rating of ratings) {
        if (rating === 2) score += 1;
        else if (rating === 1) score += againScore;
        else break;
    }
    return score;
}

/** The recent failing run scores at least `streak`. */
export function hasHardStreak(
    ratings: readonly number[],
    streak: number,
    againScore = 2,
): boolean {
    return streak > 0 && hardStreakScore(ratings, againScore) >= streak;
}

/** One review as the child-card score needs it. */
export interface ScoredReview {
    rating: number;
    /** ISO time of the review, used to group the new card's first day. */
    at?: string;
    /** The card's very first review; it must not start a failing run by itself. */
    wasNew?: boolean;
    /** Hard points earned by recalling too slowly (fractional by design). */
    slowPoints?: number;
    /** Older entries: a slow recall counted as one whole point. */
    slow?: boolean;
}

function localDay(at?: string, dayStartHour = DEFAULT_DAY_START_HOUR): string | null {
    if (!at) return null;
    const date = new Date(at);
    if (Number.isNaN(date.getTime())) return null;
    return studyDayKey(date, dayStartHour);
}

/**
 * The failing score, with slow recalls counted.
 *
 * Overtime is worth a fraction of a Hard per step past the budget, so it adds
 * to the run instead of replacing the rating. Any Good or Easy ends the run,
 * slow or not: a card answered correctly while distracted was not a failure,
 * and keeping the run alive would reward wandering off.
 */
export function childScore(
    logs: readonly ScoredReview[],
    againScore = 2,
): number {
    let score = 0;
    for (const log of logs) {
        // A pass ends the run, whatever the clock said.
        if (log.rating >= 3) break;
        const slowPoints = log.slowPoints ?? (log.slow ? 1 : 0);
        score += log.rating === 2 ? 1 : againScore;
        score += slowPoints;
    }
    return score;
}

/**
 * The failing score used for the child-card prompt.
 *
 * The first review of a new card is never counted. While the card is still
 * inside its new-card learning steps, every follow-up review belongs to the
 * same learning flow, even when the flow spans several local days (for
 * example a 1m/10m step resumed the next day). That flow contributes only
 * its latest follow-up review: Hard counts 1, Again keeps its configured
 * weight, and Good/Easy ends the failing run. Once the card graduates, later
 * review failures count normally again.
 *
 * For a card that is no longer in that flow, the legacy rule still applies:
 * the first local day contributes at most the newest follow-up review, and
 * later days count normally. If learning steps are off, the first review is
 * counted normally too.
 *
 * `resetAt` is a per-card manual cutoff: reviews at or before it are ignored,
 * so "reset the failing score" starts a fresh count without touching history.
 */
export function childFailingScore(
    logs: readonly ScoredReview[],
    againScore = 2,
    learningStepsEnabled = true,
    learningFlowActive = false,
    resetAt?: string,
    dayStartHour = DEFAULT_DAY_START_HOUR,
): number {
    const resetTime = resetAt ? Date.parse(resetAt) : NaN;
    const recent = Number.isFinite(resetTime)
        ? logs.filter((log) => {
            const at = log.at ? Date.parse(log.at) : NaN;
            return Number.isFinite(at) && at > resetTime;
        })
        : logs;
    // Without learning steps a new card only appears once on its first day;
    // count that review normally. The slow-answer cap still keeps one slow
    // failure from reaching the child threshold by itself.
    if (!learningStepsEnabled) return childScore(recent, againScore);
    if (learningFlowActive) {
        const latest = recent.find((log) => !log.wasNew);
        return latest ? childScore([latest], againScore) : 0;
    }
    const firstNew = recent.find((log) => log.wasNew);
    const firstDay = firstNew ? localDay(firstNew.at, dayStartHour) : null;
    let keptFirstDayReview = false;
    const counted = recent.filter((log) => {
        if (log.wasNew) return false;
        if (!firstDay || localDay(log.at, dayStartHour) !== firstDay) return true;
        if (keptFirstDayReview) return false;
        keptFirstDayReview = true;
        return true;
    });
    return childScore(counted, againScore);
}
