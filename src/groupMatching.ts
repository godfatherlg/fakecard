import type { CardRecord } from './card';
import { parseCloze } from './cloze';

/**
 * Matching the old cards of a cloze/map group to the groups of its edited text.
 *
 * A card's FSRS state belongs to the answers it asks, not to the group number
 * in `{{cN::...}}`. Group numbers are just labels users renumber freely, so
 * matching first by normalized hidden answers keeps the schedule with the same
 * card when:
 *   - only the surrounding text, hints or line order changed;
 *   - a group was renumbered;
 *   - groups were merged or split (the card with the best overlap survives).
 * Cards whose answers were completely rewritten in the same group number are
 * still reused by the same-number fallback, matching the old behaviour.
 */

export interface OldGroupCard {
    id: string;
    group: number;
    /** Sorted normalized hidden answers; null when the old card has no stored text. */
    answers: string[] | null;
    /** Higher is kept when several old cards compete for one new group. */
    history: number;
}

export interface NewGroup {
    group: number;
    answers: string[];
}

export interface GroupMatchPlan {
    /** New group number -> old card id. */
    matched: Map<number, string>;
    /** Old card ids no new group wants. */
    removedIds: string[];
    /** New groups that have no old card to inherit. */
    unmatchedNewGroups: number[];
}

/** Normalize a hidden answer for comparison only; the stored text is untouched. */
export function normalizeClozeAnswer(text: string): string {
    return text.replace(/\r\n?/g, '\n').replace(/\s+/g, ' ').trim();
}

/** Sorted normalized hidden answers for every requested group in `text`. */
export function groupAnswerSignatures(text: string, groups: readonly number[]): Map<number, string[]> {
    const answers = new Map<number, string[]>();
    for (const group of groups) answers.set(group, []);
    for (const hole of parseCloze(text)) {
        const list = answers.get(hole.group);
        if (!list) continue;
        const value = normalizeClozeAnswer(hole.text);
        if (value.length > 0) list.push(value);
    }
    for (const list of answers.values()) list.sort();
    return answers;
}

/** Sorted normalized hidden answers of one group in `text`. */
export function groupAnswerSignature(text: string, group: number): string[] {
    const answers: string[] = [];
    for (const hole of parseCloze(text)) {
        if (hole.group !== group) continue;
        const value = normalizeClozeAnswer(hole.text);
        if (value.length > 0) answers.push(value);
    }
    return answers.sort();
}

/** Prefer cards that already have a schedule and more reviews when merging/splitting. */
export function historyScore(card: Pick<CardRecord, 'fsrs' | 'reviews'>): number {
    const count = Math.max(card.fsrs?.reps ?? 0, card.reviews ?? 0);
    return card.fsrs ? 1_000_000 + count : count;
}

function sameAnswers(a: readonly string[], b: readonly string[]): boolean {
    return a.length === b.length && a.every((value, index) => value === b[index]);
}

function overlapCount(a: readonly string[], b: readonly string[]): number {
    const left = [...a];
    let overlap = 0;
    for (const value of b) {
        const at = left.indexOf(value);
        if (at < 0) continue;
        overlap++;
        left.splice(at, 1);
    }
    return overlap;
}

export function matchGroups(
    oldCards: readonly OldGroupCard[],
    newGroups: readonly NewGroup[],
): GroupMatchPlan {
    const matched = new Map<number, string>();
    const usedOld = new Set<string>();
    const sortedNew = [...newGroups].sort((a, b) => a.group - b.group);

    // 1. Exact answer set: handles pure renumbering, hint/context edits and
    //    reordering without caring about the group number.
    for (const next of sortedNew) {
        const candidates = oldCards.filter((old) =>
            !usedOld.has(old.id) && old.answers !== null && sameAnswers(old.answers, next.answers));
        if (candidates.length === 0) continue;
        candidates.sort((a, b) =>
            Number(b.group === next.group) - Number(a.group === next.group)
            || b.history - a.history
            || a.group - b.group
            || a.id.localeCompare(b.id));
        const chosen = candidates[0];
        usedOld.add(chosen.id);
        matched.set(next.group, chosen.id);
    }

    // 2. Overlapping answer set: merge/split and partial rewrites.
    interface Pair {
        old: OldGroupCard;
        next: NewGroup;
        overlap: number;
        ratio: number;
        jaccard: number;
        sameGroup: number;
    }
    const pairs: Pair[] = [];
    for (const old of oldCards) {
        if (usedOld.has(old.id) || !old.answers || old.answers.length === 0) continue;
        for (const next of sortedNew) {
            if (matched.has(next.group) || next.answers.length === 0) continue;
            const overlap = overlapCount(old.answers, next.answers);
            if (overlap === 0) continue;
            const min = Math.min(old.answers.length, next.answers.length);
            const max = Math.max(old.answers.length, next.answers.length);
            const ratio = overlap / max;
            const union = old.answers.length + next.answers.length - overlap;
            const jaccard = union > 0 ? overlap / union : 0;
            // Prefer clean subset/superset matches, or a majority overlap.
            if (overlap < min && ratio < 0.5 && jaccard < 0.5) continue;
            pairs.push({
                old,
                next,
                overlap,
                ratio,
                jaccard,
                sameGroup: old.group === next.group ? 1 : 0,
            });
        }
    }
    pairs.sort((a, b) =>
        b.overlap - a.overlap
        || b.ratio - a.ratio
        || b.jaccard - a.jaccard
        || b.old.history - a.old.history
        || b.sameGroup - a.sameGroup
        || a.next.group - b.next.group
        || a.old.group - b.old.group
        || a.old.id.localeCompare(b.old.id));
    for (const pair of pairs) {
        if (usedOld.has(pair.old.id) || matched.has(pair.next.group)) continue;
        usedOld.add(pair.old.id);
        matched.set(pair.next.group, pair.old.id);
    }

    // 3. Same group number: old cards with no reusable signature (legacy
    //    records) and answers rewritten in place still keep their FSRS state.
    for (const next of sortedNew) {
        if (matched.has(next.group)) continue;
        const candidates = oldCards.filter((old) =>
            !usedOld.has(old.id) && old.group === next.group);
        if (candidates.length === 0) continue;
        candidates.sort((a, b) =>
            b.history - a.history
            || a.id.localeCompare(b.id));
        const chosen = candidates[0];
        usedOld.add(chosen.id);
        matched.set(next.group, chosen.id);
    }

    return {
        matched,
        removedIds: oldCards.filter((old) => !usedOld.has(old.id)).map((old) => old.id),
        unmatchedNewGroups: sortedNew
            .filter((next) => !matched.has(next.group))
            .map((next) => next.group),
    };
}
