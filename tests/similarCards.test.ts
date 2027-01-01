import { describe, expect, it } from 'vitest';
import type { CardRecord } from '../src/card';
import { cardSimilarity, findSimilarCards, SIMILAR_CARD_RED_DEFAULT } from '../src/similarCards';

function card(partial: Partial<CardRecord> & { type: CardRecord['type'] }): CardRecord {
    const now = '2026-01-01T00:00:00.000Z';
    return {
        id: `c_${Math.random().toString(36).slice(2, 8)}`,
        deck: 'default',
        front: '',
        back: '',
        source: { path: '' },
        tags: [],
        created: now,
        updated: now,
        ...partial,
    };
}

describe('cardSimilarity', () => {
    it('scores identical Q&A cards 100%', () => {
        const a = card({ type: 'qa', front: '教师发展的阶段是什么', back: '任务关注阶段' });
        const b = card({ type: 'qa', front: '教师发展的阶段是什么', back: '任务关注阶段' });
        expect(cardSimilarity(a, b)).toBe(100);
    });

    it('compares Q&A whole text equally by default', () => {
        const a = card({ type: 'qa', front: '同一个问题', back: '标准答案文本' });
        const b = card({ type: 'qa', front: '同一个问题', back: '甲氧基丙烷异构体光谱特征' });
        // Whole-text Dice is lower than the weighted 75% because the longer
        // answer dilutes the shared question.
        expect(cardSimilarity(a, b)).toBeLessThan(75);
        expect(cardSimilarity(a, b)).toBeGreaterThan(10);
    });

    it('combines Q&A question and answer+notes as A * share + B * (1 - share) when weighted', () => {
        const a = card({ type: 'qa', front: '杨老师经常担心教学内容是否合适，属于哪个阶段', back: '任务关注阶段，解析见教材第三十四页' });
        const b = card({ type: 'qa', front: '杨老师经常担心教学内容是否合适，属于哪个阶段', back: '完全不同的另一个答案与另一段讲解内容' });
        const weighted = { weightedQa: true, frontShare: 0.75 };
        expect(cardSimilarity(a, b, weighted)).toBe(75);
        expect(cardSimilarity(a, b, weighted)).toBeGreaterThanOrEqual(70);
        expect(cardSimilarity(a, b, weighted)).toBeLessThan(SIMILAR_CARD_RED_DEFAULT);
        expect(cardSimilarity(a, b, { weightedQa: true, frontShare: 0.6 })).toBe(60);

        const c = card({ type: 'qa', front: '另一个毫不相干的问题描述', back: '任务关注阶段，解析见教材第三十四页' });
        expect(cardSimilarity(a, c, weighted)).toBe(25);
    });

    it('treats cloze and mind-map cards as the same equal-weight outline text', () => {
        const text = '课程资源开发者与教学研究者关注重点不同';
        const cloze = card({ type: 'cloze', clozeText: `{{c1::${text}}}` });
        const map = card({ type: 'map', mapText: `- ${text}` });
        expect(cardSimilarity(cloze, map)).toBe(100);
        const other = card({ type: 'map', mapText: '完全无关的另一个大纲节点内容' });
        expect(cardSimilarity(cloze, other)).toBeLessThan(40);
    });

    it('ignores markup and punctuation differences', () => {
        const a = card({ type: 'cloze', clozeText: '==重要结论==：**任务关注阶段**，见【教材】' });
        const b = card({ type: 'map', mapText: '重要结论: 任务关注阶段, 见教材' });
        expect(cardSimilarity(a, b)).toBe(100);
    });

    it('skips siblings from the same cloze or map group and the card itself', () => {
        const a = card({ type: 'cloze', clozeText: '同一段文字', clozeGroupId: 'g1' });
        const b = card({ type: 'cloze', clozeText: '同一段文字', clozeGroupId: 'g1' });
        const c = card({ type: 'cloze', clozeText: '同一段文字', clozeGroupId: 'g2' });
        expect(cardSimilarity(a, a)).toBe(0);
        expect(cardSimilarity(a, b)).toBe(0);
        expect(cardSimilarity(a, c)).toBe(100);
    });

    it('includes recall paths and differentiation notes in the comparison', () => {
        const a = card({
            type: 'qa',
            front: '不同的题目甲',
            back: '不同的答案甲',
            differentiationPoint: '共同的关键鉴别点：任务关注阶段与自我更新关注阶段的区别',
        });
        const b = card({
            type: 'qa',
            front: '不同的题目乙',
            back: '不同的答案乙',
            differentiationPoint: '共同的关键鉴别点：任务关注阶段与自我更新关注阶段的区别',
        });
        expect(cardSimilarity(a, b)).toBeGreaterThan(0);

        const cloze = card({ type: 'cloze', clozeText: '不同的挖空文本', pathPoint: '共同的路径要点内容说明' });
        const map = card({ type: 'map', mapText: '另一个导图大纲', pathPoint: '共同的路径要点内容说明' });
        expect(cardSimilarity(cloze, map)).toBeGreaterThan(0);
    });

    it('matches image-occlusion cards only by identical image path', () => {
        const a = card({ type: 'image', image: { path: 'dir/fig.png', groups: [] } });
        const b = card({ type: 'image', image: { path: 'dir/fig.png', groups: [] } });
        const c = card({ type: 'image', image: { path: 'dir/other.png', groups: [] } });
        expect(cardSimilarity(a, b)).toBe(100);
        expect(cardSimilarity(a, c)).toBe(0);
    });
});

describe('findSimilarCards', () => {
    it('excludes paused cards', () => {
        const target = card({ type: 'qa', front: '同一个问题', back: '标准答案文本' });
        const exact = card({ type: 'qa', front: '同一个问题', back: '标准答案文本', suspended: true });
        const active = card({ type: 'qa', front: '同一个问题', back: '甲氧基丙烷异构体光谱特征' });
        expect(findSimilarCards(target, [exact, active], 70, 20, { weightedQa: true, frontShare: 0.75 })
            .map((h) => h.card.id)).toEqual([active.id]);
    });

    it('filters by threshold and sorts descending', () => {
        const target = card({ type: 'qa', front: '同一个问题', back: '标准答案文本' });
        const exact = card({ type: 'qa', front: '同一个问题', back: '标准答案文本' });
        const sameQuestion = card({ type: 'qa', front: '同一个问题', back: '甲氧基丙烷异构体光谱特征' });
        const unrelated = card({ type: 'qa', front: '毫不相干的内容', back: '毫不相干的解答' });
        expect(findSimilarCards(target, [unrelated, sameQuestion, exact, target], 70, 20, { weightedQa: true, frontShare: 0.75 })
            .map((h) => [h.card.id, h.score]))
            .toEqual([[exact.id, 100], [sameQuestion.id, 75]]);
        expect(findSimilarCards(target, [exact, sameQuestion], 90, 20, { weightedQa: true, frontShare: 0.75 })
            .map((h) => h.card.id)).toEqual([exact.id]);
    });
});
