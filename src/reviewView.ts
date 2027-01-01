import { App, ItemView, Menu, Modal, Notice, WorkspaceLeaf, setIcon } from 'obsidian';
import { createEmptyCard, fsrs, Rating, State } from 'ts-fsrs';
import {
    renderAudioRecorderButton,
    renderAudioStrip,
    type AudioRecorderHandle,
    type AudioStripHandle,
} from './audio';
import { clozeGroups } from './cloze';
import {
    nearestRevealIndex,
    nearestRevealPoint,
    revealScrollOffset,
    type ClozeRevealFocus,
} from './revealFocus';
import { applyLearningStep, parseSteps } from './learningSteps';
import { openReadTransition, ReadCardFlow } from './readCardFlow';
import type { Card as FsrsCard, Grade } from 'ts-fsrs';
import type { CardRecord } from './card';

import { daysLeft, nextExamPlan } from './examPlan';
import { tt, ttf } from './i18n';
import { RatingKeys, keyLabel, matchesKey } from './keys';
import { buildReviewQueue, moveQueueItemBack, prioritizeFreshCards, ReviewQueue } from './queue';
import { ReviewCardRenderer } from './reviewRender';
import { ReviewChildCards } from './reviewChildCards';
import { ReviewClocks } from './reviewClocks';
import { ReviewDonePage } from './reviewDone';
import { openCardEditor } from './reviewEdit';
import { mountSimilarButton } from './similarCardsButton';
import { openOcrPage } from './ocrPage';
import { HoverPreview } from './reviewHover';
import { renderRatingNudge } from './reviewNudge';
import { CopyPanelModal } from './copyPanel';
import { ImageLightboxModal } from './imageLightbox';
import { deckDisplayName } from './decks';
import { capOverdueInterval, shortenEarlyInterval } from './reviewSchedule';
import { UndoStack, type UndoEntry } from './reviewUndo';
import { jumpToCardSource } from './sourceJump';
import { renderStudyNotes } from './studyNotesView';
import type FakeCardPlugin from '../main';
import { setFakecardTooltip } from './ui';

export const REVIEW_VIEW_TYPE = 'fakecard-review';

/** A card can only receive one rated consolidation review in this window. */
const CONSOLIDATION_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/**
 * IME-generated or synthetic key events do not always carry `code`. Accept the
 * printable key and the legacy keyCode as well, so a real Space is not ignored
 * just because `event.code` is empty or "Unidentified".
 */
function isSpaceOrEnter(event: KeyboardEvent): boolean {
    return event.code === 'Space'
        || event.key === ' '
        || event.key === 'Spacebar'
        || event.code === 'Enter'
        || event.key === 'Enter';
}


/** Quiet time after the last "Move back one card" click before it commits. */
const DEFER_TAP_COMMIT_MS = 1200;

/**
 * Dedicated review view (not a modal).
 *
 * One card at a time: the front is rendered, "Show answer" reveals the back,
 * then four rating buttons schedule it with FSRS. Works for Q&A and cloze
 * cards; a cloze card hides the first group on the front and reveals
 * everything on the back (group-by-group review comes later).
 */
export class ReviewView extends ItemView {
    private cards: CardRecord[] = [];
    /** Queue read while a restored view waits for the layout, see `onOpen`. */
    private prefetched: Promise<ReviewQueue> | null = null;
    private index = 0;
    /** Cards parked at the tail of today's queue, in the order they were deferred. */
    private deferredIds: string[] = [];
    /** Repeated "Move back one card" taps waiting for a quiet window to commit. */
    private pendingDefer: { cardId: string; steps: number; timer: number | null } | null = null;
    private deferMenu: Menu | null = null;
    private deferMenuPos: { x: number; y: number } | null = null;
    private revealed = false;
    private loading = true;
    /**
     * The current Space/Enter keydown was already handled. Its keyup must not
     * run the reveal fallback again: Space can be the Good rating key, and the
     * keyup would otherwise reveal the next card immediately.
     */
    private revealKeyDownHandled = false;
    /** Pending debounce after the window blurs, before deciding to pause. */
    private blurPauseTimer: number | null = null;
    /** Cloze group to bring into view once the answer side finishes rendering. */
    private pendingClozeFocus: ({ cardId: string } & ClozeRevealFocus) | null = null;
    /** Image mask group to bring into view once the answer-side picture is laid out. */
    private pendingImageFocus: { cardId: string; index: number } | null = null;
    /** Deck selected in the toolbar; 'all' reviews every deck. */
    private deckFilter = 'all';
    private decks: string[] = ['default'];
    /** When the current card was first shown, for the review duration. */
    private cardShownAt = 0;
    /** Due cards the daily limit kept out of the current queue. */
    private backlog = 0;
    /** Cards hidden until tomorrow by a bury. */
    private buried = 0;
    /** New-card allowance shown in the toolbar; false for extra sessions. */
    private quotaKnown = false;
    private newSeenToday = 0;
    private newLimitToday = 0;
    private newRemaining = 0;
    private newAvailable = 0;
    private newPaused = false;
    /** Renders the card body (text, map, picture) and owns the zoom write. */
    private readonly cardRenderer: ReviewCardRenderer;
    /** Builds child cards and brings the parent back once they graduate. */
    private readonly childCards: ReviewChildCards;
    /** The two clocks and the measurement a rating is scored from. */
    private readonly clocks: ReviewClocks;
    /** The finish page and its refresh receipt. */
    private readonly donePage: ReviewDonePage;
    /** Ctrl/Cmd+hover previews for links in the card. */
    private readonly hover: HoverPreview;
    /** Cards in the library for this deck filter, so an empty queue is not
     *  mistaken for an empty library. */
    private total = 0;
    /** True while the cards on screen were pulled in ahead of their due date. */
    private ahead = false;
    /** True for the stats page's consolidation session, not the daily queue. */
    private consolidation = false;
    /** Mark the next rating as mixed up without changing the rating itself. */
    private mixedMarked = false;
    /** Recent mixed count for the current card; null until loaded. */
    private mixedCount: number | null = null;
    private mixedCountCardId = '';
    /** Today's queue is ordered for coming back after a long gap. */
    private recovery = false;
    /** Ratings that can still be taken back with Ctrl+Z, newest last. */
    private undoStack = new UndoStack();
    /** Recording started from the answer side, not from the edit panel. */
    private audioRecorder: AudioRecorderHandle | null = null;
    /** Players on the answer side; they report actual listening time. */
    private audioStrip: AudioStripHandle | null = null;
    /** Cached reading score for the current reading card's promote button. */
    private readingScoreCache: { cardId: string; score: number } | null = null;
    private readonly readFlow: ReadCardFlow;

    constructor(leaf: WorkspaceLeaf, private plugin: FakeCardPlugin) {
        super(leaf);
        this.cardRenderer = new ReviewCardRenderer(this.app, plugin, this);
        this.childCards = new ReviewChildCards(this.app, plugin, () => {
            void this.reload();
        }, (busy) => {
            if (busy) this.clocks.beginChildWork();
            else this.clocks.endChildWork();
        });
        this.clocks = new ReviewClocks(plugin, {
            render: () => this.render(),
            isRevealed: () => this.revealed,
            cardShownAt: () => this.cardShownAt,
            restartCardShownAt: () => { this.cardShownAt = Date.now(); },
        });
        this.donePage = new ReviewDonePage(plugin, {
            render: () => this.render(),
            reload: (options) => { void this.reload(options); },
            startAhead: () => { void this.startAhead(); },
            changeDeck: (deck) => {
                if (!this.changeDeck(deck)) this.render();
            },
        });
        this.hover = new HoverPreview(this.app);
        this.readFlow = new ReadCardFlow(plugin);
    }

    getViewType(): string {
        return REVIEW_VIEW_TYPE;
    }

    getDisplayText(): string {
        return this.consolidation ? tt('Consolidation') : tt('Review');
    }

    /** True while this view is the stats page's consolidation session. */
    isConsolidationSession(): boolean {
        return this.consolidation;
    }

    getIcon(): string {
        return 'layers';
    }

