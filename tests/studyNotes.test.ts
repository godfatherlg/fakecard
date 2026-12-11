import { describe, expect, it } from 'vitest';
import { formatStudyNotes, parseStudyNotes } from '../src/studyNotesDoc';

describe('study notes scratch file', () => {
    it('round-trips both sections', () => {
        const text = formatStudyNotes({
            pathPoint: '先看条件，再看结论。',
            differentiationPoint: '容易和另一张卡混淆。',
        });
        expect(text).toContain('## 路径点 / Recall path');
        expect(text).toContain('## 鉴别点 / Differentiation point');
        expect(parseStudyNotes(text)).toEqual({
            pathPoint: '先看条件，再看结论。',
            differentiationPoint: '容易和另一张卡混淆。',
        });
    });

    it('keeps a section absent when its heading was deleted', () => {
        const parsed = parseStudyNotes('## 路径点 / Recall path\n\n只有路径点\n');
        expect(parsed).toEqual({ pathPoint: '只有路径点' });
    });

    it('returns null when neither heading survives', () => {
        expect(parseStudyNotes('just text')).toBeNull();
    });
});
