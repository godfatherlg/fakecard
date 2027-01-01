import { setIcon } from 'obsidian';

import type { AnswerTimeBreakdown } from './answerTime';
import type { CardRecord } from './card';
import { tt, ttf } from './i18n';
import { readingBudget } from './readCard';
import {
    assistedBudgetSeconds,
    clockStopSeconds,
    formatClock,
    MAX_SLOW_STEPS_PER_REVIEW,
    pointsForRatio,
    questionClockCapSeconds,
    recallBudget,
    slowPointsPerStep,
} from './reviewClock';
import { setFakecardTooltip } from './ui';
import type FakeCardPlugin from '../main';

/** The answer side's measurement: what the clock saw and what it ran against. */
export interface RecallMeasurement {
    seconds: number;
    ratio: number;
    breakdown: AnswerTimeBreakdown;
}

export interface ClockHost {
    /** Repaint: hiding or restoring the clock replaces the pill. */
    render: () => void;
    /** Whether the answer is on screen, so the question clock is over. */
    isRevealed: () => boolean;
    /** When the current card was first shown; the question clock runs from it. */
    cardShownAt: () => number;
    /** The clock came back on the question side: measure answering from now. */
    restartCardShownAt: () => void;
}

/**
 * The two clocks and the state they measure.
 *
 * Kept out of ReviewView because the clock is a small state machine - start on
 * reveal, restart by hand, switch off for the card - and the view only has to
 * say when a side appeared and what the rating should do with the score.
 */
export class ReviewClocks {
    /** Start or resume the quiet reading clock for the current card. */
    ensureReadingClock(card: CardRecord): void {
        this.readingMode = true;
        if (this.readingCardId === card.id && this.measurement) return;
        this.readingCardId = card.id;
        const breakdown = readingBudget(card, this.plugin.settings);
        this.answerBase = breakdown;
        this.assistUsed = false;
        this.assistSeconds = 0;
        this.resetPause();
        this.startedAt = this.host.cardShownAt() || Date.now();
        this.measurement = this.plugin.settings.answerTimeHint && !this.clockHidden
            ? { seconds: 0, ratio: 0, breakdown }
            : null;
    }

    /** The answer side's measurement, or null when nothing was measured. */
    private measurement: RecallMeasurement | null = null;
    /** When that clock started; kept so a repaint resumes instead of resetting. */
    private startedAt = 0;
    /** Start of the answering clock, for the fast/slow rating nudge. */
    private questionStartedAt = 0;
    /** Seconds the answer took to come out, frozen when the card is revealed. */
    private answeredSeconds = 0;
    /** Freeze point for the current question-side clock, in seconds. */
    private questionCapSeconds = Number.POSITIVE_INFINITY;
    /**
     * The clock was switched off. It stays off for the cards after this one
     * too - a distraction lasts longer than one card - until the small clock
     * button turns it back on. A clock that is off measures nothing and scores
     * nothing, so it cannot leave a wrong Hard point behind.
     */
    private clockHidden = false;
    private hintTimer: number | null = null;
    /** The normal answer budget, before any playback assistance. */
    private answerBase: AnswerTimeBreakdown | null = null;
    /** Playback has happened, so the one-off discount applies. */
    private assistUsed = false;
    /** Actual seconds spent listening to clips on the answer side. */
    private assistSeconds = 0;
    /** Which actions currently hold the clock paused. */
    private readonly pauses = new Set<
        'recording' | 'playback' | 'blur' | 'editing' | 'child'
    >();
    private paused = false;
    private pauseStartedAt = 0;
    private pausedTotalMs = 0;
    /** The visible clock's tick, so pause/resume can repaint immediately. */
    private activeTick: (() => void) | null = null;
    /** Reading cards show a quiet suggested reading time, never a score. */
    private readingMode = false;
    private readingCardId = '';

    constructor(
        private plugin: FakeCardPlugin,
        private host: ClockHost,
    ) {}

    /**
     * A repaint starts a fresh slot: a card that is not revealed yet has no
     * memory clock - the number belongs to the pair (this card, this answer),
     * not to the view.
     */
    onRender(revealed: boolean, isReading = false): void {
        this.clearHint();
        this.readingMode = isReading;
        if (!isReading) this.readingCardId = '';
        if (!revealed && !isReading) {
            this.measurement = null;
            this.startedAt = 0;
            this.answerBase = null;
            this.assistUsed = false;
            this.assistSeconds = 0;
            this.questionCapSeconds = Number.POSITIVE_INFINITY;
            this.resetPause();
        }
    }