    async onOpen(): Promise<void> {
        // The view's own keyboard listener only sees Space when focus is not
        // still inside the note editor from the tab we just left. Focusing the
        // review pane whenever this leaf becomes active keeps Space on the
        // card instead of turning it into a space in a hidden text field.
        this.contentEl.setAttribute('tabindex', '-1');
        const reviewWindow = this.contentEl.ownerDocument.defaultView ?? window;
        const focusReview = (): void => {
            if (this.app.workspace.getActiveViewOfType(ReviewView) !== this) return;
            // A modal owns the keyboard while it is open; do not pull focus out
            // of its fields just because the window regained focus.
            if (activeDocument.querySelector('.modal-container')) return;
            // Let Obsidian finish its own leaf/tab focus handling first.
            window.setTimeout(() => {
                if (this.app.workspace.getActiveViewOfType(ReviewView) === this
                    && !activeDocument.querySelector('.modal-container')) {
                    this.contentEl.focus({ preventScroll: true });
                }
            }, 0);
        };
        this.registerEvent(this.app.workspace.on('active-leaf-change', focusReview));
        // Switching back from WorkBuddy / an IME does not necessarily change
        // the active leaf; the window itself regains focus. Reclaim the review
        // keys then too, or Space stays in the external input field.
        this.registerDomEvent(window, 'focus', focusReview);
        this.registerDomEvent(activeWindow, 'focus', focusReview);
        // Voice input methods can finish in a composition inside another
        // editor. Once that composition ends, put the review keys back on the
        // card if review is still the active view.
        this.registerDomEvent(activeDocument, 'compositionend', focusReview);
        focusReview();

        // Answer-time pause is app-level: a link opened inside Obsidian keeps
        // counting, while an external browser, AI app or another program stops
        // both clocks. Switching to a second Obsidian window must not pause.
        const onWindowBlur = (): void => {
            if (this.blurPauseTimer !== null) window.clearTimeout(this.blurPauseTimer);
            this.blurPauseTimer = window.setTimeout(() => {
                this.blurPauseTimer = null;
                // activeWindow points at another Obsidian popout when one has
                // focus; its document reports focus. An external app leaves the
                // last Obsidian document unfocused.
                if (!activeWindow.document.hasFocus()) this.clocks.pauseForBlur();
            }, 120);
        };
        const onWindowFocus = (): void => {
            if (this.blurPauseTimer !== null) {
                window.clearTimeout(this.blurPauseTimer);
                this.blurPauseTimer = null;
            }
            this.clocks.resumeFromBlur();
        };
        this.registerDomEvent(reviewWindow, 'blur', onWindowBlur);
        this.registerDomEvent(reviewWindow, 'focus', onWindowFocus);

        // Capture on the window, not just bubble on the document: when an IME
        // or another key handler stops propagation, the review never sees the
        // key. Capture still gets it first when it reaches the renderer.
        this.registerDomEvent(reviewWindow, 'keydown', (event: KeyboardEvent) => this.onKeyDown(event), {
            capture: true,
        });
        // Some IMEs swallow the keydown used to confirm composition. A keyup
        // fallback still lets Space reveal when the keydown never reached us.
        this.registerDomEvent(reviewWindow, 'keyup', (event: KeyboardEvent) => this.onKeyUp(event), {
            capture: true,
        });
        // Pressing or releasing Ctrl over a link that is already under the
        // pointer produces no mouse event, so the dwell has to watch keys too.
        this.registerDomEvent(activeDocument, 'keydown', (event: KeyboardEvent) => this.hover.handleKey(event));
        this.registerDomEvent(activeDocument, 'keyup', (event: KeyboardEvent) => this.hover.handleKey(event));
        // A leaf restored with the workspace opens while the layout is still
        // being assembled. Painting a card then renders it into a leaf that is
        // not attached yet, and its wiki links come out without the classes and
        // click handling Obsidian adds once the layout is up: the text is there
        // but every link in it is dead until something paints it again. A card
        // is therefore painted only after the layout is ready - a view opened
        // later has nothing to wait for and paints straight away.
        //
        // `onOpen` itself must not wait: the workspace waits for the view it is
        // restoring, so blocking here stalls the whole restore until the
        // deferred-view timeout gives up, which is worse than the bug.
        //
        // Nothing is painted in that window either. The pane is still being
        // assembled around it, so a "Loading..." placeholder has no reader
        // until the leaf is attached - and by then the card is a moment away,
        // which makes the placeholder a flash of its own. The pane stays empty
        // until the card is painted, like any other deferred view.
        if (this.app.workspace.layoutReady) {
            await this.reload();
            return;
        }
        this.loading = true;
        // Reading the queue does not depend on the layout, so it runs during the
        // wait: the card is then painted in the same frame the layout becomes
        // ready instead of popping in a moment after the rest of the workspace.
        this.prefetched = buildReviewQueue(this.plugin, this.deckFilter);
        this.app.workspace.onLayoutReady(() => {
            void this.reload();
        });
    }

    /**
     * Rebuild the queue - a new session: first card, question side.
     *
     * An edit does not come through here: the card is repainted in place by
     * `refreshCurrentCard`, so fixing an answer never flips the card back.
     */
    async reload(options: { prioritizeNew?: boolean } = {}): Promise<void> {
        this.loading = true;

        try {
            // A restored view starts this while it waits for the layout, so the
            // queue is already in memory by the time the card can be painted.
            let queue = this.prefetched ? await this.prefetched.catch(() => null) : null;
            this.prefetched = null;
            if (!queue) queue = await buildReviewQueue(this.plugin, this.deckFilter);

            if (queue.expired > 0) {
                new Notice(queue.expired === 1
                    ? tt('The exam day has passed - that plan was removed and its cards are back on the long-term schedule.')
                    : ttf('{count} exam plans have passed and were removed. Their cards are back on the long-term schedule.', { count: queue.expired }));
            }

            this.decks = queue.decks;
            this.deferredIds = [];
            this.cancelPendingDefer();
            this.cards = options.prioritizeNew
                ? prioritizeFreshCards(queue.cards, queue.fresh)
                : queue.cards;
            this.backlog = queue.backlog;
            this.buried = queue.buried;
            this.quotaKnown = true;
            this.newSeenToday = queue.newSeen;
            this.newLimitToday = queue.newLimit;
            this.newRemaining = queue.newRemaining;
            this.newAvailable = queue.newAvailable;
            this.newPaused = queue.newPaused;
            this.recovery = queue.recovery;
            // A new session has a new list; an entry from the old one would point
            // at a card that may no longer be in it.
            this.undoStack.clear();
            this.total = queue.total;
            this.index = 0;
            this.revealed = false;
            this.ahead = false;
            this.consolidation = false;
            this.mixedMarked = false;
            this.cardShownAt = Date.now();
            this.clocks.resetSession();
        } catch (error) {
            console.error('fakecard: failed to build the review queue', error);
            new Notice(tt('Could not load the review queue.'));
        } finally {
            // A rejected queue build must not leave the view permanently in
            // loading: the old card is still on screen and its keys should work.
            this.loading = false;
            this.render();
        }
    }

    /** Deck the pane is filtered to; the status bar follows it. */
    get deck(): string {
        return this.deckFilter;
    }

    private loadMixedCount(card: CardRecord): void {
        if (!this.revealed || this.mixedCountCardId === card.id) return;
        this.mixedCountCardId = card.id;
        this.mixedCount = null;
        void this.plugin.reviews.recentForCard(card.id, 100, 730).then((logs) => {
            if (this.cards[this.index]?.id !== card.id) return;
            this.mixedCount = logs.filter((log) => log.mixed).length;
            const label = this.contentEl.querySelector<HTMLElement>('.fakecard-nudge-mark-text');
            if (label) {
                label.setText(ttf('Mixed-up mark ({count})', { count: this.mixedCount }));
            }
        }).catch(() => {
            // The mark still works; only the historical count is unavailable.
        });
    }

    private loadReadingScore(card: CardRecord): void {
        if (card.type !== 'read') return;
        if (this.readingScoreCache?.cardId === card.id) return;
        this.readingScoreCache = { cardId: card.id, score: 0 };
        void this.readFlow.score(card.id).then((score) => {
            if (this.cards[this.index]?.id !== card.id) return;
            this.readingScoreCache = { cardId: card.id, score };
            const label = this.contentEl.querySelector<HTMLElement>('.fakecard-reading-score');
            if (label) {
                const archive = this.readingArchiveTarget();
                label.setText(archive > 0
                    ? ttf('Reading score {score} / {target} (pause at {archive})', {
                        score: String(score),
                        target: String(this.plugin.settings.readPromoteScore),
                        archive: String(archive),
                    })
                    : ttf('Reading score {score} / {target}', {
                        score: String(score),
                        target: String(this.plugin.settings.readPromoteScore),
                    }));
            }
            this.updateReadingFooterButton(score);
        }).catch(() => undefined);
    }

    private readingArchiveTarget(): number {
        return Math.max(0, this.plugin.settings.readArchiveScore ?? 0);
    }

    /** Keep the footer prompt in sync when the score arrives asynchronously. */
    private updateReadingFooterButton(score: number): void {
        const button = this.contentEl.querySelector<HTMLElement>('.fakecard-reading-promote');
        if (!button) return;
        const target = this.plugin.settings.readPromoteScore;
        const archive = this.readingArchiveTarget();
        const finished = archive > 0 && score >= archive;
        button.toggleClass('is-hidden', score < target);
        button.toggleClass('is-ready', score >= target);
        button.toggleClass('is-archive', finished);
        button.setText(finished
            ? tt('Finished reading, archive this card?')
            : tt('Promote to regular card'));
    }

    /**
     * The footer button is first painted before the reading score arrives and
     * then updated in place, so the click decides from the current score.
     */
    private handleReadingFooterAction(card: CardRecord): void {
        const score = this.readingScoreCache?.cardId === card.id ? this.readingScoreCache.score : 0;
        const archive = this.readingArchiveTarget();
        if (archive > 0 && score >= archive) {
            void this.archiveReadingCard(card);
            return;
        }
        openReadTransition({
            plugin: this.plugin,
            mode: 'promote',
            card,
            onSaved: () => { void this.reload(); },
        });
    }

