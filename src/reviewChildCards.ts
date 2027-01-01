import { App, Menu, Modal, Notice } from 'obsidian';
import { State } from 'ts-fsrs';

import type { CardRecord } from './card';
import { ChildCardPromptModal } from './childPrompt';
import { childFailingScore, effectiveChildScoreReset, isGraduatable } from './childStreak';
import { clozeGroups } from './cloze';
import { ImagePanelModal } from './imagePanel';
import { MapPanelModal } from './mapPanel';
import { joinQa, splitQa } from './qaDoc';
import { MAX_SLOW_STEPS_PER_REVIEW, slowPointsPerStep } from './reviewClock';
import { tt, ttf } from './i18n';
import { setFakecardTooltip } from './ui';
import type FakeCardPlugin from '../main';

function formatFailingScore(score: number): string {
    return String(Math.round(score * 100) / 100);
}

/**
 * The child-card flow: turning a card that keeps failing into a simpler
 * stand-in, then bringing the parent back once every child has graduated.
 *
 * Kept out of ReviewView because it is screens and panels, not session state:
 * the view only asks for the button state and hands over the clicks. The
 * reload callback is the one thing it borrows, because pausing the parent
 * changes the queue the view is showing.
 */
export class ReviewChildCards {
    /** True from the child button until the prompt/menu/panel flow ends. */
    private busy = false;

    constructor(
        private app: App,
        private plugin: FakeCardPlugin,
        private reload: () => void,
        /** Lets the review view pause/resume its clocks around the whole flow. */
        private onBusy?: (busy: boolean) => void,
    ) {}

    private setBusy(busy: boolean): void {
        if (this.busy === busy) return;
        this.busy = busy;
        this.onBusy?.(busy);
    }

    private finishBusy(): void {
        this.setBusy(false);
    }

    /**
     * How badly the card has been failing lately. Every Hard adds 1 and every
     * Again adds `childAgainScore`; any Good or Easy ends the run.
     */
    private async failingScore(card: CardRecord): Promise<number> {
        const streak = Math.max(1, this.plugin.settings.childHardStreak);
        // Keep enough history to include the first review when learning steps
        // produce several reviews on the new card's first day.
        const wanted = Math.max(streak, Math.min(30, Math.max(1, card.reviews ?? 0)));
        // Wide window on purpose: an imported Anki history is often months old
        // and must still count towards the failing streak.
        const logs = await this.plugin.reviews.recentForCard(card.id, wanted, 365);
        const slowCap = slowPointsPerStep(this.plugin.settings) * MAX_SLOW_STEPS_PER_REVIEW;
        const bounded = logs.map((log) => {
            const raw = log.slowPoints ?? (log.slow ? 1 : 0);
            return { ...log, slowPoints: Math.min(raw, slowCap) };
        });
        const learningFlowActive = this.plugin.settings.learningStepsEnabled
            && card.fsrs?.state === State.Learning
            && card.lstep !== undefined;
        const resetAt = effectiveChildScoreReset(card, await this.plugin.store.list());
        return childFailingScore(
            bounded,
            this.plugin.settings.childAgainScore,
            this.plugin.settings.learningStepsEnabled,
            learningFlowActive,
            resetAt,
            this.plugin.settings.dayStartHour,
        );
    }

    /**
     * Colour the button once the card has failed often enough to deserve one.
     * Only the colour changes: the button keeps its fixed icon size so the
     * toolbar never reflows when the highlight turns on or off. The current
     * score is still available from the tooltip and the reset menu item.
     */
    async markArmed(button: HTMLButtonElement, card: CardRecord): Promise<void> {
        const target = Math.max(1, this.plugin.settings.childHardStreak);
        const score = await this.failingScore(card);
        if (!button.isConnected) return;

        if (score < target) {
            button.removeClass('is-armed');
            setFakecardTooltip(button, tt('Pause this card and study it through a simpler stand-in'));
            return;
        }

        button.addClass('is-armed');
        setFakecardTooltip(button, ttf(
            'Failing score: {score} / {target} - click to build a child card or reset',
            { score: formatFailingScore(score), target },
        ));
    }