    /** A new session: nothing measured, and the next card starts the clock. */
    resetSession(): void {
        this.answeredSeconds = 0;
        this.questionStartedAt = 0;
        this.measurement = null;
        this.startedAt = 0;
        this.answerBase = null;
        this.assistUsed = false;
        this.assistSeconds = 0;
        this.questionCapSeconds = Number.POSITIVE_INFINITY;
        this.readingMode = false;
        this.readingCardId = '';
        this.resetPause();
    }

    /** Recording is authoring, not an aid: pause but never shrink the budget. */
    beginRecording(): void {
        this.pauseFor('recording');
    }

    endRecording(): void {
        this.resumeFrom('recording');
    }

    /** Playback is an aid: pause the clock and shrink the answer budget. */
    beginPlayback(): void {
        if (!this.measurement) return;
        this.assistUsed = true;
        this.pauseFor('playback');
        this.activeTick?.();
    }

    endPlayback(totalSeconds: number): void {
        const seconds = Number(totalSeconds);
        if (this.measurement && Number.isFinite(seconds)) {
            this.assistSeconds = Math.max(0, seconds);
        }
        this.resumeFrom('playback');
    }

    /** The whole Obsidian app lost focus; keep both clocks where they are. */
    pauseForBlur(): void {
        if (!this.plugin.settings.pauseTimerOnBlur) return;
        this.pauseFor('blur');
    }

    resumeFromBlur(): void {
        this.resumeFrom('blur');
    }

    /** Card authoring is not recall; hold the clock until the editor closes. */
    beginEditing(): void {
        this.pauseFor('editing');
    }

    endEditing(): void {
        this.resumeFrom('editing');
    }

    /** The child-card workflow is an intervention, not time on the parent. */
    beginChildWork(): void {
        this.pauseFor('child');
    }

    endChildWork(): void {
        this.resumeFrom('child');
    }

    private pauseFor(reason: 'recording' | 'playback' | 'blur' | 'editing' | 'child'): void {
        // Audio only exists on the answer side and has a measurement. Blur and
        // authoring can happen on either side, including before the first tick
        // populated the clock.
        const needsMeasurement = reason === 'recording' || reason === 'playback';
        if ((needsMeasurement && !this.measurement) || this.pauses.has(reason)) return;
        this.pauses.add(reason);
        if (this.pauses.size === 1) {
            this.paused = true;
            this.pauseStartedAt = Date.now();
        }
        this.activeTick?.();
    }

    private resumeFrom(
        reason: 'recording' | 'playback' | 'blur' | 'editing' | 'child',
    ): void {
        if (!this.pauses.delete(reason)) return;
        if (this.pauses.size === 0 && this.paused) {
            this.pausedTotalMs += Date.now() - this.pauseStartedAt;
            this.paused = false;
            this.pauseStartedAt = 0;
        }
        this.activeTick?.();
    }

    private resetPause(): void {
        // A new card/render must not release an authoring or child flow that is
        // still open. Audio/blur pauses belong to the old measurement and do
        // reset; meta-work pauses stay until their close callback fires.
        const meta = [...this.pauses].filter(
            (reason): reason is 'editing' | 'child' => reason === 'editing' || reason === 'child',
        );
        this.pauses.clear();
        for (const reason of meta) this.pauses.add(reason);
        this.paused = this.pauses.size > 0;
        if (this.paused) {
            // Keep the original start so the held stretch is still excluded.
            if (this.pauseStartedAt === 0) this.pauseStartedAt = Date.now();
        } else {
            this.pauseStartedAt = 0;
            this.pausedTotalMs = 0;
        }
    }

    /** Milliseconds on the clock, excluding every stretch held by audio. */
    private elapsedMs(startAt: number): number {
        const now = this.paused ? this.pauseStartedAt : Date.now();
        return Math.max(0, now - startAt - this.pausedTotalMs);
    }

    /** The budget the answer side is judged against after playback. */
    private effectiveAnswerBudget(): number {
        if (!this.answerBase) return 0;
        return assistedBudgetSeconds(
            this.answerBase.seconds,
            this.assistUsed ? this.plugin.settings.audioAssistPenalty : 0,
            this.assistSeconds,
        );
    }

    /** Seconds the answer took; only meaningful once `freezeAnswered` ran. */
    get answered(): number {
        return this.readingMode ? 0 : this.answeredSeconds;
    }

    get hidden(): boolean {
        return this.clockHidden;
    }