    /** Reading card has been read often enough: pause it in the library. */
    private async archiveReadingCard(card: CardRecord): Promise<void> {
        const live = (await this.plugin.store.list()).find((entry) => entry.id === card.id);
        if (!live) return;
        live.suspended = true;
        live.updated = new Date().toISOString();
        if (!await this.plugin.store.save(live)) return;
        new Notice(tt('Reading card archived (paused).'));
        void this.reload();
    }

    private render(): void {
        const container = this.contentEl;
        // The old answer is about to be replaced; settle audio and release a
        // microphone that belonged to it instead of leaving either running
        // behind the next card.
        this.audioStrip?.dispose();
        this.audioStrip = null;
        this.audioRecorder?.dispose();
        this.audioRecorder = null;
        // A card that is not revealed yet has no memory clock: the number
        // belongs to the pair (this card, this answer), not to the view.
        // Reading cards always show their full text and use the quiet reading
        // clock from the moment they appear.
        const current = this.cards[this.index];
        const isReading = current?.type === 'read';
        this.clocks.onRender(this.revealed || isReading, isReading);
        this.donePage.cancelFlash();
        // The body element is rebuilt below; any tracked link is now detached.
        this.hover.reset();
        container.empty();
        container.addClass('fakecard-review');
        // Settings -> Card display: a centred column, or the whole pane.
        container.toggleClass('is-wide', this.plugin.settings.reviewLayout === 'wide');
        // Every rating moves the session on, so the status bar follows the pane
        // from here instead of from its own timer.
        this.plugin.refreshStatusBar();

        if (this.loading) {
            container.createEl('p', { text: tt('Loading…') });
            return;
        }

        if (this.cards.length === 0) {
            // An empty queue is not an empty library: after the day's cards are
            // rated (or after pressing refresh on the finish page) there is
            // nothing left to show but the ways to keep going. A deck-scoped
            // empty queue still shows the finish page so its deck selector can
            // switch to another deck instead of dead-ending on "No cards yet".
            if (this.total === 0 && this.deckFilter === 'all') {
                container.createEl('h2', { text: tt('No cards yet') });
                container.createEl('p', { text: tt('Generate cards from a note or create one manually first.') });
                return;
            }
            this.renderDone(container);
            return;
        }

        if (this.index >= this.cards.length) {
            this.renderDone(container);
            return;
        }

        const card = this.cards[this.index];
        this.loadMixedCount(card);
        if (isReading) {
            this.clocks.ensureReadingClock(card);
            this.loadReadingScore(card);
        }

        // Toolbar: deck and progress on the left, small icon actions on the
        // right. Anything that is not about answering the card is an icon with
        // a tooltip, so the card itself stays the loudest thing on screen.
        const bar = container.createDiv({ cls: 'fakecard-review-bar' });
        const meta = bar.createDiv({ cls: 'fakecard-review-meta' });
        if (this.consolidation) {
            meta.createSpan({ cls: 'fakecard-review-mode', text: tt('Consolidation') });
        }

        const deckSelect = meta.createEl('select', { cls: 'dropdown fakecard-review-deck' });
        for (const deck of ['all', ...this.decks]) {
            const option = deckSelect.createEl('option');
            option.value = deck;
            option.textContent = deck === 'all' ? tt('All decks') : deckDisplayName(deck);
        }
        deckSelect.value = this.deckFilter;
        deckSelect.addEventListener('change', () => {
            if (this.blockWhileRecording()) {
                deckSelect.value = this.deckFilter;
                return;
            }
            this.changeDeck(deckSelect.value);
        });

        // The counter is the only number in the bar, so it carries the weight:
        // the card being reviewed is large and dark, the total sits behind it.
        if (this.quotaKnown && !this.consolidation && !this.ahead && this.newLimitToday > 0) {
            const quota = meta.createSpan({
                cls: 'fakecard-review-new-quota',
                text: ttf('New today {used}/{limit}', {
                    used: this.newSeenToday,
                    limit: this.newLimitToday,
                }),
            });
            setFakecardTooltip(quota, ttf(
                'New-card quota left: {left}. This deck has {count} new card(s).',
                { left: this.newRemaining, count: this.newAvailable },
            ));
        }
        const progress = meta.createDiv({
            cls: 'fakecard-review-progress',
            attr: { 'aria-label': ttf('Card {n} of {total}', { n: this.index + 1, total: this.cards.length }) },
        });
        progress.createSpan({
            cls: 'fakecard-review-progress-current',
            text: String(this.index + 1),
        });
        progress.createSpan({
            cls: 'fakecard-review-progress-total',
            text: `/ ${this.cards.length}`,
        });

        // These cards came from after today's queue: say so, or the interval
        // correction in `reviewSchedule` looks like a numbers bug.
        if (this.ahead) {
            meta.createSpan({ cls: 'fakecard-review-ahead', text: tt('studying ahead') });
        } else if (this.backlog > 0) {
            const badge = meta.createSpan({
                cls: 'fakecard-review-backlog',
                text: ttf('{count} more due', { count: this.backlog }),
            });
            setFakecardTooltip(badge, tt('These cards are due today; the daily limit kept them out of this session.'));
        }
        // A bury is invisible by design; the count is what keeps a card from
        // looking lost. Shown next to the backlog because both are "not now".
        if (!this.ahead && this.buried > 0) {
            const badge = meta.createSpan({
                cls: 'fakecard-review-buried',
                text: ttf('{count} buried', { count: this.buried }),
            });
            setFakecardTooltip(badge, tt('Hidden until tomorrow; the schedule is unchanged.'));
        }

        const actions = bar.createDiv({ cls: 'fakecard-review-actions' });

        // Countdown of the exam finishing first; plans with a later date still
        // show up in Settings.
        const nextPlan = nextExamPlan(this.plugin.settings.examPlans ?? []);
        if (nextPlan) {
            const days = daysLeft(nextPlan.date);
            actions.createSpan({
                cls: 'fakecard-review-time',
                text: days === 0 ? `📅 ${tt('today')}` : `📅 ${ttf('{days}d', { days })}`,
                attr: {
                    title: days === 0
                        ? ttf('{name}: exam today', { name: nextPlan.name })
                        : ttf('{name}: days until the exam', { name: nextPlan.name }),
                },
            });
        }

        const iconButton = (icon: string, title: string, onClick: (event: MouseEvent) => void): HTMLButtonElement => {
            // setTooltip only: a native `title` here would pop a second, black
            // tooltip next to the one Obsidian draws from aria-label.
            const button = actions.createEl('button', { cls: 'fakecard-review-icon' });
            setFakecardTooltip(button, title);
            setIcon(button, icon);
            button.addEventListener('click', onClick);
            return button;
        };

        // One copy control for every card and both sides, so it never competes
        // with the primary Show answer / rating buttons at the bottom.
        iconButton(
            'message-square',
            tt('Answer panel'),
            () => {
                // Copying is part of answering: do not pause the clocks.
                new CopyPanelModal(this.app, card, {
                    copyMode: this.plugin.settings.copyMode,
                    maskAllGroups: this.plugin.settings.maskAllGroups,
                    ocrText: this.plugin.ocr.get(card.id),
                }).open();
            },
        );
        if (card.type === 'image') {
            iconButton('scan-text', tt('Open the OCR text page'), () => {
                void openOcrPage(this.plugin, card);
            });
            iconButton('maximize', tt('View the picture full screen'), () => {
                new ImageLightboxModal(
                    this.app,
                    card,
                    this.revealed,
                    this.plugin.settings.maskAllGroups,
                ).open();
            });
        }
        iconButton('arrow-up-right', tt('Open the note this card came from'), () => {
            void jumpToCardSource(this.app, card);
        });
        if (this.plugin.settings.childCardsEnabled && !card.childOf) {
            // Always present, but only highlighted once the recent reviews add
            // up to the failing score: before that the click explains the
            // trade-off and waits for a confirmation.
            const childButton = iconButton(
                'git-branch',
                tt('Pause this card and study it through a simpler stand-in'),
                (event) => { void this.childCards.request(card, event); },
            );
            void this.childCards.markArmed(childButton, card);
        }
        // One door per kind of content: text opens in Obsidian's own editor,
        // while an image card's content is the picture and its masks, which only
        // the mask panel can change (the editor could just rewrite the embed).
        if (card.type === 'image') {
            iconButton('image', tt('Edit the masks on this picture'), () => {
                this.clocks.beginEditing();
                void openCardEditor(this.app, this.plugin, card, () => this.refreshCurrentCard(), () => {
                    this.clocks.endEditing();
                });
            });
        } else {
            iconButton('pencil', tt('Edit the text in the editor'), () => {
                this.clocks.beginEditing();
                void openCardEditor(this.app, this.plugin, card, () => this.refreshCurrentCard(), () => {
                    this.clocks.endEditing();
                });
            });
        }
        if (card.type === 'read') {
            iconButton('graduation-cap', tt('Promote this reading card to a regular card'), () => {
                openReadTransition({
                    plugin: this.plugin,
                    mode: 'promote',
                    card,
                    onSaved: () => { void this.reload(); },
                });
            });
        } else if (!card.childOf && !this.consolidation) {
            iconButton('book-open', tt('Downgrade this card to a reading card (mother card)'), () => {
                this.clocks.beginEditing();
                openReadTransition({
                    plugin: this.plugin,
                    mode: 'downgrade',
                    card,
                    onSaved: () => { void this.reload(); },
                    onClose: () => { this.clocks.endEditing(); },
                });
            });
        }
        if (this.revealed || card.type === 'read') {
            iconButton('notebook-pen', tt('Edit recall path and differentiation notes'), () => {
                this.clocks.beginEditing();
                void this.plugin.tempEdit.open(
                    card,
                    'studyNotes',
                    undefined,
                    undefined,
                    () => {
                        this.clocks.endEditing();
                        this.refreshCurrentCard();
                    },
                );
            });
        }
        if (!this.consolidation && !this.ahead) {
            const deferButton = actions.createEl('button', {
                cls: 'fakecard-review-icon fakecard-review-defer',
            });
            setFakecardTooltip(deferButton, tt('Defer this card or reorder today\'s queue'));
            setIcon(deferButton, 'arrow-down');
            deferButton.addEventListener('click', (event) => {
                if (this.blockWhileRecording()) return;
                const rect = deferButton.getBoundingClientRect();
                this.openDeferMenu({ x: rect.left, y: rect.bottom + 4 });
            });
        }
        void mountSimilarButton(actions, this.plugin, card);
        iconButton('log-out', this.consolidation
            ? tt('Exit consolidation without rating')
            : tt('Exit review without rating'), () => {
            new ExitReviewModal(this.app, () => {
                if (this.consolidation) this.finishConsolidation();
                else this.leaf.detach();
            }, this.consolidation).open();
        });

        // Both clocks live in the toolbar row, next to the deck filter: the
        // card area stays what it is, the card. The answer side re-renders
        // through here too, so it simply picks its own clock.
        const clockHost = meta.createDiv({ cls: 'fakecard-review-clock' });
        this.clocks.renderPill(clockHost, card, this.revealed);
        if (this.recovery) {
            const badge = meta.createSpan({ cls: 'fakecard-review-recovery', text: tt('Recovery mode') });
            setFakecardTooltip(badge, tt('Ordered for coming back after a break: cards you still remember first, the weak ones mixed in a few at a time.'));
        }

        // Recordings are explanations, so they belong to the answer side only:
        // the question side stays free of audio and of the hint it would give.
        // They never play by themselves.
        if (this.revealed || card.type === 'read') {
            this.audioStrip = renderAudioStrip(this.plugin, container, card, {
                onPlaybackChange: (playing, elapsedMs) => {
                    this.onAudioPlaybackChange(playing, elapsedMs);
                },
            });
        }

        // The card itself: left-aligned and scrolling once a long answer does
        // not fit.
        const body = container.createDiv({ cls: 'fakecard-review-body' });
        // A map brings its own scrolling: the body must not scroll under it.
        if (card.type === 'map') body.addClass('is-map');
        // Unless the map card also has study notes below it, which need their
        // own vertical room when an image inside them is zoomed.
        if (card.pathPoint?.trim() || card.differentiationPoint?.trim()) {
            body.addClass('has-study-notes');
        }
        this.hover.attach(body, card);

        if (card.type === 'read') {
            // Reading card (mother card): the whole text is on screen from the
            // start, highlights included; there is no answer side or flip.
            const readEl = body.createDiv({ cls: 'fakecard-review-front fakecard-review-reading' });
            void this.cardRenderer.render(readEl, card, false);
            this.renderStudyNotes(body, card);
            if (this.plugin.settings.audioEnabled) {
                const recordHost = container.createDiv({ cls: 'fakecard-review-record' });
                this.audioRecorder = renderAudioRecorderButton(this.plugin, recordHost, card, {
                    compact: true,
                    onChange: () => this.refreshCurrentCard(),
                    onStart: () => this.clocks.beginRecording(),
                    onStop: () => this.clocks.endRecording(),
                });
            }
            const footer = container.createDiv({ cls: 'fakecard-review-footer fakecard-reading-footer' });
            const score = this.readingScoreCache?.cardId === card.id ? this.readingScoreCache.score : 0;
            const target = this.plugin.settings.readPromoteScore;
            const archiveTarget = this.readingArchiveTarget();
            const progress = footer.createSpan({ cls: 'fakecard-reading-score' });
            progress.setText(archiveTarget > 0
                ? ttf('Reading score {score} / {target} (pause at {archive})', {
                    score: String(score),
                    target: String(target),
                    archive: String(archiveTarget),
                })
                : ttf('Reading score {score} / {target}', {
                    score: String(score),
                    target: String(target),
                }));
            setFakecardTooltip(progress, ttf(
                'Promote this reading card to a regular card once the reading score reaches {target}.',
                { target: String(target) },
            ));
            const ratings = footer.createDiv({ cls: 'fakecard-review-ratings' });
            const keys = this.ratingKeys();
            const options: Array<[Rating, string, string, string]> = [
                [Rating.Hard, tt('Not yet'), 'fakecard-hard', keys.hard],
                [Rating.Good, tt('Finished reading'), 'fakecard-good', keys.good],
                [Rating.Easy, tt('Very familiar'), 'fakecard-easy', keys.easy],
            ];
            for (const [rating, label, cls, key] of options) {
                const button = ratings.createEl('button', { cls: `fakecard-rate ${cls}` });
                button.createSpan({ cls: 'fakecard-rate-label', text: label });
                const hint = keyLabel(key);
                if (hint) button.createSpan({ cls: 'fakecard-rate-key', text: tt(hint) });
                button.addEventListener('click', () => { void this.rate(rating); });
            }
            const ready = score >= target;
            const archive = this.readingArchiveTarget();
            const finished = archive > 0 && score >= archive;
            footer.createEl('button', {
                cls: `fakecard-reading-promote${ready ? ' is-ready' : ' is-hidden'}${finished ? ' is-archive' : ''}`,
                text: finished
                    ? tt('Finished reading, archive this card?')
                    : tt('Promote to regular card'),
            }).addEventListener('click', () => this.handleReadingFooterAction(card));
            return;
        }

        if (!this.revealed) {
            // Front. Q&A and cloze fronts share the same left-aligned text
            // flow; image cards draw the picture with the first group masked.
            this.pendingClozeFocus = null;
            this.pendingImageFocus = null;
            const frontEl = body.createDiv({ cls: 'fakecard-review-front' });
            if (card.type === 'qa') frontEl.addClass('fakecard-qa-front');
            void this.cardRenderer.render(frontEl, card, false);

            // Outside the scrolling body, in the slot the rating row will
            // occupy: the button keeps its place when the card flips instead
            // of travelling up and down the pane with the question.
            const footer = container.createDiv({ cls: 'fakecard-review-footer' });
            const button = footer.createEl('button', { cls: 'fakecard-review-show' });
            button.createSpan({ text: tt('Show answer') });
            button.createSpan({ cls: 'fakecard-rate-key', text: tt('Space') });
            button.addEventListener('click', () => this.reveal());
            return;
        }

        if (card.type === 'qa') {
            // Q&A keeps both sides: question above, answer below.
            const frontEl = body.createDiv({ cls: 'fakecard-review-front fakecard-qa-front' });
            void this.cardRenderer.render(frontEl, card, false);
            const backEl = body.createDiv({ cls: 'fakecard-review-back' });
            void this.cardRenderer.render(backEl, card, true);
        } else {
            // Cloze and image cards reveal in place - the same block shows the
            // answer, there is no separate answer side.
            const bodyEl = body.createDiv({ cls: 'fakecard-review-front' });
            const clozeFocus = this.pendingClozeFocus;
            const imageFocus = this.pendingImageFocus;
            this.pendingClozeFocus = null;
            this.pendingImageFocus = null;
            const rendered = this.cardRenderer.render(bodyEl, card, true);
            if (card.type === 'cloze' && clozeFocus && clozeFocus.cardId === card.id) {
                void rendered.then(() => {
                    if (!body.isConnected || !this.revealed) return;
                    if (this.cards[this.index]?.id !== card.id) return;
                    this.focusClozeAnswer(body, clozeFocus);
                });
            } else if (card.type === 'image' && imageFocus && imageFocus.cardId === card.id) {
                void rendered.then(() => {
                    if (!body.isConnected || !this.revealed) return;
                    if (this.cards[this.index]?.id !== card.id) return;
                    this.focusImageMask(body, imageFocus);
                });
            }
        }
        this.renderStudyNotes(body, card);

        const practiceOnly = this.consolidation && this.isPracticeOnly(card);

        // Recording belongs to the answer: it is shown only once the answer is
        // on screen, and the clip is written to the card immediately. It sits
        // in the fixed row above the rating buttons, not inside the scrolling
        // body, so a long answer cannot push it out of sight.
        let recordHost: HTMLElement | null = null;
        if (this.plugin.settings.audioEnabled) {
            recordHost = container.createDiv({ cls: 'fakecard-review-record' });
            this.audioRecorder = renderAudioRecorderButton(this.plugin, recordHost, card, {
                compact: true,
                onChange: () => this.refreshCurrentCard(),
                onStart: () => this.clocks.beginRecording(),
                onStop: () => this.clocks.endRecording(),
            });
        }

        // A one-line suggestion between the card and the buttons: noticeable,
        // but it never blocks a key or a click. The record button rides on the
        // right of that same row, and gets a row of its own when no suggestion
        // is due.
        if (!practiceOnly) {
            renderRatingNudge(container, card, {
                settings: this.plugin.settings,
                revealed: this.revealed,
                answeredSeconds: this.clocks.answered,
                clockHidden: this.clocks.hidden,
                breakdown: this.clocks.budgetFor(card),
                answerSlow: this.clocks.score() > 0,
                answerSeconds: this.clocks.recallSeconds,
                answerBudget: this.clocks.recallBudgetSeconds,
                mixedMarked: this.mixedMarked,
                mixedCount: this.mixedCount,
                toggleMixed: () => {
                    this.mixedMarked = !this.mixedMarked;
                    return this.mixedMarked;
                },
                rate: (rating) => { void this.rate(rating); },
            }, recordHost ?? undefined);
        }

        if (practiceOnly) {
            const practice = container.createDiv({ cls: 'fakecard-review-practice' });
            practice.createSpan({
                text: tt('This card was reviewed in the last 24 hours; this session is practice only.'),
            });
        } else {
            // Rating buttons: one cell each, with the shortcut under the label.
            const ratings = container.createDiv({ cls: 'fakecard-review-ratings' });
            const keys = this.ratingKeys();
            const options: Array<[Rating, string, string, string]> = [
                [Rating.Again, tt('Again'), 'fakecard-again', keys.again],
                [Rating.Hard, tt('Hard'), 'fakecard-hard', keys.hard],
                [Rating.Good, tt('Good'), 'fakecard-good', keys.good],
                [Rating.Easy, tt('Easy'), 'fakecard-easy', keys.easy],
            ];
            for (const [rating, label, cls, key] of options) {
                const button = ratings.createEl('button', { cls: `fakecard-rate ${cls}` });
                button.createSpan({ cls: 'fakecard-rate-label', text: label });
                const hint = keyLabel(key);
                if (hint) button.createSpan({ cls: 'fakecard-rate-key', text: tt(hint) });
                button.addEventListener('click', () => {
                    void this.rate(rating);
                });
            }
        }

        if (this.consolidation) {
            const skipRow = container.createDiv({ cls: 'fakecard-review-skip' });
            skipRow.createEl('button', {
                cls: 'fakecard-review-skip-button',
                text: tt('Skip this card - no rating'),
            }).addEventListener('click', () => this.skipConsolidationCard());
        }
    }

