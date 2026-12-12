import { describe, expect, it } from 'vitest';

import type { CardRecord } from '../src/card';
import {
    cardForClipboard,
    maskedClozeText,
    plainClozeText,
    questionForClipboard,
} from '../src/gradingCopy';

function card(partial: Partial<CardRecord>): CardRecord {
    return {
        id: 'c_test',
        type: 'qa',
        deck: 'default',
        front: '',
        back: '',
        source: { path: '' },
        tags: [],
        created: '',
        updated: '',
        ...partial,
    } as CardRecord;
}

describe('questionForClipboard', () => {
    it('copies the Q&A front without the answer', () => {
        const text = questionForClipboard(card({ front: '问题', back: '答案' }));
        expect(text).toBe('问题');
        expect(text).not.toContain('答案');
    });

    it('turns cloze markup into the plain question text', () => {
        const text = questionForClipboard(card({
            type: 'cloze',
            clozeText: '光合作用把{{c1::光能}}转成{{c2::化学能::能量形式}}。',
            front: '[___]',
        }));
        expect(text).toBe('光合作用把光能转成化学能。');
    });

    it('uses the map text when a map card has one', () => {
        expect(questionForClipboard(card({
            type: 'map',
            mapText: '根{{c1::据}}节点',
            front: 'map',
        }))).toBe('根据节点');
    });

    it('falls back to the front for an image card without text', () => {
        expect(questionForClipboard(card({ type: 'image', front: '看图回答' }))).toBe('看图回答');
    });
});

describe('copy modes', () => {
    const qa = card({ front: '问题', back: '答案', deck: '中医' });

    it('copies the unique card id in simple mode for every card type', () => {
        const cards = [
            qa,
            card({ id: 'c_cloze', type: 'cloze', clozeText: 'A{{c1::B}}' }),
            card({ id: 'c_image', type: 'image', front: '看图' }),
            card({ id: 'c_map', type: 'map', mapText: '根节点' }),
        ];
        for (const entry of cards) {
            expect(cardForClipboard(entry, 'id')).toBe(entry.id);
        }
    });

    it('full mode adds the id, reference answer and a slot for the answer', () => {
        const text = cardForClipboard(qa, 'full');
        expect(text).toContain(qa.id);
        expect(text).toContain('问题');
        expect(text).toContain('答案');
        expect(text).toContain('中医');
        expect(text.length).toBeGreaterThan('问题'.length);
    });

    it('full mode leaves image text to the bitmap copier', () => {
        expect(cardForClipboard(card({ type: 'image', front: '看图' }), 'full')).toBe('');
    });

    it('copies a mind-map id and outline in full mode', () => {
        const map = card({
            id: 'c_map',
            type: 'map',
            deck: '生理',
            mapText: '根节点\n  分支{{c1::答案}}',
        });
        expect(cardForClipboard(map, 'id')).toBe('c_map');
        const full = cardForClipboard(map, 'full');
        expect(full).toContain('c_map');
        expect(full).toContain('根节点');
        expect(full).toContain('分支答案');
        expect(full).toContain('生理');
    });
});

describe('plainClozeText', () => {
    it('drops both answer and hint markers', () => {
        expect(plainClozeText('A{{c1::B::提示}}C')).toBe('ABC');
    });
});

describe('maskedClozeText', () => {
    it('keeps the question side by replacing every hole', () => {
        expect(maskedClozeText('A{{c1::B::提示}}C{{c2::D}}')).toBe('A____C____');
    });
});
