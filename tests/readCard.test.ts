import { describe, expect, it } from 'vitest';
import {
    clozeToHighlights,
    highlightTexts,
    highlightsToCloze,
    qaToReadingText,
    readingBudget,
    readingScore,
} from '../src/readCard';
import type { FakeCardSettings } from '../src/settings';
import type { CardRecord } from '../src/card';

const testSettings = {
    answerTimeBase: 10,
    answerTimeSecondsPerChunk: 10,
    answerTimePasses: 3,
    answerTimeMemoryWeight: 20,
} as FakeCardSettings;

describe('reading card conversion', () => {
    it('turns cloze holes into highlights, dropping hints', () => {
        expect(clozeToHighlights('A {{c1::one::hint}} B {{c2::two}} C'))
            .toBe('A ==one== B ==two== C');
        expect(highlightTexts('A ==one== B ==two== C')).toEqual(['one', 'two']);
    });

    it('restores the original cloze verbatim when highlights were not edited', () => {
        const original = 'A {{c1::one::hint}} B {{c2::two}} C';
        const reading = clozeToHighlights(original);
        expect(highlightsToCloze(reading, { previous: original })).toBe(original);
    });

    it('wraps edited highlights and keeps matching old group numbers', () => {
        const original = 'A {{c2::one}} B {{c2::two}} C';
        const reading = 'A ==one== B ==two== C ==new==';
        expect(highlightsToCloze(reading, { previous: original }))
            .toBe('A {{c2::one}} B {{c2::two}} C {{c1::new}}');
    });

    it('puts every highlight in c1 when there is no saved cloze text', () => {
        expect(highlightsToCloze('A ==one== B ==two=='))
            .toBe('A {{c1::one}} B {{c1::two}}');
    });

    it('combines a Q&A pair into prose with the answer highlighted', () => {
        expect(qaToReadingText('What?', 'Because **reasons**.'))
            .toBe('What?\n\n==Because **reasons**.==');
        expect(qaToReadingText('What?', '==Already marked=='))
            .toBe('What?\n\n==Already marked==');
    });
});

describe('reading score and budget', () => {
    it('counts Good as 1, Easy as 1.5, and Hard clears the accumulated score', () => {
        expect(readingScore([{ rating: 3 }, { rating: 4 }, { rating: 3 }])).toBe(3.5);
        expect(readingScore([{ rating: 4 }, { rating: 4 }])).toBe(3);
        expect(readingScore([{ rating: 3 }, { rating: 3 }, { rating: 2 }, { rating: 3 }])).toBe(2);
        expect(readingScore([{ rating: 2 }, { rating: 3 }])).toBe(0);
    });

    it('estimates reading time by length times configured passes, without organising extra', () => {
        const now = new Date().toISOString();
        const card = {
            id: 'c1', type: 'read', deck: 'default',
            front: 'x'.repeat(80), back: '', source: { path: '' }, tags: [],
            created: now, updated: now,
        } satisfies CardRecord;
        const budget = readingBudget(card, testSettings);
        expect(budget.characters).toBe(80);
        expect(budget.lengthSeconds).toBe(20);
        expect(budget.passes).toBe(testSettings.answerTimePasses);
        expect(budget.seconds).toBe(Math.round((testSettings.answerTimeBase + 20) * budget.passes));
    });
});