    /**
     * Repaint the card on screen after it was edited elsewhere (the editor
     * split). The queue position and the side being read are left alone - a
     * card is painted, not restarted.
     *
     * Editing a map or cloze card can merge groups and remove the card on
     * screen. Drop such cards (and any other removed card) from the queue and
     * move on to the next surviving card instead of keeping the stale snapshot.
     */
    refreshCurrentCard(): void {
        const current = this.cards[this.index];
        if (!current) return;
        void this.plugin.store.list().then((all) => {
            // Another edit/refresh may already have moved the queue on.
            if (this.cards[this.index]?.id !== current.id) return;
            const live = new Map(all.map((entry) => [entry.id, entry]));
            const next = this.cards.slice(this.index + 1).find((entry) => live.has(entry.id));
            this.cards = this.cards
                .map((entry) => live.get(entry.id))
                .filter((entry): entry is CardRecord => entry !== undefined);
            const at = this.cards.findIndex((entry) => entry.id === current.id);
            if (at >= 0) {
                this.index = at;
                this.render();
                return;
            }

            // The card on screen no longer exists: show the next survivor.
            const nextAt = next ? this.cards.findIndex((entry) => entry.id === next.id) : -1;
            this.index = nextAt >= 0 ? nextAt : this.cards.length;
            if (this.index < this.cards.length) this.resetCardState();
            this.render();
        });
    }

