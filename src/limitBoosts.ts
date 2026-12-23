/** Temporary daily limit boosts, granted from the finish page. */

export interface LimitBoostMaps {
    review: Record<string, number>;
    fresh: Record<string, number>;
}

/** Keep only positive integer allowances from hand-edited data. */
export function sanitizeLimitBoosts(value: unknown): Record<string, number> {
    const out: Record<string, number> = {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
    for (const [deck, raw] of Object.entries(value)) {
        const count = Number(raw);
        if (!Number.isFinite(count) || count <= 0) continue;
        const amount = Math.floor(count);
        if (amount > 0) out[deck] = amount;
    }
    return out;
}

/**
 * Restore persisted boosts for the same study day only. A boost is today's
 * extra allowance - after the configured day boundary it must expire, just
 * like the daily quota it extends.
 */
export function restoreLimitBoosts(
    dayKey: string,
    savedDay: unknown,
    rawReview: unknown,
    rawFresh: unknown,
): LimitBoostMaps {
    if (savedDay !== dayKey) return { review: {}, fresh: {} };
    return {
        review: sanitizeLimitBoosts(rawReview),
        fresh: sanitizeLimitBoosts(rawFresh),
    };
}
