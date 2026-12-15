/**
 * Pure decision helpers for child cards, ported from the True Recall PR and
 * kept free of Obsidian imports so they stay easy to reason about.
 *
 * Ratings arrive newest first, as returned by `ReviewStore.recentForCard()`:
 * 1 = Again, 2 = Hard, 3 = Good, 4 = Easy.
 */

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

function localDay(at?: string): string | null {
    if (!at) return null;
    const date = new Date(at);
    if (Number.isNaN(date.getTime())) return null;
    return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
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
 * The first review of a new card is never counted. When learning steps
 * (1m/10m) bring the same new card back several times on its first local day,
 * that first day still contributes at most one entry: the newest follow-up
 * review of that day. Later days count normally. If learning steps are off,
 * the first day contains only the `wasNew` review and contributes nothing.
 */
export function childFailingScore(
    logs: readonly ScoredReview[],
    againScore = 2,
    learningStepsEnabled = true,
): number {
    // Without learning steps a new card only appears once on its first day;
    // count that review normally. The slow-answer cap still keeps one slow
    // failure from reaching the child threshold by itself.
    if (!learningStepsEnabled) return childScore(logs, againScore);
    const firstNew = logs.find((log) => log.wasNew);
    const firstDay = firstNew ? localDay(firstNew.at) : null;
    let keptFirstDayReview = false;
    const counted = logs.filter((log) => {
        if (log.wasNew) return false;
        if (!firstDay || localDay(log.at) !== firstDay) return true;
        if (keptFirstDayReview) return false;
        keptFirstDayReview = true;
        return true;
    });
    return childScore(counted, againScore);
}