    /** Start the card at `this.index` from its question side. */
    private resetCardState(): void {
        this.cardRenderer.flushPendingZooms();
        this.cancelPendingDefer();
        this.closeDeferMenu();
        this.revealed = false;
        this.pendingClozeFocus = null;
        this.pendingImageFocus = null;
        this.mixedMarked = false;
        this.mixedCount = null;
        this.mixedCountCardId = '';
        this.readingScoreCache = null;
        this.cardShownAt = Date.now();
    }

    /**
     * Remove the current slot from the session without rating it. Used when
     * the card was deleted by a group edit elsewhere while still on screen.
     */
    private skipRemovedCurrent(): void {
        this.cards.splice(this.index, 1);
        this.resetCardState();
        this.render();
    }

    /** Three-action defer menu: move back one (repeatable), park at tail, restore parked. */
    private openDeferMenu(pos: { x: number; y: number }): void {
        this.closeDeferMenu();
        this.deferMenuPos = pos;
        const current = this.cards[this.index];
        const steps = this.pendingDefer?.cardId === current?.id ? this.pendingDefer.steps : 0;
        const menu = new Menu();
        this.deferMenu = menu;
        menu.addItem((item) => item
            .setTitle(steps > 0
                ? ttf('Move back one card ({count} queued)', { count: steps })
                : tt('Move back one card'))
            .onClick(() => {
                if (!this.addDeferTap()) return;
                // Obsidian menus close on click; reopen at the same spot so
                // repeated clicks visibly accumulate until the quiet commit.
                window.setTimeout(() => {
                    if (this.pendingDefer && this.cards[this.index]?.id === this.pendingDefer.cardId
                        && this.deferMenuPos) {
                        this.openDeferMenu(this.deferMenuPos);
                    }
                }, 0);
            }));
        menu.addItem((item) => item
            .setTitle(tt('Move to the end of today\'s queue'))
            .onClick(() => this.moveCurrentCardToDeferred()));
        const parked = this.deferredIds.length > 0
            ? ttf('Restore deferred cards ({count})', { count: this.deferredIds.length })
            : tt('Restore deferred cards');
        menu.addItem((item) => item
            .setTitle(parked)
            .onClick(() => this.restoreDeferredCards()));
        menu.showAtPosition(pos);
    }

    private closeDeferMenu(): void {
        const menu = this.deferMenu;
        this.deferMenu = null;
        menu?.hide();
    }

    /** How many active (non-deferred) cards follow the current one. */
    private activeDeferLimit(): number {
        const deferred = new Set(this.deferredIds);
        let trailing = 0;
        for (let i = this.cards.length - 1; i > this.index && deferred.has(this.cards[i].id); i--) {
            trailing++;
        }
        return Math.max(0, this.cards.length - trailing - 1 - this.index);
    }

    /** One tap queues one step back; the screen stays put until taps pause. */
    private addDeferTap(): boolean {
        if (this.blockWhileRecording()) return false;
        const current = this.cards[this.index];
        if (!current) return false;
        const limit = this.activeDeferLimit();
        if (limit <= 0) {
            new Notice(tt('This card is already last in the active queue.'));
            return false;
        }
        const previous = this.pendingDefer?.cardId === current.id ? this.pendingDefer.steps : 0;
        if (previous >= limit) {
            new Notice(tt('This card is already last in the active queue.'));
            return true;
        }
        this.pendingDefer = { cardId: current.id, steps: Math.min(limit, previous + 1), timer: null };
        this.schedulePendingDeferCommit();
        return true;
    }

    private schedulePendingDeferCommit(): void {
        if (!this.pendingDefer) return;
        if (this.pendingDefer.timer !== null) window.clearTimeout(this.pendingDefer.timer);
        this.pendingDefer.timer = window.setTimeout(() => {
            this.commitPendingDefer();
        }, DEFER_TAP_COMMIT_MS);
    }

    private cancelPendingDefer(): void {
        if (!this.pendingDefer) return;
        if (this.pendingDefer.timer !== null) window.clearTimeout(this.pendingDefer.timer);
        this.pendingDefer = null;
    }

    private commitPendingDefer(): void {
        const pending = this.pendingDefer;
        if (!pending) return;
        this.cancelPendingDefer();
        this.closeDeferMenu();
        if (this.blockWhileRecording()) return;
        if (this.cards[this.index]?.id !== pending.cardId) {
            this.render();
            return;
        }
        if (!moveQueueItemBack(this.cards, this.index, pending.steps)) {
            this.render();
            return;
        }
        this.resetCardState();
        this.render();
    }

    /** Command entry point for parking the current card at the deferred tail. */
    moveCurrentCardToEnd(): void {
        this.moveCurrentCardToDeferred();
    }

