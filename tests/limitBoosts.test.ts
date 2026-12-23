import { describe, expect, it } from 'vitest';
import { restoreLimitBoosts, sanitizeLimitBoosts } from '../src/limitBoosts';

describe('daily limit boosts', () => {
    it('restores both boost maps for the same study day', () => {
        expect(restoreLimitBoosts(
            '2026-12-23',
            '2026-12-23',
            { all: 5, default: 2 },
            { default: 10 },
        )).toEqual({
            review: { all: 5, default: 2 },
            fresh: { default: 10 },
        });
    });

    it('drops every boost once the study day has changed', () => {
        expect(restoreLimitBoosts(
            '2026-12-24',
            '2026-12-23',
            { all: 5 },
            { default: 10 },
        )).toEqual({ review: {}, fresh: {} });
        expect(restoreLimitBoosts(
            '2026-12-23',
            '',
            { all: 5 },
            { default: 10 },
        )).toEqual({ review: {}, fresh: {} });
    });

    it('sanitizes hand-edited maps to positive whole allowances', () => {
        expect(sanitizeLimitBoosts({
            all: '3',
            deck: 2.9,
            zero: 0,
            negative: -4,
            broken: 'many',
            infinite: Infinity,
            nan: NaN,
            nullish: null,
        })).toEqual({ all: 3, deck: 2 });
        expect(sanitizeLimitBoosts(null)).toEqual({});
        expect(sanitizeLimitBoosts(['5'])).toEqual({});
        expect(sanitizeLimitBoosts('5')).toEqual({});
    });

    it('returns fresh maps that do not share the settings object', () => {
        const raw = { default: 4 };
        const restored = restoreLimitBoosts('day', 'day', raw, {});
        restored.review.default = 9;
        expect(raw.default).toBe(4);
    });
});