    /**
     * Freeze the answering time for the fast/slow nudge. The question clock
     * may be a few hundred milliseconds stale, and its reset moves this.
     */
    freezeAnswered(): void {
        if (this.readingMode) return;
        if (this.questionStartedAt <= 0) {
            this.answeredSeconds = 0;
            return;
        }
        const raw = Math.max(0, Math.round(this.elapsedMs(this.questionStartedAt) / 1000));
        const cap = Number.isFinite(this.questionCapSeconds)
            ? Math.max(0, Math.floor(this.questionCapSeconds))
            : raw;
        this.answeredSeconds = Math.min(raw, cap);
    }

    /**
     * Memorising starts with the answer: a fresh clock, not the question count
     * carried over. The question clock measured answering, which is a
     * different thing and is never scored.
     */
    startOnReveal(card: CardRecord): void {
        if (this.readingMode) return;
        this.answerBase = this.recallBudget(card);
        this.assistUsed = false;
        this.assistSeconds = 0;
        this.resetPause();
        if (this.plugin.settings.answerTimeHint && !this.clockHidden) {
            this.measurement = { seconds: 0, ratio: 0, breakdown: this.answerBase };
            this.startedAt = Date.now();
        } else {
            this.measurement = null;
            this.startedAt = 0;
        }
    }

    /** The budget this card is measured against, live measurement first. */
    budgetFor(card: CardRecord): AnswerTimeBreakdown {
        if (this.readingMode) return readingBudget(card, this.plugin.settings);
        return this.measurement?.breakdown ?? this.recallBudget(card);
    }

    /** The answer-side time actually measured; 0 when the clock is off. */
    get recallSeconds(): number {
        return this.measurement?.seconds ?? 0;
    }

    /** The answer-side budget in seconds, after playback assistance. */
    get recallBudgetSeconds(): number {
        return this.effectiveAnswerBudget();
    }

    /** Hard points the answer-side overtime has earned; 0 when not measured. */
    score(): number {
        if (this.readingMode || this.clockHidden || !this.measurement) return 0;
        const budget = this.effectiveAnswerBudget();
        const ratio = budget > 0 ? this.measurement.seconds / budget : 0;
        return pointsForRatio(ratio, this.plugin.settings);
    }

    /** Stop the hint's clock; called on every render and when the view closes. */
    clearHint(): void {
        if (this.hintTimer !== null) window.clearInterval(this.hintTimer);
        this.hintTimer = null;
        this.activeTick = null;
    }

    /** Draw whichever pill the current side of the card needs. */
    renderPill(host: HTMLElement, card: CardRecord, revealed: boolean): void {
        if (!this.plugin.settings.answerTimeHint) return;
        if (this.clockHidden) {
            this.renderRestore(host, card);
        } else if (this.readingMode) {
            this.renderReading(host, card);
        } else if (revealed) {
            this.renderMemorize(host, card);
        } else {
            this.renderQuestion(host, card);
        }
    }

    private recallBudget(card: CardRecord): AnswerTimeBreakdown {
        return recallBudget(card, this.plugin.settings, this.plugin.ocr.get(card.id));
    }

    private budgetTooltip(breakdown: AnswerTimeBreakdown): string {
        return ttf(
            'Budget {budget}: one pass {pass} × {repeat} more + first pass {first}',
            {
                budget: formatClock(breakdown.seconds),
                pass: formatClock(Math.round(breakdown.memoryOnePass)),
                repeat: String(Math.max(0, breakdown.passes - 1)),
                first: formatClock(Math.round(breakdown.firstPass)),
            },
        );
    }

    /**
     * The pill both sides use: the number, a reset that starts it over, and a
     * switch that turns the whole clock off for this card.
     */
    private createPill(host: HTMLElement): {
        chip: HTMLElement;
        timeEl: HTMLElement;
        reset: HTMLButtonElement;
        hide: HTMLButtonElement;
    } {
        const chip = host.createDiv({ cls: 'fakecard-recall' });
        const timeEl = chip.createSpan({ cls: 'fakecard-recall-time' });
        const reset = chip.createEl('button', { cls: 'fakecard-recall-reset' });
        setIcon(reset, 'refresh-cw');
        setFakecardTooltip(reset, tt('Restart the timer'));
        const hide = chip.createEl('button', { cls: 'fakecard-recall-reset' });
        setIcon(hide, 'eye-off');
        setFakecardTooltip(hide, tt('Turn the clock off'));
        return { chip, timeEl, reset, hide };
    }

    /** Switch the clock off: nothing is measured, so nothing can be scored. */
    private hideClock(): void {
        this.clockHidden = true;
        this.measurement = null;
        this.startedAt = 0;
        this.host.render();
    }

