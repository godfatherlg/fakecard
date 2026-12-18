import { Rating, State } from 'ts-fsrs';

import type { AnswerTimeBreakdown } from './answerTime';
import type { CardRecord } from './card';
import { tt, ttf } from './i18n';
import { formatClock } from './reviewClock';
import type { FakeCardSettings } from './settings';

export interface NudgeOptions {
    settings: FakeCardSettings;
    /** False on the question side: nothing has been measured yet. */
    revealed: boolean;
    /** Seconds the answer took, frozen when the card was revealed. */
    answeredSeconds: number;
    /** The clock was switched off, so the seconds mean nothing. */
    clockHidden: boolean;
    /** Budget the answer side of this card ran against. */
    breakdown: AnswerTimeBreakdown;
    /** Answer-side recall time was long enough to score overtime. */
    answerSlow: boolean;
    /** Actual answer-side seconds, for the suggestion label. */
    answerSeconds: number;
    /** Answer-side budget in seconds, after playback assistance. */
    answerBudget: number;
    /** Whether the next rating should carry the mixed-up mark. */
    mixedMarked: boolean;
    /** Mixed count from recent logs; null while it is being read. */
    mixedCount: number | null;
    /** Toggle that mark without changing the rating. Returns the new state. */
    toggleMixed: () => boolean;
    /** Rate from a nudge button. */
    rate: (rating: Rating) => void;
}

/**
 * The fixed row between the card and the rating buttons. It normally carries
 * the timing suggestion, and can also carry the answer-side record button on
 * its right; with no suggestion due it becomes a record-only row.
 *
 * It never blocks anything: ignoring it leaves the four buttons and their
 * shortcuts exactly as they were, and only a click on the line changes the
 * rating. The row is dismissed per card.
 */
export function renderRatingNudge(
    container: HTMLElement,
    card: CardRecord,
    opts: NudgeOptions,
    trailing?: HTMLElement,
): void {
    const { settings } = opts;
    let fast = false;
    let slow = false;
    let showNudge = false;
    const answerSlow = opts.revealed && opts.answerSlow;

    if (settings.antiMiddleNudges && opts.revealed) {
        const fsrsCard = card.fsrs;
        if (fsrsCard && fsrsCard.state === State.Review && (fsrsCard.scheduled_days ?? 0) >= 1) {
            const breakdown = opts.breakdown;
            // A fast recall can mean "too easy" or "no idea at all", so both
            // are offered. The mixed-up mark does not depend on timing: two
            // answers can fight at any speed, and it is the only way to say so.
            const measured = settings.answerTimeHint && !opts.clockHidden
                && opts.answeredSeconds >= 1 && breakdown.onePass > 0;
            const ratio = measured ? opts.answeredSeconds / breakdown.onePass : 1;
            fast = measured && ratio <= 0.5;
            slow = measured && ratio >= 1.5;
            showNudge = fast || slow;
        }
    }

    // Answer-side overtime is a separate hint from the question-side nudge:
    // keep its button visible even when the anti-middle suggestion is off.
    if (answerSlow) showNudge = true;

    // The mark belongs to the answer side; the record button still uses this
    // row on the question side when there is no answer yet.
    if (!opts.revealed && !showNudge && !trailing) return;

    const row = container.createDiv({ cls: 'fakecard-nudge' });
    if (trailing) row.addClass('has-record');

    const content = row.createDiv({ cls: 'fakecard-nudge-content' });
    if (opts.revealed) {
        const mark = content.createEl('button', {
            cls: 'fakecard-nudge-button fakecard-nudge-mark',
        });
        mark.createSpan({
            cls: 'fakecard-nudge-mark-text',
            text: opts.mixedCount === null
                ? tt('Mixed-up mark')
                : ttf('Mixed-up mark ({count})', { count: opts.mixedCount }),
        });
        // The review log query returns at most 100 entries, so reserving the
        // 100-count width keeps the button from widening when the async count
        // arrives (or when it grows later).
        mark.createSpan({
            cls: 'fakecard-nudge-mark-sizer',
            text: ttf('Mixed-up mark ({count})', { count: 100 }),
            attr: { 'aria-hidden': 'true' },
        });
        mark.setAttr('aria-pressed', String(opts.mixedMarked));
        mark.toggleClass('is-active', opts.mixedMarked);
        mark.addEventListener('click', (event) => {
            event.stopPropagation();
            const next = opts.toggleMixed();
            mark.toggleClass('is-active', next);
            mark.setAttr('aria-pressed', String(next));
        });
    }

    const suggestions = content.createDiv({ cls: 'fakecard-nudge-suggestions' });
    if (showNudge) {
        if (fast || slow) {
            const elapsed = formatClock(opts.answeredSeconds);
            const budget = formatClock(Math.round(opts.breakdown.onePass));
            suggestions.createSpan({
                cls: 'fakecard-nudge-text',
                text: fast
                    ? ttf('Quick: {elapsed} / {budget}', { elapsed, budget })
                    : ttf('Slow: {elapsed} / {budget}', { elapsed, budget }),
            });
        }

        const add = (label: string, rating: Rating): void => {
            suggestions.createEl('button', { cls: 'fakecard-nudge-button', text: label })
                .addEventListener('click', (event) => {
                    event.stopPropagation();
                    opts.rate(rating);
                });
        };
        if (fast) {
            add(tt('Too easy (Easy)'), Rating.Easy);
            add(tt('No idea (Again)'), Rating.Again);
        } else if (slow) {
            add(tt('Stuck (Again)'), Rating.Again);
        }

        if (answerSlow) {
            suggestions.createSpan({ cls: 'fakecard-nudge-sep', text: '·' });
            suggestions.createSpan({
                cls: 'fakecard-nudge-text',
                text: ttf('Answer slow: {elapsed} / {budget}', {
                    elapsed: formatClock(Math.round(opts.answerSeconds)),
                    budget: formatClock(Math.round(opts.answerBudget)),
                }),
            });
            add(tt('Answer slow (Hard)'), Rating.Hard);
        }
    }

    if (trailing) row.appendChild(trailing);
}
