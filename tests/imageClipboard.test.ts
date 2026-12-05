import { describe, expect, it } from 'vitest';

import type { CardImage } from '../src/card';
import { masksForClipboard } from '../src/imageClipboard';

const image: CardImage = {
    path: 'images/test.png',
    groups: [
        {
            id: 1,
            masks: [{ x: 0.1, y: 0.2, w: 0.3, h: 0.4 }],
        },
        {
            id: 2,
            masks: [{ x: 0.5, y: 0.6, w: 0.1, h: 0.1, shape: 'ellipse' }],
        },
    ],
};

describe('masksForClipboard', () => {
    it('hides only the asked group on the question side', () => {
        expect(masksForClipboard(image, false, false)).toEqual([
            { x: 0.1, y: 0.2, w: 0.3, h: 0.4 },
        ]);
    });

    it('hides every group when mask-all is on', () => {
        expect(masksForClipboard(image, false, true)).toHaveLength(2);
    });

    it('copies the revealed picture without masks on the answer side', () => {
        expect(masksForClipboard(image, true, true)).toEqual([]);
    });
});