    /** The small button that brings the clock back after it was switched off. */
    private renderRestore(host: HTMLElement, card: CardRecord): void {
        const button = host.createEl('button', { cls: 'fakecard-recall-restore' });
        setIcon(button, 'clock');
        setFakecardTooltip(button, tt('Turn the clock back on'));
        button.addEventListener('click', () => {
            this.clockHidden = false;
            this.readingCardId = '';
            if (this.readingMode) {
                this.ensureReadingClock(card);
            } else if (this.host.isRevealed()) {
                // Measuring starts again from now: the hidden stretch is not
                // part of the memory and must not be scored. This is a fresh
                // measurement, so any playback from the hidden stretch is gone.
                this.answerBase = this.recallBudget(card);
                this.assistUsed = false;
                this.assistSeconds = 0;
                this.resetPause();
                this.measurement = { seconds: 0, ratio: 0, breakdown: this.answerBase };
                this.startedAt = Date.now();
            } else {
                // Same on the question side: the time with the clock off is not
                // answering time either.
                this.host.restartCardShownAt();
            }
            this.host.render();
        });
    }

    /**
     * Run a pill as a clock; returns the restart its reset button calls.
     *
     * `stopWhenRevealed` is what separates the two sides: the question clock is
     * over once the answer appears, while a clock restarted on the answer side
     * keeps running until the card is rated.
     */
    private runClock(
        chip: HTMLElement,
        timeEl: HTMLElement,
        breakdown: AnswerTimeBreakdown,
        startAt: number,
        label: string,
        stopWhenRevealed: boolean,
        /**
         * Budget the pill counts against. The question side counts against one
         * pass (the answering time, a hint); the answer side reads the budget
         * after any playback assistance, so it can shrink while listening.
         */
        budgetForDisplay: () => number = () => breakdown.seconds,
        /** Called after every tick with the ratio the pill is showing. */
        onTick?: (ratio: number) => void,
    ): () => void {
        if (this.hintTimer !== null) window.clearInterval(this.hintTimer);
        let startedAt = startAt;
        let frozen = false;
        let lastBudget = Math.max(1, budgetForDisplay());
        if (stopWhenRevealed) this.questionStartedAt = startedAt;

        const tick = (): void => {
            // A repaint replaces the pill; this closure belongs to the old one.
            if (!chip.isConnected) return;
            if (stopWhenRevealed && this.host.isRevealed()) return;

            const rawSeconds = Math.floor(this.elapsedMs(startedAt) / 1000);
            const displayBudget = Math.max(1, budgetForDisplay());
            if (displayBudget !== lastBudget) {
                // Playback changed the cap: the old "frozen" display has news.
                lastBudget = displayBudget;
                frozen = false;
            }
            const capSeconds = stopWhenRevealed
                ? questionClockCapSeconds(displayBudget)
                : clockStopSeconds(displayBudget, this.plugin.settings);
            const seconds = Math.min(rawSeconds, capSeconds);
            const shownRatio = displayBudget > 0 ? seconds / displayBudget : 0;
            // Time is capped at the same point the pill freezes: neither the
            // score nor the post-review hint should keep growing forever when a
            // card is left open.
            this.measurement = {
                seconds,
                ratio: shownRatio,
                breakdown,
            };
            // Past the freeze point the number is no longer news - it stops and
            // waits for a deliberate reset.
            if (frozen) return;
            if (rawSeconds >= capSeconds) frozen = true;

            timeEl.setText(ttf('{label} {elapsed} / {budget}', {
                label: tt(label),
                elapsed: formatClock(seconds),
                budget: formatClock(displayBudget),
            }));
            chip.toggleClass('is-warning', shownRatio >= 1);
            chip.toggleClass('is-late', shownRatio >= 1.5);
            chip.toggleClass('is-stop', seconds >= capSeconds);
            onTick?.(shownRatio);
        };

        this.activeTick = tick;
        this.hintTimer = window.setInterval(tick, 500);
        tick();
        return () => {
            startedAt = Date.now();
            if (stopWhenRevealed) this.questionStartedAt = startedAt;
            this.pausedTotalMs = 0;
            if (this.paused) this.pauseStartedAt = Date.now();
            frozen = false;
            tick();
        };
    }

