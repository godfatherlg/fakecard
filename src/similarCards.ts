import type { CardRecord } from './card';
import { bigramProfile, diceProfiles, normalizeSourceText, type BigramProfile } from './sourceLocate';

/** Similarity at or above this level turns the button red. */
export const SIMILAR_CARD_RED_THRESHOLD = 90;
/** For Q&A vs Q&A: question similarity counts three times as much as answer. */
const FRONT_WEIGHT = 0.75;
const BACK_WEIGHT = 0.25;

export interface SimilarCardHit {
    card: CardRecord;
    /** Percentage, 0-100. */
    score: number;
}

/** Whole-card text for uniform comparison (cloze, map, read, cross-type QA). */
export function cardWholeText(card: CardRecord): string {
    switch (card.type) {
        case 'cloze':
            return card.clozeText || `${card.front}\n${card.back}`;
        case 'map':
            return card.mapText || card.front;
        case 'read':
            return card.front;
        case 'image':
            return '';
        default:
            return `${card.front}\n${card.back}`;
    }
}

const profileCache = new Map<string, BigramProfile>();
const PROFILE_CACHE_LIMIT = 4000;

function profileFor(text: string): BigramProfile {
    const key = normalizeSourceText(text);
    const cached = profileCache.get(key);
    if (cached) return cached;
    const built = bigramProfile(key);
    if (profileCache.size >= PROFILE_CACHE_LIMIT) profileCache.clear();
    profileCache.set(key, built);
    return built;
}

function sameGroup(a: CardRecord, b: CardRecord): boolean {
    return Boolean((a.clozeGroupId && a.clozeGroupId === b.clozeGroupId)
        || (a.mapGroupId && a.mapGroupId === b.mapGroupId));
}

/**
 * Content similarity between two cards, as a percentage.
 *
 * Q&A vs Q&A scores the question and answer separately and combines them as
 * `A * 0.75 + B * 0.25`, so cards sharing one question ("one question, several
 * answers") are flagged even when the answers differ. Every other combination
 * (including cloze and mind-map cards, which are both outline text) uses one
 * equal-weight Dice coefficient over whole-card text.
 */
export function cardSimilarity(a: CardRecord, b: CardRecord): number {
    if (a.id === b.id || sameGroup(a, b)) return 0;

    if (a.type === 'image' || b.type === 'image') {
        const pa = a.image?.path?.trim().toLowerCase() ?? '';
        const pb = b.image?.path?.trim().toLowerCase() ?? '';
        return pa && pa === pb ? 100 : 0;
    }

    if (a.type === 'qa' && b.type === 'qa') {
        const front = diceProfiles(profileFor(a.front), profileFor(b.front));
        const back = diceProfiles(profileFor(a.back), profileFor(b.back));
        return Math.round((FRONT_WEIGHT * front + BACK_WEIGHT * back) * 1000) / 10;
    }

    return Math.round(diceProfiles(profileFor(cardWholeText(a)), profileFor(cardWholeText(b))) * 1000) / 10;
}

/** Other cards at or above `thresholdPercent`, sorted by similarity descending. */
export function findSimilarCards(
    target: CardRecord,
    cards: readonly CardRecord[],
    thresholdPercent: number,
    limit = 20,
): SimilarCardHit[] {
    if (thresholdPercent > 100) return [];
    const hits: SimilarCardHit[] = [];
    for (const card of cards) {
        if (!card?.id || card.id === target.id) continue;
        const score = cardSimilarity(target, card);
        if (score >= thresholdPercent) hits.push({ card, score });
    }
    hits.sort((a, b) => b.score - a.score || a.card.id.localeCompare(b.card.id));
    return hits.slice(0, limit);
}
