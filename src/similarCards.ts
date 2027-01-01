import type { CardRecord } from './card';
import { bigramProfile, diceProfiles, normalizeSourceText, type BigramProfile } from './sourceLocate';
import { ocrPlainText } from './ocr';

/** Default red threshold, overridable in settings. */
export const SIMILAR_CARD_RED_DEFAULT = 90;
/** Default question share when weighted Q&A matching is enabled (75 / 25). */
export const SIMILAR_CARD_FRONT_DEFAULT = 75;
const DEFAULT_FRONT_SHARE = 0.75;

export interface SimilarityOptions {
    /** Score Q&A vs Q&A as A * frontShare + B * (1 - frontShare). */
    weightedQa: boolean;
    /** Question share, 0-1; answer+notes get the remaining share. */
    frontShare: number;
    /** OCR text by card id, used for image cards that have OCR. */
    ocrTexts?: ReadonlyMap<string, string>;
}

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

/** Answer plus study notes, used as the lower-weighted side of Q&A vs Q&A. */
function cardAnswerAndNotes(card: CardRecord): string {
    return [card.back, card.pathPoint, card.differentiationPoint]
        .filter((part): part is string => Boolean(part?.trim()))
        .join('\n');
}

/** Whole card plus answer and study notes, used for all non-QA-pair matches. */
function cardContentWithNotes(card: CardRecord): string {
    return [cardWholeText(card), card.back, card.pathPoint, card.differentiationPoint]
        .filter((part): part is string => Boolean(part?.trim()))
        .join('\n');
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
 * By default every pair compares whole-card text (including answer, recall
 * paths and differentiation notes) with one equal-weight Dice coefficient.
 * When `options.weightedQa` is enabled, Q&A vs Q&A instead scores the question
 * (A) and answer plus study notes (B) separately and combines them as
 * `A * frontShare + B * (1 - frontShare)`, so "one question, several answers"
 * cards are flagged even when the answers differ.
 */
export function cardSimilarity(
    a: CardRecord,
    b: CardRecord,
    options: SimilarityOptions = { weightedQa: false, frontShare: DEFAULT_FRONT_SHARE },
): number {
    if (a.id === b.id || sameGroup(a, b)) return 0;

    if (a.type === 'image' || b.type === 'image') {
        const ocrA = options.ocrTexts?.get(a.id)?.trim() ?? '';
        const ocrB = options.ocrTexts?.get(b.id)?.trim() ?? '';
        // An image card with OCR content is scored by its OCR text, like any
        // other card; only bare image cards fall back to identical image paths.
        if (ocrA || ocrB) {
            const textA = ocrA ? ocrPlainText(ocrA) : cardContentWithNotes(a);
            const textB = ocrB ? ocrPlainText(ocrB) : cardContentWithNotes(b);
            return Math.round(diceProfiles(profileFor(textA), profileFor(textB)) * 1000) / 10;
        }
        const pa = a.image?.path?.trim().toLowerCase() ?? '';
        const pb = b.image?.path?.trim().toLowerCase() ?? '';
        return pa && pa === pb ? 100 : 0;
    }

    if (options.weightedQa && a.type === 'qa' && b.type === 'qa') {
        const share = Math.max(0, Math.min(1, options.frontShare));
        const front = diceProfiles(profileFor(a.front), profileFor(b.front));
        const back = diceProfiles(profileFor(cardAnswerAndNotes(a)), profileFor(cardAnswerAndNotes(b)));
        return Math.round((share * front + (1 - share) * back) * 1000) / 10;
    }

    return Math.round(diceProfiles(profileFor(cardContentWithNotes(a)), profileFor(cardContentWithNotes(b))) * 1000) / 10;
}

/** Other cards at or above `thresholdPercent`, sorted by similarity descending. */
export function findSimilarCards(
    target: CardRecord,
    cards: readonly CardRecord[],
    thresholdPercent: number,
    limit = 20,
    options: SimilarityOptions = { weightedQa: false, frontShare: DEFAULT_FRONT_SHARE },
): SimilarCardHit[] {
    if (thresholdPercent > 100) return [];
    const hits: SimilarCardHit[] = [];
    for (const card of cards) {
        // Paused cards are not active in study and must not raise a similar-card
        // alert (the parent of a child card is usually paused this way).
        if (!card?.id || card.id === target.id || card.suspended) continue;
        const score = cardSimilarity(target, card, options);
        if (score >= thresholdPercent) hits.push({ card, score });
    }
    hits.sort((a, b) => b.score - a.score || a.card.id.localeCompare(b.card.id));
    return hits.slice(0, limit);
}
