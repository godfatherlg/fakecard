import { describe, expect, it } from 'vitest';

import {
    ANSWER_CLOCK_CAP_RATIO,
    assistedBudgetSeconds,
    clockStopSeconds,
    MIN_ASSISTED_BUDGET_RATIO,
    questionClockCapSeconds,
} from '../src/reviewClock';
import type { FakeCardSettings } from '../src/settings';

describe('assistedBudgetSeconds', () => {
    it('applies the one-off playback discount', () => {
        expect(assistedBudgetSeconds(100, 30, 0)).toBe(70);
    });

    it('removes each second of playback from the discounted budget', () => {
        expect(assistedBudgetSeconds(100, 30, 20)).toBe(50);
    });

    it('keeps a floor when a long clip would use the whole budget', () => {
        expect(assistedBudgetSeconds(100, 30, 500)).toBe(100 * MIN_ASSISTED_BUDGET_RATIO);
    });

    it('with a zero discount still charges the actual playback time', () => {
        expect(assistedBudgetSeconds(100, 0, 0)).toBe(100);
        expect(assistedBudgetSeconds(100, 0, 25)).toBe(75);
    });

    it('clamps out-of-range percentages instead of producing a negative budget', () => {
        expect(assistedBudgetSeconds(100, 200, 0)).toBe(20);
        expect(assistedBudgetSeconds(100, -20, 0)).toBe(100);
    });

    it('handles invalid values safely', () => {
        expect(assistedBudgetSeconds(0, 30, 10)).toBe(0);
        expect(assistedBudgetSeconds(Number.NaN, 30, 10)).toBe(0);
        expect(assistedBudgetSeconds(100, Number.NaN, 10)).toBe(60);
        expect(assistedBudgetSeconds(100, 30, Number.NaN)).toBe(70);
    });
});

describe('clock caps', () => {
    const settings = {
        answerTimeSlowStep: 0.5,
        answerTimeSlowPoints: 0.5,
    } as FakeCardSettings;

    it('stops the answering clock at twice its one-pass budget', () => {
        expect(ANSWER_CLOCK_CAP_RATIO).toBe(2);
        expect(questionClockCapSeconds(50)).toBe(100);
        expect(questionClockCapSeconds(200)).toBe(400);
        expect(questionClockCapSeconds(0)).toBe(2);
        expect(questionClockCapSeconds(Number.NaN)).toBe(2);
    });

    it('keeps the memory clock stop tied to the slow-recall steps', () => {
        expect(clockStopSeconds(50, settings)).toBe(100);
        expect(clockStopSeconds(0, settings)).toBe(2);
        expect(clockStopSeconds(50, { ...settings, answerTimeSlowStep: 1 } as FakeCardSettings)).toBe(150);
    });
});