    /** Start counting this card's failing score over from the current moment. */
    async resetScore(card: CardRecord): Promise<boolean> {
        const previous = card.childScoreResetAt;
        card.childScoreResetAt = new Date().toISOString();
        const saved = await this.plugin.store.save(card);
        if (saved) {
            new Notice(tt('Failing score reset - counting starts over.'));
            return true;
        }
        if (previous === undefined) delete card.childScoreResetAt;
        else card.childScoreResetAt = previous;
        return false;
    }

    /** Failing score before a rating, used to detect a fresh threshold crossing. */
    async score(card: CardRecord): Promise<number> {
        return this.failingScore(card);
    }

    /**
     * Offer a child card at the moment the rating pushes the card over the
     * threshold. Showing it next time it comes up is a round too late.
     */
    async offerAfterRating(
        parent: CardRecord,
        beforeScore: number,
        onFinished?: (created: boolean) => void,
    ): Promise<boolean> {
        if (!this.plugin.settings.childCardsEnabled || parent.childOf) return false;
        const target = Math.max(1, this.plugin.settings.childHardStreak);
        // The first review of a new card is filtered out of the failing score,
        // so a single first exposure cannot trigger a child prompt.
        if (beforeScore >= target) return false;
        const afterScore = await this.failingScore(parent);
        if (afterScore < target) return false;

        this.setBusy(true);
        const logs = await this.plugin.reviews.recentForCard(parent.id, 100, 730);
        const stats = {
            reviews: logs.length,
            mixed: logs.filter((log) => log.mixed).length,
        };
        let finished = false;
        const finish = (created: boolean): void => {
            if (finished) return;
            finished = true;
            onFinished?.(created);
        };
        new ChildCardPromptModal(
            this.app,
            afterScore,
            target,
            () => this.chooseType(parent, {
                x: window.innerWidth / 2,
                y: window.innerHeight / 2,
            }, finish),
            stats,
            () => {
                this.finishBusy();
                finish(false);
            },
            true,
            () => {
                void this.resetScore(parent).finally(() => {
                    this.finishBusy();
                    finish(false);
                });
            },
        ).open();
        return true;
    }

    /**
     * The button is always available, but building a child pauses the parent.
     * Below the failing threshold that is a decision, not a misclick: explain
     * it and wait for Continue before the type menu opens.
     */
    async request(parent: CardRecord, event: MouseEvent): Promise<void> {
        if (!this.plugin.settings.childCardsEnabled) return;
        this.setBusy(true);
        const current = event.currentTarget as Element | null;
        const button = current?.instanceOf(HTMLButtonElement) ? current : null;
        const at = { x: event.clientX, y: event.clientY };
        const target = Math.max(1, this.plugin.settings.childHardStreak);
        const score = await this.failingScore(parent);

        if (score >= target) {
            this.chooseType(parent, at, undefined, button);
            return;
        }

        // The card's own history, so the child can be chosen with the evidence
        // in sight: a card that keeps getting "mixed up" wants a comparison,
        // not another lone cloze.
        const logs = await this.plugin.reviews.recentForCard(parent.id, 100, 730);
        const stats = {
            reviews: logs.length,
            mixed: logs.filter((log) => log.mixed).length,
        };
        new ChildCardPromptModal(this.app, score, target, () => {
            this.chooseType(parent, at);
        }, stats, () => this.finishBusy()).open();
    }