    /**
     * Append the current card to the deferred tail, in deferral order (A, B...).
     * No rating or review log is written; FSRS and due dates stay untouched.
     */
    private moveCurrentCardToDeferred(): void {
        this.cancelPendingDefer();
        this.closeDeferMenu();
        if (this.blockWhileRecording()) return;
        const current = this.cards[this.index];
        if (!current) return;
        const deferred = new Set(this.deferredIds);
        let trailing = 0;
        for (let i = this.cards.length - 1; i > this.index && deferred.has(this.cards[i].id); i--) {
            trailing++;
        }
        if (trailing === this.cards.length - 1 - this.index) {
            new Notice(tt('This card is already last in today\'s queue.'));
            return;
        }
        this.cards.splice(this.index, 1);
        this.cards.push(current);
        this.deferredIds = this.deferredIds.filter((id) => id !== current.id);
        this.deferredIds.push(current.id);
        this.resetCardState();
        this.render();
        new Notice(tt('Moved to the end of today\'s queue. Its schedule is unchanged.'));
    }

    /** Restore all deferred cards to the front, in the order they were deferred. */
    private restoreDeferredCards(): void {
        this.cancelPendingDefer();
        this.closeDeferMenu();
        if (this.blockWhileRecording()) return;
        const deferred = new Set(this.deferredIds);
        let trailing = 0;
        for (let i = this.cards.length - 1; i > this.index && deferred.has(this.cards[i].id); i--) {
            trailing++;
        }
        if (trailing === 0) {
            new Notice(tt('No deferred cards to restore.'));
            return;
        }
        const parked = this.cards.splice(this.cards.length - trailing, trailing);
        const byId = new Map(parked.map((entry) => [entry.id, entry]));
        const ordered = this.deferredIds
            .map((id) => byId.get(id))
            .filter((entry): entry is CardRecord => entry !== undefined);
        const extras = parked.filter((entry) => !this.deferredIds.includes(entry.id));
        this.cards.splice(this.index, 0, ...ordered, ...extras);
        this.deferredIds = [];
        this.resetCardState();
        this.render();
        new Notice(ttf('Restored {count} deferred card(s) in order.', { count: ordered.length }));
    }

    /** Command: open the editor for the card currently on screen. */
    editCurrentCard(): void {
        if (this.blockWhileRecording()) return;
        const shown = this.cards[this.index];
        if (!shown) {
            new Notice(tt('No card on screen.'));
            return;
        }
        void (async () => {
            const live = (await this.plugin.store.list()).find((entry) => entry.id === shown.id);
            if (this.cards[this.index]?.id !== shown.id) return;
            if (!live) {
                this.skipRemovedCurrent();
                new Notice(tt('This card was removed or merged and is no longer in the deck.'));
                return;
            }
            this.cards[this.index] = live;
            await openCardEditor(this.app, this.plugin, live, () => this.refreshCurrentCard());
        })();
    }

    /** Pauses the answer clock while clips play and charges the listened time. */
    private onAudioPlaybackChange(playing: boolean, elapsedMs: number): void {
        if (playing) {
            this.clocks.beginPlayback();
        } else {
            this.clocks.endPlayback(elapsedMs / 1000);
        }
    }

    /** True (and warns) when a rating would pull the card out from under a
     *  running recording. */
    private blockWhileRecording(): boolean {
        if (!this.audioRecorder?.isRecording()) return false;
        new Notice(tt('Stop the recording first.'));
        return true;
    }

    private async rate(rating: Rating): Promise<void> {
        this.cancelPendingDefer();
        this.closeDeferMenu();
        const shown = this.cards[this.index];
        if (!shown || this.blockWhileRecording()) return;
        // The queue holds snapshots. A map/cloze group edit may have changed or
        // removed this card since it was shown; rate the stored card so a stale
        // snapshot can neither miss the edit nor recreate a removed group card.
        const live = (await this.plugin.store.list()).find((entry) => entry.id === shown.id);
        if (this.cards[this.index]?.id !== shown.id) return;
        if (!live) {
            this.skipRemovedCurrent();
            new Notice(tt('This card was removed or merged and is no longer in the deck.'));
            return;
        }
        this.cards[this.index] = live;
        const card = live;
        if (this.consolidation && this.isPracticeOnly(card)) {
            new Notice(tt('This card was reviewed in the last 24 hours; this session is practice only.'));
            return;
        }
        const checkChildOffer = rating <= Rating.Hard
            && !card.childOf
            && !this.consolidation
            && !this.ahead
            && this.plugin.settings.childCardsEnabled;
        const childScoreBefore = checkChildOffer ? await this.childCards.score(card) : 0;
        // A rating ends the card: stop a clip that is still playing and let its
        // final listening time reach the answer budget before scoring.
        if (this.audioStrip?.isPlaying()) {
            this.audioStrip.dispose();
            this.audioStrip = null;
        }

        // Snapshot before anything mutates, so Ctrl+Z can put it back.
        const entry: UndoEntry = {
            cardId: card.id,
            index: this.index,
            snapshots: [{ id: card.id, json: JSON.stringify(card) }],
        };

        const scheduler = fsrs();
        const fsrsCard: FsrsCard = card.fsrs ?? createEmptyCard();
        const now = new Date();
        let scheduling = scheduler.next(fsrsCard, now, rating as Grade);
        // With custom steps on, the step list owns New/Learning/Relearning
        // cards; the day-level corrections below are not for minute intervals.
        const stepped = this.plugin.settings.learningStepsEnabled
            ? applyLearningStep(
                card,
                rating,
                now,
                parseSteps(this.plugin.settings.learningSteps) ?? [],
                parseSteps(this.plugin.settings.relearningSteps) ?? [],
            )
            : null;
        if (stepped) {
            scheduling = { ...scheduling, card: stepped.card };
        } else {
            shortenEarlyInterval(
                card.fsrs,
                scheduling.card,
                now,
                rating,
                this.plugin.settings.scaleEarlyReviews,
            );
            capOverdueInterval(
                fsrsCard,
                scheduling.card,
                now,
                rating,
                this.plugin.settings.gapIntervalCap,
            );
        }

        const wasNew = !card.fsrs;
        entry.wasNew = wasNew;
        card.fsrs = scheduling.card;
        if (stepped?.lstep !== undefined) card.lstep = stepped.lstep;
        else delete card.lstep;
        card.reviews = (card.reviews ?? 0) + 1;
        if (rating >= Rating.Good) card.correct = (card.correct ?? 0) + 1;
        card.updated = new Date().toISOString();
        if (!await this.plugin.store.save(card)) {
            // The store already showed the reason. Put the card back where it
            // was and stay on it: advancing without a saved review would log a
            // rating the disk never received.
            const snapshot = JSON.parse(entry.snapshots[0].json) as CardRecord;
            this.cards[this.index] = snapshot;
            this.render();
            return;
        }
        // Overtime only counts on a failing rating: a Good or Easy that ran long
        // is usually distraction, not a missing memory, and must not keep the
        // failing run alive. One step past the budget is worth
        // `answerTimeSlowPoints` Hard points (0.5 by default).
        const slowPoints = card.type === 'read' ? 0 : (rating <= Rating.Hard ? this.clocks.score() : 0);
        await this.plugin.reviews.append({
            cardId: card.id,
            deck: card.deck,
            at: card.updated,
            rating,
            wasNew,
            durationMs: this.cardShownAt > 0 ? Date.now() - this.cardShownAt : undefined,
            slowPoints: slowPoints || undefined,
            mixed: this.mixedMarked || undefined,
            // Rated before its due date: practice, not today's quota.
            ahead: new Date(fsrsCard.due).getTime() > now.getTime() || undefined,
        });
        entry.reviewLog = { cardId: card.id, at: card.updated };
        if (wasNew && this.quotaKnown) {
            this.newSeenToday++;
            this.newRemaining = Math.max(0, this.newLimitToday - this.newSeenToday);
            // The card just left the unseen pool; without this the finish page
            // keeps offering "Add new cards" for cards already studied (and
            // can let a larger count be entered than actually exists).
            this.newAvailable = Math.max(0, this.newAvailable - 1);
        }
        this.mixedMarked = false;
        this.mixedCount = null;
        this.mixedCountCardId = '';

        if (card.childOf) {
            const parent = await this.childCards.checkChild(card);
            if (parent) entry.snapshots.push(parent);
        }

        this.undoStack.push(entry);

        // Offer the child card while the miss is still fresh, and stay on this
        // card until the prompt is resolved. Cancel/no child advances; creating
        // a child pauses the parent and reloads the queue instead.
        if (checkChildOffer) {
            const prompted = await this.childCards.offerAfterRating(card, childScoreBefore, (created) => {
                if (!created) this.advanceAfterRating();
            });
            if (prompted) return;
        }

        // One consolidation card is enough per visit: return to the stats page
        // so the next choice can be made there without overwriting a normal
        // review session.
        if (this.consolidation) {
            this.finishConsolidation();
            return;
        }

        this.advanceAfterRating();
    }

    /** Move past the just-rated card, starting the next card fresh. */
    private advanceAfterRating(): void {
        this.index++;
        this.revealed = false;
        this.cardShownAt = Date.now();
        this.render();
    }

