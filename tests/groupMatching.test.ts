import { describe, expect, it } from 'vitest';

import {
    groupAnswerSignature,
    groupAnswerSignatures,
    historyScore,
    matchGroups,
    normalizeClozeAnswer,
    type OldGroupCard,
} from '../src/groupMatching';

function oldCard(id: string, group: number, answers: string[] | null, history = 0): OldGroupCard {
    return { id, group, answers, history };
}

describe('group answer signatures', () => {
    it('keeps hidden answers only, ignoring hints, context, ordering and whitespace', () => {
        const text = '前文 {{c1:: 商鞅变法 ::提示}} 中间 {{c2::西周}} {{c1::夏商\t 西周}}';
        const signatures = groupAnswerSignatures(text, [1, 2, 3]);
        expect(signatures.get(1)).toEqual(['商鞅变法', '夏商 西周']);
        expect(signatures.get(2)).toEqual(['西周']);
        expect(signatures.get(3)).toEqual([]);
    });

    it('normalizes line endings and repeated whitespace', () => {
        expect(normalizeClozeAnswer('  a\r\n  b\t c  ')).toBe('a b c');
        expect(groupAnswerSignature('{{c2::B}} {{c2::a}}', 2)).toEqual(['B', 'a']);
    });

    it('scores cards with FSRS above unseen ones, then by review count', () => {
        expect(historyScore({ fsrs: { reps: 2 } as never })).toBe(1_000_002);
        expect(historyScore({ fsrs: { reps: 0 } as never, reviews: 0 })).toBe(1_000_000);
        expect(historyScore({ reviews: 5 })).toBe(5);
    });
});

describe('matchGroups', () => {
    it('moves FSRS identity with the content when group numbers swap', () => {
        const plan = matchGroups(
            [oldCard('one', 1, ['甲'], 100), oldCard('two', 2, ['乙'], 50)],
            [{ group: 1, answers: ['乙'] }, { group: 2, answers: ['甲'] }],
        );
        expect(plan.matched.get(1)).toBe('two');
        expect(plan.matched.get(2)).toBe('one');
        expect(plan.removedIds).toEqual([]);
        expect(plan.unmatchedNewGroups).toEqual([]);
    });

    it('keeps FSRS after context or hint edits when wrapped answers stay the same', () => {
        const plan = matchGroups(
            [oldCard('one', 1, ['甲'])],
            [{ group: 3, answers: ['甲'] }],
        );
        expect(plan.matched.get(3)).toBe('one');
        expect(plan.removedIds).toEqual([]);
    });

    it('keeps the old card in place when an answer is completely rewritten in the same group', () => {
        const plan = matchGroups(
            [oldCard('one', 1, ['旧答案'], 10)],
            [{ group: 1, answers: ['新答案'] }],
        );
        expect(plan.matched.get(1)).toBe('one');
        expect(plan.removedIds).toEqual([]);
        expect(plan.unmatchedNewGroups).toEqual([]);
    });

    it('keeps the old card in place when matching by the same group number but answers are empty', () => {
        const plan = matchGroups(
            [oldCard('one', 1, [])],
            [{ group: 1, answers: [] }],
        );
        expect(plan.matched.get(1)).toBe('one');
    });

    it('keeps a legacy old card with no stored text on the same group number', () => {
        const plan = matchGroups(
            [oldCard('legacy', 2, null, 3)],
            [{ group: 1, answers: ['甲'] }, { group: 2, answers: ['乙'] }],
        );
        expect(plan.matched.get(2)).toBe('legacy');
        expect(plan.matched.has(1)).toBe(false);
        expect(plan.unmatchedNewGroups).toEqual([1]);
    });

    it('merges two old groups into one new group and keeps the card with more history', () => {
        const plan = matchGroups(
            [oldCard('less', 1, ['甲'], 2), oldCard('more', 2, ['乙'], 50)],
            [{ group: 1, answers: ['甲', '乙'] }],
        );
        expect(plan.matched.get(1)).toBe('more');
        expect(plan.removedIds).toEqual(['less']);
        expect(plan.unmatchedNewGroups).toEqual([]);
    });

    it('splits one old group into two and keeps its card on the larger overlap', () => {
        const plan = matchGroups(
            [oldCard('one', 1, ['甲', '乙', '丙'], 20)],
            [{ group: 1, answers: ['甲', '乙'] }, { group: 2, answers: ['丙'] }],
        );
        expect(plan.matched.get(1)).toBe('one');
        expect(plan.matched.has(2)).toBe(false);
        expect(plan.removedIds).toEqual([]);
        expect(plan.unmatchedNewGroups).toEqual([2]);
    });

    it('breaks split ties towards the same group number', () => {
        const plan = matchGroups(
            [oldCard('one', 2, ['甲', '乙'])],
            [{ group: 1, answers: ['甲'] }, { group: 2, answers: ['乙'] }],
        );
        expect(plan.matched.get(2)).toBe('one');
        expect(plan.unmatchedNewGroups).toEqual([1]);
    });

    it('matches partial rewrites with overlapping answers', () => {
        const plan = matchGroups(
            [oldCard('one', 1, ['甲', '乙'], 10)],
            [{ group: 1, answers: ['甲', '丙'] }],
        );
        expect(plan.matched.get(1)).toBe('one');
        expect(plan.removedIds).toEqual([]);
    });

    it('never assigns one old card to two new groups and removes unclaimed old cards', () => {
        const plan = matchGroups(
            [oldCard('one', 1, ['甲'], 10), oldCard('two', 2, ['乙'], 5)],
            [{ group: 1, answers: ['甲'] }, { group: 3, answers: ['甲'] }, { group: 4, answers: ['丙'] }],
        );
        expect(plan.matched.get(1)).toBe('one');
        expect(plan.matched.has(3)).toBe(false);
        expect(plan.matched.has(4)).toBe(false);
        expect(plan.removedIds).toEqual(['two']);
        expect(plan.unmatchedNewGroups).toEqual([3, 4]);
    });

    it('prefers the same group number when identical answer groups are duplicated', () => {
        const plan = matchGroups(
            [oldCard('first', 1, ['甲']), oldCard('second', 2, ['甲'])],
            [{ group: 1, answers: ['甲'] }, { group: 2, answers: ['甲'] }],
        );
        expect(plan.matched.get(1)).toBe('first');
        expect(plan.matched.get(2)).toBe('second');
    });
});