    /**
     * Offer the shapes a child card can take. The parent's own text seeds the
     * panel, so the user trims instead of retyping. An image parent can hand
     * its picture to a new occlusion card.
     */
    private chooseType(
        parent: CardRecord,
        at: { x: number; y: number },
        onFinished?: (created: boolean) => void,
        resetButton?: HTMLButtonElement | null,
    ): void {
        if (!this.plugin.settings.childCardsEnabled) {
            this.finishBusy();
            onFinished?.(false);
            return;
        }
        let panelOpened = false;
        let finished = false;
        const finish = (created: boolean): void => {
            if (finished) return;
            finished = true;
            this.finishBusy();
            onFinished?.(created);
        };
        const menu = new Menu();
        menu.onHide(() => {
            // Item click and menu hide can arrive in either order. Give the
            // click one turn to open its panel before releasing the pause.
            window.setTimeout(() => {
                if (!panelOpened) finish(false);
            }, 50);
        });
        const choose = (type: 'qa' | 'cloze' | 'image' | 'map') => (): void => {
            panelOpened = true;
            this.openPanel(parent, type, finish);
        };
        menu.addItem((item) => item
            .setTitle(tt('Q&A child card'))
            .setIcon('file-text')
            .onClick(choose('qa')));
        menu.addItem((item) => item
            .setTitle(tt('Cloze child card'))
            .setIcon('text-cursor-input')
            .onClick(choose('cloze')));
        // Every card can get an image child: a text card just starts from an
        // empty panel and takes the picture from the clipboard or a file.
        menu.addItem((item) => item
            .setTitle(tt('Image occlusion child card'))
            .setIcon('image')
            .onClick(choose('image')));
        menu.addItem((item) => item
            .setTitle(tt('Mind map child card'))
            .setIcon('git-fork')
            .onClick(choose('map')));
        if (resetButton) {
            menu.addSeparator();
            menu.addItem((item) => item
                .setTitle(tt('Reset failing score'))
                .setIcon('refresh-cw')
                .onClick(() => {
                    void this.resetScore(parent).then((saved) => {
                        if (saved && resetButton.isConnected) {
                            void this.markArmed(resetButton, parent);
                        }
                        finish(false);
                    });
                }));
        }
        menu.showAtPosition(at);
    }

    /** A child panel owns the pause until it is saved, cancelled or closed. */
    private openBusyModal(modal: Modal, onClosed?: () => void): void {
        // Captured before replacing it; called with the modal as receiver below.
        // eslint-disable-next-line @typescript-eslint/unbound-method -- saved and invoked with the modal as receiver
        const original = modal.onClose;
        let closed = false;
        modal.onClose = () => {
            try {
                original.call(modal);
            } finally {
                if (!closed) {
                    closed = true;
                    this.finishBusy();
                    onClosed?.();
                }
            }
        };
        modal.open();
    }