    /** Close this consolidation tab and reveal the refreshed stats page. */
    private finishConsolidation(): void {
        const leaf = this.leaf;
        void this.plugin.openStats().finally(() => leaf.detach());
    }

    /**
     * Take back the last rating: the card returns to the screen with its old
     * schedule, and the review-log entry is removed so the daily limits and the
     * stats do not count a rating that no longer happened.
     */
    private async undo(): Promise<void> {
        if (this.blockWhileRecording()) return;
        const entry = this.undoStack.pop();
        if (!entry) {
            new Notice(tt('Nothing to undo.'));
            return;
        }

        const existing = new Set((await this.plugin.store.list()).map((card) => card.id));
        for (const snapshot of entry.snapshots) {
            const record = JSON.parse(snapshot.json) as CardRecord;
            // Undo puts a rating back, not a card a later group edit removed.
            if (!existing.has(record.id)) continue;
            const at = this.cards.findIndex((card) => card.id === record.id);
            if (at >= 0) this.cards[at] = record;
            await this.plugin.store.save(record);
        }

        if (entry.reviewLog) {
            await this.plugin.reviews.remove(entry.reviewLog.cardId, entry.reviewLog.at);
        }
        if (entry.wasNew && this.quotaKnown) {
            this.newSeenToday = Math.max(0, this.newSeenToday - 1);
            this.newRemaining = Math.max(0, this.newLimitToday - this.newSeenToday);
            this.newAvailable++;
        }

        // By id, not by the old index: a deck filter or a reload may have
        // rebuilt this.cards since the rating, and the same slot now holds a
        // different card.
        const at = this.cards.findIndex((card) => card.id === entry.cardId);
        this.index = at >= 0
            ? at
            : Math.min(entry.index, Math.max(0, this.cards.length - 1));
        // Back to the question, not the answer: the point of undoing a rating
        // is to read the card again and rate it differently.
        this.revealed = false;
        this.cardShownAt = Date.now();
        this.clocks.clearHint();
        this.render();
        new Notice(tt('Rating undone.'));
    }

    /** Practice-only when this card already received a rated review recently. */
    private isPracticeOnly(card: CardRecord): boolean {
        const last = card.fsrs?.last_review;
        if (!last) return false;
        const at = last instanceof Date ? last.getTime() : new Date(last).getTime();
        return Number.isFinite(at) && Date.now() - at < CONSOLIDATION_COOLDOWN_MS;
    }

    /** Leave a consolidation card without writing a review or touching FSRS. */
    private skipConsolidationCard(): void {
        if (!this.consolidation || this.cards.length === 0) return;
        this.mixedMarked = false;
        this.finishConsolidation();
    }

    /** Ratings use the configured shortcuts; digits work on the numpad too. */
    private ratingKeys(): RatingKeys {
        const settings = this.plugin.settings;
        return {
            again: settings.ratingKeyAgain,
            hard: settings.ratingKeyHard,
            good: settings.ratingKeyGood,
            easy: settings.ratingKeyEasy,
        };
    }

    /** Answer-side notes: closed until clicked, so they cannot spoil recall. */
    private renderStudyNotes(host: HTMLElement, card: CardRecord): void {
        renderStudyNotes(host, card, (content, text, key) => {
            this.cardRenderer.renderSupplementary(content, card, text, key);
        }, (details) => this.revealStudyNote(details));
    }

    /**
     * A study note near the bottom of a long answer opens below the fold, so
     * pull the scrolling body down with it. Short notes scroll just enough to
     * show their bottom edge; notes taller than the body bring their summary
     * back to the top so reading starts at the beginning.
     */
    private revealStudyNote(details: HTMLDetailsElement): void {
        window.requestAnimationFrame(() => {
            if (!details.isConnected || !details.open) return;
            const body = details.closest<HTMLElement>('.fakecard-review-body');
            if (!body || body.scrollHeight <= body.clientHeight) return;

            const view = body.getBoundingClientRect();
            const note = details.getBoundingClientRect();
            const margin = 16;
            const shortNote = note.height <= view.height - margin * 2;
            const delta = shortNote
                ? note.bottom - (view.bottom - margin)
                : note.top - (view.top + margin);
            // Only scroll down to reveal the opened text; never pull the view
            // back up when the note is already visible.
            if (delta <= 1) return;

            const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            body.scrollTo({
                top: body.scrollTop + delta,
                behavior: reduceMotion ? 'auto' : 'smooth',
            });
        });
    }

    private onKeyDown(event: KeyboardEvent): void {
        if (this.app.workspace.getActiveViewOfType(ReviewView) !== this) return;
        const isRevealKey = isSpaceOrEnter(event);
        // Remember a reveal keydown even when it belongs to a dialog or input.
        // Confirming a dialog with Enter closes it and rebuilds the queue; the
        // paired keyup must not fall through to the unpaired-keyup fallback and
        // reveal the first card of the new queue.
        if (isRevealKey) this.revealKeyDownHandled = true;
        // A visible card is still usable even if a queue refresh is in flight.
        if (this.cards.length === 0 || this.index >= this.cards.length || this.loading) return;
        if (activeDocument.querySelector('.modal-container')) return;

        // Typing in the deck name field or an edit panel must not rate cards.
        const target = event.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
        if (event.altKey) return;

        const mod = event.ctrlKey || event.metaKey;
        if (mod) {
            if (!event.shiftKey && event.key.toLowerCase() === 'z') {
                event.preventDefault();
                void this.undo();
            }
            return;
        }

        if (!this.revealed) {
            // Reading cards have no answer side: Space confirms "Finished
            // reading" and the three status keys rate directly.
            if (this.cards[this.index]?.type === 'read') {
                if (isRevealKey) {
                    event.preventDefault();
                    void this.rate(Rating.Good);
                    return;
                }
                const readKeys = this.ratingKeys();
                const bindings: Array<[Rating, string]> = [
                    [Rating.Hard, readKeys.hard],
                    [Rating.Good, readKeys.good],
                    [Rating.Easy, readKeys.easy],
                ];
                for (const [rating, key] of bindings) {
                    if (!matchesKey(event, key)) continue;
                    event.preventDefault();
                    void this.rate(rating);
                    return;
                }
                return;
            }
            // Space reveals the answer first; the rating keys stay quiet until
            // the answer is on screen.
            if (isRevealKey) {
                event.preventDefault();
                this.reveal();
            }
            return;
        }

        if (this.consolidation && this.isPracticeOnly(this.cards[this.index])) return;

        const keys = this.ratingKeys();
        const bindings: Array<[Rating, string]> = [
            [Rating.Again, keys.again],
            [Rating.Hard, keys.hard],
            [Rating.Good, keys.good],
            [Rating.Easy, keys.easy],
        ];
        for (const [rating, key] of bindings) {
            if (!matchesKey(event, key)) continue;
            event.preventDefault();
            void this.rate(rating);
            return;
        }
    }

    private onKeyUp(event: KeyboardEvent): void {
        if (this.app.workspace.getActiveViewOfType(ReviewView) !== this) return;
        const isRevealKey = isSpaceOrEnter(event);
        // Consume the paired keyup even if the keydown revealed the card, or if
        // Space was the rating key that moved to the next card. Only an
        // unpaired keyup is the IME fallback.
        if (isRevealKey) {
            const handled = this.revealKeyDownHandled;
            this.revealKeyDownHandled = false;
            if (handled) return;
        }
        if (this.cards.length === 0 || this.index >= this.cards.length || this.revealed || this.loading) return;
        if (this.cards[this.index]?.type === 'read') return;
        if (activeDocument.querySelector('.modal-container')) return;
        const target = event.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (isRevealKey) {
            event.preventDefault();
            this.reveal();
        }
    }

    private reveal(): void {
        if (this.revealed) return;
        const card = this.cards[this.index];
        if (!card || this.loading) return;
        // Freeze the answering time for the fast/slow nudge, then start the
        // answer-side clock: memorising starts with the answer.
        this.clocks.freezeAnswered();
        this.clocks.startOnReveal(card);
        this.pendingClozeFocus = card.type === 'cloze' ? this.clozeFocusOnFront(card) : null;
        this.pendingImageFocus = card.type === 'image' ? this.imageFocusOnFront(card) : null;
        this.revealed = true;
        this.render();
    }

    /**
     * Remember which hole of the asked group the reader was looking at on the
     * front. Long cards can have the same group in several places; keeping the
     * closest one lets the answer side scroll to the same place instead of the
     * beginning of the card.
     */
    private clozeFocusOnFront(card: CardRecord): ({ cardId: string } & ClozeRevealFocus) | null {
        if (!card.clozeText) return null;
        const group = card.clozeGroup ?? clozeGroups(card.clozeText)[0];
        if (group === undefined) return null;
        const body = this.contentEl.querySelector<HTMLElement>('.fakecard-review-body');
        if (!body) return { cardId: card.id, group, index: 0 };
        const holes = Array.from(body.querySelectorAll<HTMLElement>(
            `.fakecard-cloze-mask[data-cloze-group="${group}"]`,
        ));
        const bodyRect = body.getBoundingClientRect();
        const viewCenter = bodyRect.top + bodyRect.height / 2;
        const holeCenters = holes.map((hole) => {
            const rect = hole.getBoundingClientRect();
            return rect.top + rect.height / 2;
        });
        return { cardId: card.id, group, index: nearestRevealIndex(holeCenters, viewCenter) };
    }

