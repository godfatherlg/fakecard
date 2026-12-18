import { describe, expect, it } from 'vitest';
import { imageMaskClass } from '../src/imageFigure';

describe('image mask reveal classes', () => {
    it('keeps the asked group marked current before reveal', () => {
        expect(imageMaskClass(true, undefined, false)).toBe('fakecard-image-mask is-current');
        expect(imageMaskClass(false, 'ellipse', false)).toBe('fakecard-image-mask is-ellipse');
    });

    it('marks the asked group as the current revealed answer', () => {
        expect(imageMaskClass(true, 'rect', true))
            .toBe('fakecard-image-mask is-revealed is-current');
    });

    it('marks other groups as revealed shadows without the current class', () => {
        const cls = imageMaskClass(false, 'ellipse', true);
        expect(cls).toBe('fakecard-image-mask is-revealed is-ellipse');
        expect(cls).not.toContain('is-current');
    });
});