    /**
     * Open a panel prefilled from the parent. The new card is linked through
     * childOf and never touches the parent's own text.
     */
    private openPanel(
        parent: CardRecord,
        type: 'qa' | 'cloze' | 'image' | 'map',
        onFinished?: (created: boolean) => void,
    ): void {
        let saved = false;
        let finished = false;
        const finish = (created: boolean): void => {
            if (finished) return;
            finished = true;
            onFinished?.(created);
        };
        const onSaved = (): void => {
            saved = true;
            void this.attach(parent).then((created) => finish(created));
        };

        if (type === 'image') {
            // An empty path opens the panel in "pick an image" mode: the
            // parent has no picture, so the user pastes or imports one.
            this.openBusyModal(new ImagePanelModal(
                this.app,
                this.plugin,
                parent.image?.path ?? '',
                parent.source.path,
                undefined,
                onSaved,
                parent.id,
                undefined,
                parent.image?.charBox,
            ), () => {
                // ImagePanelModal closes just before onSaved runs; give the
                // save callback one tick to mark this close as a save.
                window.setTimeout(() => {
                    if (!saved) finish(false);
                }, 0);
            });
            return;
        }

        if (type === 'map') {
            // A map parent seeds its whole outline; other parent types seed
            // their readable text. The user edits the outline and saves to
            // create a new map linked through childOf.
            const seed = parent.type === 'map' && parent.mapText
                ? parent.mapText
                : parent.type === 'read'
                    ? parent.front
                    : joinQa(parent.front, parent.back);
            this.openBusyModal(new MapPanelModal(
                this.app,
                this.plugin,
                parent.source.path,
                undefined,
                seed,
                () => {
                    saved = true;
                    void this.attach(parent).then((created) => finish(created));
                },
                parent.deck,
                [...(parent.tags ?? [])],
                parent.id,
            ), () => {
                window.setTimeout(() => {
                    if (!saved) finish(false);
                }, 0);
            });
            return;
        }

        const now = new Date().toISOString();
        const id = `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const base: CardRecord = {
            id,
            type,
            deck: parent.deck,
            front: parent.front,
            back: parent.back,
            source: { ...parent.source },
            tags: [...(parent.tags ?? [])],
            created: now,
            updated: now,
            childOf: parent.id,
        };
        const seed = type === 'cloze'
            ? (parent.type === 'cloze' && parent.clozeText
                ? parent.clozeText
                : parent.type === 'read'
                    ? parent.front
                    : parent.type === 'qa' && parent.front.trim()
                        ? `${parent.front.trim()}\n\n${parent.back.trim()}`
                        : parent.back)
            : parent.type === 'read'
                ? parent.front
                : joinQa(parent.front, parent.back);
        const draft = type === 'cloze'
            ? { ...base, clozeText: seed, front: '', back: seed } as CardRecord
            : base;
        new Notice(tt('Edit in Markdown; press Done to create the child card.'));

        void this.plugin.tempEdit.openDraft(
            draft,
            type === 'qa' ? 'qa' : 'clozeText',
            {
                onText: async (text, final) => {
                    if (!final) return;
                    if (text.trim() === seed.trim()) {
                        new Notice(tt('No changes - child card was not created.'));
                        return;
                    }
                    if (type === 'qa') {
                        const parts = splitQa(text);
                        if (!parts) return;
                        draft.front = parts.front;
                        draft.back = parts.back;
                        if (await this.plugin.store.save(draft)) onSaved();
                        return;
                    }

                    if (clozeGroups(text).length === 0) {
                        new Notice(tt('No mask found - wrap some text in {{c1::...}} first.'));
                        return;
                    }
                    const cards = this.plugin.createClozeCards(
                        text,
                        parent.source.path,
                        undefined,
                        draft.deck,
                    );
                    let saved = 0;
                    for (const card of cards) {
                        card.childOf = parent.id;
                        card.tags = [...draft.tags];
                        if (await this.plugin.store.save(card)) saved++;
                    }
                    if (saved > 0) onSaved();
                },
            },
            () => {
                this.finishBusy();
                // The split closes after onText ran; onSaved may still be
                // attaching the new child asynchronously.
                window.setTimeout(() => {
                    if (!saved) finish(false);
                }, 0);
            },
        );
    }

    /**
     * Pause the parent once a child really exists. A panel that was dismissed
     * without saving must not leave the parent suspended with nothing to
     * study it through.
     */
    private async attach(parent: CardRecord): Promise<boolean> {
        const all = await this.plugin.store.list();
        if (!all.some((card) => card.childOf === parent.id)) return false;

        parent.suspended = true;
        await this.plugin.store.save(parent);
        new Notice(tt('Child card created - parent paused.'));
        this.reload();
        return true;
    }

    /**
     * After rating a child: a run of Good ratings graduates it; once every
     * child of the parent has graduated, the parent comes back with its
     * failing score reset, so the old misses do not arm the red button again.
     */
    async checkChild(child: CardRecord): Promise<{ id: string; json: string } | null> {
        if (!child.childOf) return null;

        const streak = Math.max(1, this.plugin.settings.childGoodStreak);
        const logs = await this.plugin.reviews.recentForCard(child.id, streak);
        if (!isGraduatable(logs.map((log) => log.rating), streak)) return null;

        const graduatedAt = new Date().toISOString();
        child.graduated = true;
        child.graduatedAt = graduatedAt;
        await this.plugin.store.save(child);

        const all = await this.plugin.store.list();
        const siblings = all.filter((card) => card.childOf === child.childOf);
        if (siblings.length === 0 || !siblings.every((card) => card.graduated)) return null;

        const parent = all.find((card) => card.id === child.childOf);
        if (!parent) return null;
        // Snapshot before the parent is touched: undoing the child's rating
        // must put the parent back to paused if it was.
        const snapshot = { id: parent.id, json: JSON.stringify(parent) };
        parent.suspended = false;
        parent.childScoreResetAt = graduatedAt;
        await this.plugin.store.save(parent);
        return snapshot;
    }
}
