import { describe, expect, it } from 'vitest';
import { nearestRevealIndex, nearestRevealPoint, revealScrollOffset } from '../src/revealFocus';

describe('reveal focus', () => {
    it('picks the cloze hole closest to the middle of the front view', () => {
        expect(nearestRevealIndex([100, 420, 900], 430)).toBe(1);
        expect(nearestRevealIndex([100, 800], 100)).toBe(0);
        expect(nearestRevealIndex([], 300)).toBe(0);
    });

    it('picks the image mask closest to the middle of the front view', () => {
        expect(nearestRevealPoint([
            { x: 0, y: 0 },
            { x: 400, y: 300 },
            { x: 10, y: 20 },
        ], 390, 290)).toBe(1);
        expect(nearestRevealPoint([], 10, 10)).toBe(0);
    });

    it('leaves the scroll position alone when the target is already visible', () => {
        expect(revealScrollOffset({
            targetStart: 220,
            targetEnd: 250,
            viewStart: 100,
            viewEnd: 800,
            scroll: 0,
            maxScroll: 600,
        })).toBe(0);
    });

    it('centres a target that is outside the visible area instead of staying at the top', () => {
        // The target centre is 1055px below the viewport centre.
        expect(revealScrollOffset({
            targetStart: 1490,
            targetEnd: 1520,
            viewStart: 100,
            viewEnd: 800,
            scroll: 0,
            maxScroll: 4000,
        })).toBe(1055);
    });

    it('clamps to the scrollable range near either end', () => {
        expect(revealScrollOffset({
            targetStart: 60,
            targetEnd: 80,
            viewStart: 100,
            viewEnd: 800,
            scroll: 30,
            maxScroll: 600,
        })).toBe(0);
        expect(revealScrollOffset({
            targetStart: 1490,
            targetEnd: 1520,
            viewStart: 100,
            viewEnd: 800,
            scroll: 0,
            maxScroll: 500,
        })).toBe(500);
    });

    it('handles horizontal masks in a zoomed image the same way', () => {
        // Mask at x=900..960, viewport 0..500 wide: centre by scrolling 680px.
        expect(revealScrollOffset({
            targetStart: 900,
            targetEnd: 960,
            viewStart: 0,
            viewEnd: 500,
            scroll: 0,
            maxScroll: 2000,
        })).toBe(680);
    });
});