    /** Bring the asked group's answer into view after the answer side renders. */
    private focusClozeAnswer(
        body: HTMLElement,
        focus: { cardId: string } & ClozeRevealFocus,
    ): void {
        if (body.scrollHeight <= body.clientHeight) return;
        const answers = Array.from(body.querySelectorAll<HTMLElement>(
            `.fakecard-cloze-answer[data-cloze-group="${focus.group}"]`,
        ));
        const target = answers[Math.min(focus.index, answers.length - 1)]
            ?? body.querySelector<HTMLElement>(`[data-cloze-group="${focus.group}"]`);
        if (!target) return;
        const targetRect = target.getBoundingClientRect();
        if (targetRect.width === 0 && targetRect.height === 0) return;
        const bodyRect = body.getBoundingClientRect();
        body.scrollTop = revealScrollOffset({
            targetStart: targetRect.top,
            targetEnd: targetRect.bottom,
            viewStart: bodyRect.top,
            viewEnd: bodyRect.top + body.clientHeight,
            scroll: body.scrollTop,
            maxScroll: body.scrollHeight - body.clientHeight,
        });
    }

    /**
     * Remember which mask of the asked image group the reader was looking at
     * on the front, so zoomed pictures can bring that same mask into view.
     */
    private imageFocusOnFront(card: CardRecord): { cardId: string; index: number } | null {
        if (!card.image) return null;
        const body = this.contentEl.querySelector<HTMLElement>('.fakecard-review-body');
        if (!body) return { cardId: card.id, index: 0 };
        const masks = Array.from(body.querySelectorAll<HTMLElement>('.fakecard-image-mask.is-current'));
        if (masks.length === 0) return { cardId: card.id, index: 0 };
        const bodyRect = body.getBoundingClientRect();
        const viewX = bodyRect.left + body.clientWidth / 2;
        const viewY = bodyRect.top + body.clientHeight / 2;
        const points = masks.map((mask) => {
            const rect = mask.getBoundingClientRect();
            return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        });
        return { cardId: card.id, index: nearestRevealPoint(points, viewX, viewY) };
    }

    /** Bring the asked image mask group's answer area into view on reveal. */
    private focusImageMask(body: HTMLElement, focus: { cardId: string; index: number }): void {
        if (body.scrollHeight <= body.clientHeight && body.scrollWidth <= body.clientWidth) return;
        const masks = Array.from(body.querySelectorAll<HTMLElement>('.fakecard-image-mask.is-current'));
        if (masks.length === 0) return;
        const target = masks[Math.min(focus.index, masks.length - 1)];
        const targetRect = target.getBoundingClientRect();
        if (targetRect.width === 0 && targetRect.height === 0) return;
        const bodyRect = body.getBoundingClientRect();
        const viewLeft = bodyRect.left;
        const viewTop = bodyRect.top;
        body.scrollTop = revealScrollOffset({
            targetStart: targetRect.top,
            targetEnd: targetRect.bottom,
            viewStart: viewTop,
            viewEnd: viewTop + body.clientHeight,
            scroll: body.scrollTop,
            maxScroll: body.scrollHeight - body.clientHeight,
        });
        body.scrollLeft = revealScrollOffset({
            targetStart: targetRect.left,
            targetEnd: targetRect.right,
            viewStart: viewLeft,
            viewEnd: viewLeft + body.clientWidth,
            scroll: body.scrollLeft,
            maxScroll: body.scrollWidth - body.clientWidth,
        });
    }

    /** The finish page's state: the page itself lives in `reviewDone`. */
    private renderDone(container: HTMLElement): void {
        this.donePage.render(container, {
            deck: this.deckFilter,
            decks: this.decks,
            emptyQueue: this.cards.length === 0,
            total: this.total,
            backlog: this.backlog,
            buried: this.buried,
            newSeen: this.quotaKnown ? this.newSeenToday : 0,
            newLimit: this.quotaKnown ? this.newLimitToday : 0,
            newRemaining: this.quotaKnown ? this.newRemaining : 0,
            newAvailable: this.quotaKnown ? this.newAvailable : 0,
            newPaused: this.quotaKnown && this.newPaused,
        });
    }

    /** Switch the deck filter and rebuild the queue for the new deck. */
    private changeDeck(deck: string): boolean {
        if (this.blockWhileRecording()) return false;
        if (deck === this.deckFilter) return true;
        this.deckFilter = deck;
        this.donePage.clearReceipt();
        void this.reload();
        return true;
    }

    /**
     * Study an explicit set of cards (the stats page's hardest list) instead of
     * today's queue. Only these cards appear; rating one schedules it as usual,
     * with the early correction if it was not due yet.
     */
    startExtra(cards: CardRecord[], consolidation = false): void {
        const list = cards.filter((card) => !card.suspended && !card.graduated);
        if (list.length === 0) {
            new Notice(tt('No card to study ahead.'));
            return;
        }
        this.cards = list;
        this.deferredIds = [];
        this.cancelPendingDefer();
        this.index = 0;
        this.revealed = false;
        this.pendingClozeFocus = null;
        this.pendingImageFocus = null;
        this.ahead = false;
        this.consolidation = consolidation;
        this.quotaKnown = false;
        this.mixedMarked = false;
        this.loading = false;
        this.cardShownAt = Date.now();
        this.render();
    }

    /**
     * Borrow a few cards from the future: not due yet, hardest first, and
     * reviewed with the early-interval correction (see `reviewSchedule`).
     */
    private async startAhead(): Promise<void> {
        if (!this.plugin.settings.scaleEarlyReviews) {
            new Notice(tt('Study ahead is off: turn on interval scaling in Settings to use it.'));
            return;
        }
        const all = await this.plugin.store.list();
        const now = Date.now();
        const misses = (card: CardRecord): number => (card.reviews ?? 0) - (card.correct ?? 0);
        const byEarliest = this.plugin.settings.aheadOrder === 'earliest';
        const pool = all
            .filter((card) => !card.suspended && !card.graduated)
            .filter((card) => this.deckFilter === 'all' || card.deck === this.deckFilter)
            .filter((card) => card.fsrs
                && card.fsrs.state === State.Review
                && new Date(card.fsrs.due).getTime() > now)
            .sort((a, b) => (byEarliest
                // Borrow from the future in order: the card that would have come
                // up soonest is the one that suffers least from a few days early.
                ? new Date(a.fsrs!.due).getTime() - new Date(b.fsrs!.due).getTime()
                : misses(b) - misses(a) || (b.fsrs?.difficulty ?? 0) - (a.fsrs?.difficulty ?? 0)))
            .slice(0, Math.max(1, this.plugin.settings.aheadBatch));

        if (pool.length === 0) {
            new Notice(tt('No card to study ahead.'));
            return;
        }

        this.cards = pool;
        this.deferredIds = [];
        this.cancelPendingDefer();
        this.index = 0;
        this.revealed = false;
        this.ahead = true;
        this.consolidation = false;
        this.quotaKnown = false;
        this.mixedMarked = false;
        this.cardShownAt = Date.now();
        this.render();
    }

    async onClose(): Promise<void> {
        this.cancelPendingDefer();
        this.closeDeferMenu();
        this.audioStrip?.dispose();
        this.audioStrip = null;
        this.audioRecorder?.dispose();
        this.audioRecorder = null;
        if (this.blurPauseTimer !== null) {
            window.clearTimeout(this.blurPauseTimer);
            this.blurPauseTimer = null;
        }
        this.clocks.clearHint();
        this.donePage.cancelFlash();
        this.hover.reset();
        this.cardRenderer.close();
        this.contentEl.empty();
    }
}

/** Confirm leaving without rating the current card. */
class ExitReviewModal extends Modal {
    constructor(
        app: App,
        private onExit: () => void,
        private consolidation = false,
    ) {
        super(app);
    }

    onOpen(): void {
        this.titleEl.setText(this.consolidation ? tt('Exit consolidation?') : tt('Exit review?'));
        this.contentEl.createEl('p', {
            text: this.consolidation
                ? tt('The current card has not been rated. Exiting will not write a consolidation record or change its schedule.')
                : tt('The current card has not been rated. Exiting will not write a review or change its schedule.'),
        });
        const buttons = this.contentEl.createDiv({ cls: 'modal-button-container' });
        buttons.createEl('button', {
            text: this.consolidation ? tt('Keep consolidating') : tt('Keep reviewing'),
        }).addEventListener('click', () => this.close());
        buttons.createEl('button', {
            cls: 'mod-warning',
            text: tt('Exit without rating'),
        }).addEventListener('click', () => {
            this.close();
            this.onExit();
        });
    }
}
