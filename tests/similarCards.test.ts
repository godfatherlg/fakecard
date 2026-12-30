import { describe, expect, it } from 'vitest';
import type { CardRecord } from '../src/card';
import { cardSimilarity, findSimilarCards, SIMILAR_CARD_RED_THRESHOLD } from '../src/similarCards';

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

    it('combines Q&A front and back as A * 0.75 + B * 0.25', () => {
        const a = card({ type: 'qa', front: '杨老师经常担心教学内容是否合适，属于哪个阶段', back: '任务关注阶段，解析见教材第三十四页' });
        const b = card({ type: 'qa', front: '杨老师经常担心教学内容是否合适，属于哪个阶段', back: '完全不同的另一个答案与另一段讲解内容' });
        expect(cardSimilarity(a, b)).toBe(75);
        expect(cardSimilarity(a, b)).toBeGreaterThanOrEqual(70);
        expect(cardSimilarity(a, b)).toBeLessThan(SIMILAR_CARD_RED_THRESHOLD);

        const c = card({ type: 'qa', front: '另一个毫不相干的问题描述', back: '任务关注阶段，解析见教材第三十四页' });
        expect(cardSimilarity(a, c)).toBe(25);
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

    it('matches image-occlusion cards only by identical image path', () => {
        const a = card({ type: 'image', image: { path: 'dir/fig.png', groups: [] } });
        const b = card({ type: 'image', image: { path: 'dir/fig.png', groups: [] } });
        const c = card({ type: 'image', image: { path: 'dir/other.png', groups: [] } });
        expect(cardSimilarity(a, b)).toBe(100);
        expect(cardSimilarity(a, c)).toBe(0);
    });
});

describe('findSimilarCards', () => {
    it('filters by threshold and sorts descending', () => {
        const target = card({ type: 'qa', front: '同一个问题', back: '标准答案文本' });
        const exact = card({ type: 'qa', front: '同一个问题', back: '标准答案文本' });
        const sameQuestion = card({ type: 'qa', front: '同一个问题', back: '甲氧基丙烷异构体光谱特征' });
        const unrelated = card({ type: 'qa', front: '毫不相干的内容', back: '毫不相干的解答' });
        expect(findSimilarCards(target, [unrelated, sameQuestion, exact, target], 70).map((h) => [h.card.id, h.score]))
            .toEqual([[exact.id, 100], [sameQuestion.id, 75]]);
        expect(findSimilarCards(target, [exact, sameQuestion], 90).map((h) => h.card.id)).toEqual([exact.id]);
    });
});