    /**
     * Reading card: a quiet suggested reading time, no answering clock, no
     * overtime threshold and no slow-review scoring.
     */
    private renderReading(host: HTMLElement, card: CardRecord): void {
        const breakdown = readingBudget(card, this.plugin.settings);
        const { chip, timeEl, reset, hide } = this.createPill(host);
        chip.addClass('is-live');
        chip.addClass('is-reading');
        setFakecardTooltip(chip, ttf(
            'Suggested reading time {budget}: {passes} passes of text length. A quiet hint only - never scored.',
            { budget: formatClock(breakdown.seconds), passes: String(breakdown.passes) },
        ));
        const startAt = this.startedAt || this.host.cardShownAt() || Date.now();
        if (this.hintTimer !== null) window.clearInterval(this.hintTimer);
        let startedAt = startAt;
        const tick = (): void => {
            if (!chip.isConnected) return;
            const elapsed = Math.floor(this.elapsedMs(startedAt) / 1000);
            timeEl.setText(ttf('Reading {elapsed} / suggested {budget}', {
                elapsed: formatClock(elapsed),
                budget: formatClock(breakdown.seconds),
            }));
        };
        this.activeTick = tick;
        this.hintTimer = window.setInterval(tick, 500);
        tick();
        reset.addEventListener('click', (event) => {
            event.stopPropagation();
            startedAt = Date.now();
            this.startedAt = startedAt;
            tick();
        });
        hide.addEventListener('click', (event) => {
            event.stopPropagation();
            this.hideClock();
        });
    }

    /** The question side: the answering clock, on the question's own row. */
    private renderQuestion(host: HTMLElement, card: CardRecord): void {
        if (this.host.isRevealed()) return;
        const breakdown = this.recallBudget(card);
        const capSeconds = questionClockCapSeconds(breakdown.onePass);
        this.questionCapSeconds = capSeconds;
        const { chip, timeEl, reset, hide } = this.createPill(host);
        chip.addClass('is-live');
        // One pass, not the whole memory budget: this clock is the reminder
        // that answering should not drag on, and nothing here is scored.
        setFakecardTooltip(chip, ttf(
            'Answering budget {budget}: base plus reading time for one pass. Timer stops at {cap}.',
            {
                budget: formatClock(Math.round(breakdown.onePass)),
                cap: formatClock(capSeconds),
            },
        ));
        // Measuring from when the card was first shown (not from this render)
        // keeps the clock honest across a repaint.
        const restart = this.runClock(
            chip,
            timeEl,
            breakdown,
            this.host.cardShownAt() || Date.now(),
            'Answering',
            true,
            () => breakdown.onePass,
        );
        reset.addEventListener('click', (event) => {
            event.stopPropagation();
            restart();
        });
        hide.addEventListener('click', (event) => {
            event.stopPropagation();
            this.hideClock();
        });
    }

    /**
     * The answer side: a memory clock that starts with the answer.
     *
     * It is its own measurement - memorising the answer from the correct text -
     * not the question-side count carried over. The badge appears as soon as
     * the time passes the first slow step, so the price of the overtime is
     * visible before the rating is given.
     */
    private renderMemorize(host: HTMLElement, card: CardRecord): void {
        const recall = this.measurement;
        if (!recall || !this.plugin.settings.answerTimeHint) return;
        const base = this.answerBase ?? recall.breakdown;
        const { chip, timeEl, reset, hide } = this.createPill(host);
        chip.addClass('is-live');
        setFakecardTooltip(chip, this.budgetTooltip(base));

        const badge = chip.createSpan({ cls: 'fakecard-recall-badge' });
        const badgeText = badge.createSpan({ cls: 'fakecard-recall-badge-text' });
        // Every scoreable step is stacked in the badge's grid as a hidden
        // sizer so switching from +0.5 to +1 changes only the text, never the
        // badge width or the capsule's surrounding layout.
        const perStep = slowPointsPerStep(this.plugin.settings);
        for (let step = 1; step <= MAX_SLOW_STEPS_PER_REVIEW; step += 1) {
            badge.createSpan({
                cls: 'fakecard-recall-badge-sizer',
                text: ttf('Too slow: +{points} Hard', {
                    points: String(Math.round(step * perStep * 100) / 100),
                }),
                attr: { 'aria-hidden': 'true' },
            });
        }
        badge.hide();

        const restart = this.runClock(
            chip,
            timeEl,
            base,
            this.startedAt || Date.now(),
            'Recalling',
            false,
            () => this.effectiveAnswerBudget(),
            (ratio) => {
                const points = pointsForRatio(ratio, this.plugin.settings);
                if (points > 0) {
                    badgeText.setText(ttf('Too slow: +{points} Hard', { points: String(points) }));
                    badge.show();
                } else {
                    badge.hide();
                }
                chip.toggleClass('is-over', points > 0);
            },
        );
        reset.addEventListener('click', (event) => {
            event.stopPropagation();
            this.startedAt = Date.now();
            restart();
        });
        hide.addEventListener('click', (event) => {
            event.stopPropagation();
            this.hideClock();
        });
    }
}
