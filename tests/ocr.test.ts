import { describe, expect, it } from 'vitest';
import { State } from 'ts-fsrs';
import type { CardRecord } from '../src/card';
import { answerTimeBreakdown } from '../src/answerTime';
import { cardForClipboard, maskedClozeText, questionForClipboard } from '../src/gradingCopy';
import { ocrHighlightedText, ocrPlainText, ocrPrompt, ocrToCloze } from '../src/ocr';
import { cardSimilarity } from '../src/similarCards';
import { matchesQuery, type SearchContext } from '../src/search';

const OCR = '教师发展阶段：==任务关注阶段==，重点在==教学方法==。';

function imageCard(id = 'c_img'): CardRecord {
    const now = '2026-01-01T00:00:00.000Z';
    return {
        id,
        type: 'image',
        deck: 'default',
        front: '![[fig.png]]',
        back: '',
        image: { path: 'fig.png', groups: [{ id: 1, masks: [{ shape: 'rect', x: 0.1, y: 0.1, w: 0.2, h: 0.2 }] }] },
        source: { path: '' },
        tags: [],
        created: now,
        updated: now,
        fsrs: {
            reps: 5, lapses: 1, difficulty: 5, stability: 10,
            elapsed_days: 3, scheduled_days: 4, learning_steps: 0,
            state: State.Review, due: new Date(now), last_review: new Date(now),
        } as CardRecord['fsrs'],
    };
}

describe('OCR text helpers', () => {
    it('strips highlight and cloze markers while keeping words', () => {
        expect(ocrPlainText(OCR)).toBe('教师发展阶段：任务关注阶段，重点在教学方法。');
        expect(ocrPlainText('答案：{{c1::任务关注阶段::提示}}')).toBe('答案：任务关注阶段');
    });

    it('extracts highlighted answers only', () => {
        expect(ocrHighlightedText(OCR)).toBe('任务关注阶段 教学方法');
    });

    it('converts all highlights into a single cloze group', () => {
        expect(ocrToCloze(OCR)).toBe('教师发展阶段：{{c1::任务关注阶段}}，重点在{{c1::教学方法}}。');
    });

    it('builds an AI prompt with the card id and highlight instruction', () => {
        const prompt = ocrPrompt('c_abc');
        expect(prompt).toContain('卡片ID：c_abc');
        expect(prompt).toContain('==...==');
    });
});

describe('OCR linkages', () => {
    it('computes answer time from highlighted OCR words instead of mask area', () => {
        const card = imageCard();
        const longOcr = `${OCR} 重点是==教学方法与外界评价之间的区别==`;
        const withOcr = answerTimeBreakdown(card, 10, {}, longOcr);
        expect(withOcr.characters).toBe(ocrHighlightedText(longOcr).length);
        const withoutOcr = answerTimeBreakdown(card, 10, {}, '');
        expect(withOcr.characters).not.toBe(withoutOcr.characters);
    });

    it('scores image cards by OCR text in similarity matching', () => {
        const a = imageCard('c_a');
        const b = imageCard('c_b');
        const ocrTexts = new Map([['c_a', OCR], ['c_b', OCR]]);
        expect(cardSimilarity(a, b, { weightedQa: false, frontShare: 0.75, ocrTexts })).toBe(100);
        expect(cardSimilarity(a, b, { weightedQa: false, frontShare: 0.75 })).toBe(100); // same path fallback
        const unrelated = { ...imageCard('c_c'), image: { path: 'other.png', groups: [] } };
        expect(cardSimilarity(a, unrelated, { weightedQa: false, frontShare: 0.75, ocrTexts })).toBeLessThan(40);
    });

    it('matches Browse search against OCR text', () => {
        const card = imageCard();
        const ctx: SearchContext = { ratedAgo: new Map(), orphanIds: new Set(), ocrTexts: new Map([[card.id, OCR]]), now: Date.now() };
        expect(matchesQuery(card, '任务关注阶段', ctx)).toBe(true);
        expect(matchesQuery(card, '不存在的词', ctx)).toBe(false);
    });

    it('uses OCR text in the AI / grading copy instead of the image', () => {
        expect(maskedClozeText(OCR)).toBe('教师发展阶段：____，重点在____。');
        expect(questionForClipboard(imageCard(), OCR)).toBe('教师发展阶段：任务关注阶段，重点在教学方法。');
        const full = cardForClipboard(imageCard(), 'full', OCR);
        expect(full).toContain('教师发展阶段：____，重点在____。');
        expect(full).toContain('教师发展阶段：任务关注阶段，重点在教学方法。');
        expect(cardForClipboard(imageCard(), 'full', '')).toBe('');
    });
});
