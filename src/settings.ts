import { App, Notice, PluginSettingTab, Setting, TFile, TFolder, normalizePath } from 'obsidian';
import type { SettingDefinitionGroup, SettingDefinitionItem } from 'obsidian';
import type FakeCardPlugin from '../main';
import { copyText } from './clipboard';
import { ConfirmDialog } from './confirm';
import type { CopyMode } from './gradingCopy';
import { GRADING_TEMPLATE } from './gradingTemplate';
import { openDeckManagerModal } from './deckPrompt';
import { deckDisplayName } from './decks';

import {
    DEFAULT_ANSWER_SECONDS,
    DEFAULT_FIRST_PASS_SECONDS,
    DEFAULT_HISTORY_WEIGHT,
    DEFAULT_IMAGE_CHARS,
    DEFAULT_MEMORY_WEIGHT,
    DEFAULT_RECALL_PASSES,
    DEFAULT_SECONDS_PER_CHUNK,
    DEFAULT_SLOW_POINTS,
    DEFAULT_SLOW_STEP,
} from './answerTime';
import {
    buildExamPlan as buildExamPlanImpl,
    clampDays,
    clampRatio,
    createExamPlan,
    dateFromDays,
    daysLeft,
    estimateExamPlan,
    EXAM_PLAN_MAX_DAYS,
    EXAM_PLAN_MIN_DAYS,
    EXAM_PLAN_RATIO_STEP,
    ExamPlanConfig,
} from './examPlan';
import { t, tf, ttf } from './i18n';
import { parseSteps } from './learningSteps';
import { DEFAULT_LIBRARY_FOLDER } from './store';
import { DEFAULT_DAY_START_HOUR } from './studyDay';

/** Optional daily caps for one deck; missing fields inherit the global setting. */
export interface DeckDailyLimit {
    newCardsPerDay?: number;
    maxReviewsPerDay?: number;
}

/** A query + deck pair the user saved from the Browse toolbar. */
export interface SavedSearch {
    id: string;
    name: string;
    query: string;
    deck: string;
}

export interface FakeCardSettings {
    // --- Library -----------------------------------------------------------
    libraryFolder: string;
    /** Deck new cards go to unless the panel says otherwise. */
    defaultDeck: string;
    /** Stored Browse filters, shown in the toolbar. */
    savedSearches: SavedSearch[];

    // --- Card creation -----------------------------------------------------
    /** A heading containing this symbol is a Q&A card marker. */
    markerSymbol: string;
    /** Alt+click an image in the editor opens the occlusion panel. */
    altClickOcclusion: boolean;
    /** Child cards: a paused parent is studied through easier stand-ins. */
    childCardsEnabled: boolean;
    /** Consecutive Good or Easy ratings a child needs before it graduates. */
    childGoodStreak: number;
    /** Failing score that shows the "build a child card" hint. */
    childHardStreak: number;
    /** Points an Again rating adds to that failing score (Hard always adds 1). */
    childAgainScore: number;
    /** Reading score needed before a reading card offers promotion. */
    readPromoteScore: number;
    /** Higher score at which the footer prompt offers to pause (archive) the reading card; 0 disables it. */
    readArchiveScore: number;

    // --- Review ------------------------------------------------------------
    newCardsPerDay: number;
    maxReviewsPerDay: number;
    /** Local hour (0-23) when the next study day begins; default 4 AM. */
    dayStartHour: number;
    /** Per-deck overrides; an omitted field uses the global limit above. */
    deckDailyLimits: Record<string, DeckDailyLimit>;
    /** How many not-yet-due cards one "study ahead" batch pulls. */
    aheadBatch: number;
    /** Hard-card pool size for one consolidation pass; 0 means all hard cards. */
    consolidationLimit: number;
    /** Which not-yet-due cards come first in a batch. */
    aheadOrder: 'hardest' | 'earliest';
    /** Minimum content similarity (%) to offer the similar-cards button. */
    similarCardThreshold: number;
    /** Similarity (%) at or above which the similar-cards button turns red. */
    similarCardRedThreshold: number;
    /** Score Q&A vs Q&A as A * frontWeight + B * (100 - frontWeight). */
    similarCardWeightedQa: boolean;
    /** Question weight (%) when weighted Q&A matching is enabled. */
    similarCardFrontWeight: number;
    /**
     * Hold new cards while due cards already exceed the daily limit: a backlog
     * means the day is full, and new cards only add tomorrow's work.
     */
    pauseNewWhenBacklogged: boolean;
    /**
     * Scale the interval when a card is rated before its due date. Turning this
     * off also disables "study ahead" - borrowing cards from the future without
     * the correction would push their intervals further out than earned.
     */
    scaleEarlyReviews: boolean;
    /** Show the 📇 badge next to blocks that produced cards. */
    showCardBadge: boolean;
    /** Show the suggested answer time in review. */
    answerTimeHint: boolean;
    /** Pause the clocks while the whole Obsidian window is out of focus. */
    pauseTimerOnBlur: boolean;
    /** Base seconds in the answer-time estimate (reading time is added). */
    answerTimeBase: number;
    /** Extra seconds per 40 characters of answer (0 ignores length). */
    answerTimeSecondsPerChunk: number;
    /** How many full recalls count as knowing the card (1..5). */
    answerTimePasses: number;
    /**
     * Base seconds for the first pass, before its reading time is added: the
     * pass that has to build the structure to follow.
     */
    answerTimeFirstPass: number;
    /** Answering speed: how much difficulty moves one pass, in percent. */
    answerTimeHistoryWeight: number;
    /** Recall: how much difficulty moves the whole budget, in percent. */
    answerTimeMemoryWeight: number;
    /** Characters a fully masked picture counts as, for occlusion cards. */
    answerTimeImageChars: number;
    /** Extra multiples of the budget that make one slow step (0.5 = 1.5x, 2x). */
    answerTimeSlowStep: number;
    /** Failing points a slow step adds; 0 turns the scoring off. */
    answerTimeSlowPoints: number;

    // --- Rating nudges (the middle-way problem) ----------------------------
    /**
     * When a card is recalled much faster or much slower than its answering
     * budget, offer a one-click rating change instead of leaving the user
     * parked on Good/Hard.
     */
    antiMiddleNudges: boolean;

    // --- After a break -----------------------------------------------------
    /** After a long gap, order the queue from freshest memory to weakest. */
    recoveryMode: boolean;
    /**
     * A card reviewed long after its due date gets its next interval capped:
     * one late success should not push it out for months.
     */
    gapIntervalCap: boolean;
    /** Size today's queue from yesterday's success rate. */
    adaptiveDailyLoad: boolean;

    /** Rating shortcuts: a character, "Space", or empty for none. */
    ratingKeyAgain: string;
    ratingKeyHard: string;
    ratingKeyGood: string;
    ratingKeyEasy: string;

    // --- Optional features -------------------------------------------------
    /** Simple copy puts only the card ID in the copy panel; full puts the question. */
    copyMode: CopyMode;
    /** Attach recordings to cards; review shows a player strip. */
    audioEnabled: boolean;
    /**
     * Percentage of the answer budget removed as soon as a review answer
     * starts playing a recording. Each second played also removes a second.
     */
    audioAssistPenalty: number;
    /** Anki-style learning steps instead of FSRS's built-in short-term ones. */
    learningStepsEnabled: boolean;
    /** Step list for new cards, e.g. "1m 10m". */
    learningSteps: string;
    /** Step list after a lapse, e.g. "10m". */
    relearningSteps: string;

    // --- Card display ------------------------------------------------------
    /**
     * Review layout: a centred column (default) or the full width of the pane
     * with the text starting at the left edge.
     */
    reviewLayout: 'center' | 'wide';
    /**
     * Front side: hide EVERY group of a cloze/image card, not just the group
     * this card asks. Answer side always reveals everything.
     */
    maskAllGroups: boolean;
    /**
     * A mind-map node that is masked as a whole also hides its children. Off
     * leaves the branch structure visible, so only that node's text is asked.
     */
    mapMaskSubtree: boolean;

    // --- Exam --------------------------------------------------------------
    /** Exam plans; each one has its own countdown, decks and share. */
    examPlans: ExamPlanConfig[];
    /** Legacy single-plan fields, migrated into examPlans on load. */
    examDate: string;
    examDecks: string;
    examPlanRatio: number;

    // --- Update notice -----------------------------------------------------
    /** Version this plugin last ran as, so "what is new" is shown once. */
    lastSeenVersion: string;

    // --- Temporary daily boosts (internal) ---------------------------------
    /** Study-day key the two boost maps below were granted for. */
    dailyBoostDay: string;
    /** Extra due reviews allowed today, keyed by deck filter. */
    dailyReviewBoosts: Record<string, number>;
    /** Extra new cards allowed today, keyed by deck filter. */
    dailyNewBoosts: Record<string, number>;

    /** Legacy switches, kept so old data still loads. Not read any more. */
    showOtherClozeGroups?: boolean;
    showOtherImageGroups?: boolean;
    /** Legacy AI block from an early version. Not read any more. */
    ai?: unknown;
}

export const DEFAULT_SETTINGS: FakeCardSettings = {
    libraryFolder: DEFAULT_LIBRARY_FOLDER,
    defaultDeck: 'default',
    savedSearches: [],

    markerSymbol: '*',
    altClickOcclusion: true,
    childCardsEnabled: true,
    childGoodStreak: 2,
    childHardStreak: 4,
    childAgainScore: 2,
    readPromoteScore: 3,
    readArchiveScore: 10,

    newCardsPerDay: 20,
    maxReviewsPerDay: 200,
    dayStartHour: DEFAULT_DAY_START_HOUR,
    deckDailyLimits: {},
    aheadBatch: 10,
    consolidationLimit: 20,
    aheadOrder: 'hardest',
    similarCardThreshold: 70,
    similarCardRedThreshold: 90,
    similarCardWeightedQa: false,
    similarCardFrontWeight: 75,
    pauseNewWhenBacklogged: true,
    scaleEarlyReviews: true,
    showCardBadge: true,
    answerTimeHint: true,
    pauseTimerOnBlur: true,
    // Base, chunk and image values are the ones the True Recall install this
    // plugin was ported from uses; passes and the first-pass allowance are what
    // makes the budget cover a full recall instead of one quick answer.
    answerTimeBase: DEFAULT_ANSWER_SECONDS,
    answerTimeSecondsPerChunk: DEFAULT_SECONDS_PER_CHUNK,
    answerTimePasses: DEFAULT_RECALL_PASSES,
    answerTimeFirstPass: DEFAULT_FIRST_PASS_SECONDS,
    answerTimeHistoryWeight: DEFAULT_HISTORY_WEIGHT,
    answerTimeMemoryWeight: DEFAULT_MEMORY_WEIGHT,
    answerTimeImageChars: DEFAULT_IMAGE_CHARS,
    answerTimeSlowStep: DEFAULT_SLOW_STEP,
    answerTimeSlowPoints: DEFAULT_SLOW_POINTS,
    antiMiddleNudges: false,
    recoveryMode: false,
    gapIntervalCap: false,
    adaptiveDailyLoad: false,
    // Anki's layout: 1-2-3 along the top row, Space on Good. Digits work on
    // the numpad too.
    ratingKeyAgain: '1',
    ratingKeyHard: '2',
    ratingKeyGood: 'Space',
    ratingKeyEasy: '3',

    copyMode: 'id',
    audioEnabled: false,
    audioAssistPenalty: 30,
    learningStepsEnabled: false,
    learningSteps: '1m 10m',
    relearningSteps: '10m',

    reviewLayout: 'center',
    maskAllGroups: true,
    mapMaskSubtree: true,

    examPlans: [],
    examDate: '',
    examDecks: '',
    examPlanRatio: 100,

    lastSeenVersion: '',

    dailyBoostDay: '',
    dailyReviewBoosts: {},
    dailyNewBoosts: {},
};

/**
 * Numeric settings are kept inside the range the slider or field advertises,
 * whatever gets typed. A missing `max` means "no upper bound".
 */
const NUMBER_LIMITS: Record<string, { min: number; max?: number; decimals?: number }> = {
    childGoodStreak: { min: 1, max: 6 },
    childHardStreak: { min: 2, max: 10 },
    childAgainScore: { min: 0, max: 3 },
    readPromoteScore: { min: 1, max: 10, decimals: 1 },
    readArchiveScore: { min: 0, max: 50, decimals: 1 },
    similarCardThreshold: { min: 0, max: 100 },
    similarCardRedThreshold: { min: 0, max: 100 },
    similarCardFrontWeight: { min: 0, max: 100 },
    newCardsPerDay: { min: 0 },
    maxReviewsPerDay: { min: 1 },
    dayStartHour: { min: 0, max: 23 },
    aheadBatch: { min: 1, max: 100 },
    consolidationLimit: { min: 0, max: 200 },
    answerTimeBase: { min: 5, max: 120 },
    answerTimeSecondsPerChunk: { min: 0, max: 120 },
    answerTimePasses: { min: 1, max: 5 },
    answerTimeFirstPass: { min: 0, max: 120 },
    answerTimeHistoryWeight: { min: -60, max: 100 },
    answerTimeMemoryWeight: { min: -60, max: 100 },
    answerTimeImageChars: { min: 50, max: 2000 },
    // Multipliers and fractional points: both need one decimal.
    answerTimeSlowStep: { min: 0.1, max: 2, decimals: 1 },
    answerTimeSlowPoints: { min: 0, max: 3, decimals: 1 },
};

/** Text settings that fall back to their default when the field is cleared. */
const TEXT_DEFAULTS: Record<string, string> = {
    libraryFolder: DEFAULT_LIBRARY_FOLDER,
    markerSymbol: '*',
    ratingKeyAgain: DEFAULT_SETTINGS.ratingKeyAgain,
    ratingKeyHard: DEFAULT_SETTINGS.ratingKeyHard,
    ratingKeyGood: DEFAULT_SETTINGS.ratingKeyGood,
    ratingKeyEasy: DEFAULT_SETTINGS.ratingKeyEasy,
    learningSteps: DEFAULT_SETTINGS.learningSteps,
    relearningSteps: DEFAULT_SETTINGS.relearningSteps,
};

/**
 * Settings UI. The values are declared once and rendered by Obsidian's
 * declarative settings API (1.13+), so every row is indexed by the settings
 * search. Rows that need async data or a button use a custom render callback.
 */
export class FakeCardSettingTab extends PluginSettingTab {
    constructor(app: App, private plugin: FakeCardPlugin) {
        super(app, plugin);
    }

    getSettingDefinitions(): SettingDefinitionItem[] {
        return [
            this.libraryGroup(),
            this.creationGroup(),
            this.paceGroup(),
            this.aheadGroup(),
            this.reviewGroup(),
            this.audioGroup(),
            this.gradingGroup(),
            this.stepsGroup(),
            this.nudgeGroup(),
            this.recoveryGroup(),
            this.examGroup(),
            this.importExportGroup(),
            this.maintenanceGroup(),
        ];
    }

    getControlValue(key: string): unknown {
        return (this.plugin.settings as unknown as Record<string, unknown>)[key];
    }

    async setControlValue(key: string, value: unknown): Promise<void> {
        const settings = this.plugin.settings as unknown as Record<string, unknown>;
        let next = typeof value === 'string' ? value.trim() : value;

        if (next === '' && key in TEXT_DEFAULTS) next = TEXT_DEFAULTS[key];

        const limit = NUMBER_LIMITS[key];
        if (limit !== undefined) {
            const parsed = Number(next);
            if (!Number.isFinite(parsed)) return;
            const scale = Math.pow(10, limit.decimals ?? 0);
            const rounded = Math.round(parsed * scale) / scale;
            next = Math.min(Math.max(rounded, limit.min), limit.max ?? Number.POSITIVE_INFINITY);
        }

        if (settings[key] === next) return;
        settings[key] = next;
        if (key === 'libraryFolder') this.plugin.rebuildStores();
        await this.plugin.saveSettings();
        // The badge is drawn by a post-processor, so open notes must be redrawn
        // for the change to show without reopening them.
        if (key === 'showCardBadge') this.plugin.rerenderNotes();
    }

    // ------------------------------------------------------------------ Library

    private libraryGroup(): SettingDefinitionGroup {
        return {
            type: 'group',
            heading: t('library.heading'),
            items: [
                {
                    name: t('library.folder.name'),
                    desc: t('library.folder.desc'),
                    control: {
                        type: 'text',
                        key: 'libraryFolder',
                        placeholder: DEFAULT_LIBRARY_FOLDER,
                        defaultValue: DEFAULT_LIBRARY_FOLDER,
                    },
                },
                {
                    name: t('library.decks.name'),
                    desc: t('library.decks.desc'),
                    render: (setting) => {
                        setting.settingEl.addClass('fakecard-decks-setting');
                        setting.settingEl.querySelectorAll(':scope > .fakecard-decks-control')
                            .forEach((old) => old.remove());
                        const host = setting.settingEl.createDiv({ cls: 'fakecard-decks-control' });
                        void this.plugin.store.loadDecks()
                            .then((decks) => {
                                if (!host.isConnected) return;
                                const summary = host.createDiv({ cls: 'fakecard-decks-summary' });
                                for (const deck of decks) {
                                    summary.createSpan({ cls: 'fakecard-deck-chip', text: deckDisplayName(deck) });
                                }
                                host.createEl('button', {
                                    text: t('library.decks.manage'),
                                }).addEventListener('click', () => {
                                    openDeckManagerModal(this.app, this.plugin, {
                                        onClose: () => {
                                            if (host.isConnected) this.update();
                                        },
                                    });
                                });
                            })
                            .catch(() => undefined);
                    },
                },
                {
                    name: t('library.defaultDeck.name'),
                    desc: t('library.defaultDeck.desc'),
                    render: (setting) => {
                        setting.addDropdown((dropdown) => {
                            void this.plugin.store.loadDecks()
                                .then((decks) => {
                                    for (const deck of decks) dropdown.addOption(deck, deckDisplayName(deck));
                                    const current = this.plugin.settings.defaultDeck;
                                    dropdown.setValue(decks.includes(current) ? current : (decks[0] ?? 'default'));
                                })
                                .catch(() => undefined);
                            dropdown.onChange(async (value) => {
                                this.plugin.settings.defaultDeck = value;
                                await this.plugin.saveSettings();
                            });
                        });
                    },
                },
            ],
        };
    }

    // ----------------------------------------------------------------- Creation

    private creationGroup(): SettingDefinitionGroup {
        return {
            type: 'group',
            heading: t('creation.heading'),
            items: [
                {
                    name: t('creation.marker.name'),
                    desc: t('creation.marker.desc'),
                    control: { type: 'text', key: 'markerSymbol', placeholder: '*' },
                },
                {
                    name: t('creation.altClick.name'),
                    desc: t('creation.altClick.desc'),
                    control: { type: 'toggle', key: 'altClickOcclusion' },
                },
                {
                    name: t('creation.childCards.name'),
                    desc: t('creation.childCards.desc'),
                    control: { type: 'toggle', key: 'childCardsEnabled' },
                },
                {
                    name: t('creation.goodStreak.name'),
                    desc: t('creation.goodStreak.desc'),
                    control: { type: 'number', key: 'childGoodStreak', min: 1, step: 1 },
                },
                {
                    name: t('creation.hardStreak.name'),
                    desc: t('creation.hardStreak.desc'),
                    control: { type: 'number', key: 'childHardStreak', min: 2, max: 10, step: 1 },
                },
                {
                    name: t('creation.againScore.name'),
                    desc: t('creation.againScore.desc'),
                    control: { type: 'number', key: 'childAgainScore', min: 0, max: 3, step: 1 },
                },
                {
                    name: t('creation.readingScore.name'),
                    desc: t('creation.readingScore.desc'),
                    control: { type: 'number', key: 'readPromoteScore', min: 1, max: 10, step: 0.5 },
                },
                {
                    name: t('creation.readArchiveScore.name'),
                    desc: t('creation.readArchiveScore.desc'),
                    control: { type: 'number', key: 'readArchiveScore', min: 0, max: 50, step: 0.5 },
                },
            ],
        };
    }

    // -------------------------------------------------------------- Daily pace

    private paceGroup(): SettingDefinitionGroup {
        return {
            type: 'group',
            heading: t('pace.heading'),
            items: [
                {
                    name: t('review.newPerDay.name'),
                    desc: t('review.newPerDay.desc'),
                    control: { type: 'number', key: 'newCardsPerDay', min: 0, step: 1 },
                },
                {
                    name: t('review.maxPerDay.name'),
                    desc: t('review.maxPerDay.desc'),
                    control: { type: 'number', key: 'maxReviewsPerDay', min: 1, step: 1 },
                },
                {
                    name: t('review.dayStart.name'),
                    desc: t('review.dayStart.desc'),
                    control: { type: 'number', key: 'dayStartHour', min: 0, max: 23, step: 1 },
                },
                {
                    name: t('review.deckLimits.name'),
                    desc: t('review.deckLimits.desc'),
                    render: (setting) => {
                        setting.settingEl.addClass('fakecard-deck-limits-setting');
                        const host = setting.settingEl.createDiv({ cls: 'fakecard-deck-limits' });
                        void this.plugin.store.loadDecks()
                            .then((decks) => {
                                if (!host.isConnected) return;
                                const names = [...new Set([
                                    ...decks,
                                    ...Object.keys(this.plugin.settings.deckDailyLimits ?? {}),
                                ])].sort((a, b) => deckDisplayName(a).localeCompare(deckDisplayName(b)));
                                this.renderDeckLimits(host, names);
                            })
                            .catch(() => undefined);
                    },
                },
                {
                    name: t('review.pauseNew.name'),
                    desc: t('review.pauseNew.desc'),
                    control: { type: 'toggle', key: 'pauseNewWhenBacklogged' },
                },
            ],
        };
    }

    // ------------------------------------------------------------ Study ahead

    private aheadGroup(): SettingDefinitionGroup {
        return {
            type: 'group',
            heading: t('ahead.heading'),
            items: [
                {
                    name: t('review.aheadBatch.name'),
                    desc: t('review.aheadBatch.desc'),
                    control: { type: 'number', key: 'aheadBatch', min: 1, max: 100, step: 1 },
                },
                {
                    name: t('review.consolidationLimit.name'),
                    desc: t('review.consolidationLimit.desc'),
                    control: {
                        type: 'number',
                        key: 'consolidationLimit',
                        min: 0,
                        max: 200,
                        step: 10,
                    },
                },
                {
                    name: t('review.aheadOrder.name'),
                    desc: t('review.aheadOrder.desc'),
                    control: {
                        type: 'dropdown',
                        key: 'aheadOrder',
                        options: {
                            hardest: t('review.aheadOrder.hardest'),
                            earliest: t('review.aheadOrder.earliest'),
                        },
                        defaultValue: 'hardest',
                    },
                },
                {
                    name: t('review.similarThreshold.name'),
                    desc: t('review.similarThreshold.desc'),
                    control: { type: 'number', key: 'similarCardThreshold', min: 0, max: 100, step: 1 },
                },
                {
                    name: t('review.similarRedThreshold.name'),
                    desc: t('review.similarRedThreshold.desc'),
                    control: { type: 'number', key: 'similarCardRedThreshold', min: 0, max: 100, step: 1 },
                },
                {
                    name: t('review.similarWeightedQa.name'),
                    desc: t('review.similarWeightedQa.desc'),
                    control: { type: 'toggle', key: 'similarCardWeightedQa' },
                },
                {
                    name: t('review.similarFrontWeight.name'),
                    desc: t('review.similarFrontWeight.desc'),
                    visible: () => Boolean(this.plugin.settings.similarCardWeightedQa),
                    control: { type: 'number', key: 'similarCardFrontWeight', min: 0, max: 100, step: 1 },
                },
                {
                    name: t('review.scaleEarly.name'),
                    desc: t('review.scaleEarly.desc'),
                    control: { type: 'toggle', key: 'scaleEarlyReviews' },
                },
            ],
        };
    }

    // ----------------------------------------------------------- Review screen

    private reviewGroup(): SettingDefinitionGroup {
        return {
            type: 'group',
            heading: t('review.heading'),
            items: [
                {
                    name: t('display.layout.name'),
                    desc: t('display.layout.desc'),
                    control: {
                        type: 'dropdown',
                        key: 'reviewLayout',
                        options: {
                            center: t('display.layout.center'),
                            wide: t('display.layout.wide'),
                        },
                        defaultValue: 'center',
                    },
                },
                {
                    name: t('display.maskAll.name'),
                    desc: t('display.maskAll.desc'),
                    control: { type: 'toggle', key: 'maskAllGroups' },
                },
                {
                    name: t('display.mapSubtree.name'),
                    desc: t('display.mapSubtree.desc'),
                    control: { type: 'toggle', key: 'mapMaskSubtree' },
                },
                {
                    name: t('display.badge.name'),
                    desc: t('display.badge.desc'),
                    control: { type: 'toggle', key: 'showCardBadge' },
                },
                {
                    name: t('review.answerTime.name'),
                    desc: t('review.answerTime.desc'),
                    control: { type: 'toggle', key: 'answerTimeHint' },
                },
                {
                    name: t('review.pauseBlur.name'),
                    desc: t('review.pauseBlur.desc'),
                    control: { type: 'toggle', key: 'pauseTimerOnBlur' },
                },
                {
                    // The formula and the reason, right under the switch that
                    // turns the feature on: a number with no explanation reads
                    // like a mystery, and this one decides when a card is too
                    // slow.
                    name: t('review.answerHow.name'),
                    desc: t('review.answerHow.desc'),
                    render: (setting) => {
                        const formula = setting.descEl.createDiv({ cls: 'fakecard-settings-formula' });
                        for (const line of t('review.answerHow.formula').split('\n')) {
                            formula.createDiv({ text: line });
                        }
                        const why = setting.descEl.createDiv({ cls: 'fakecard-settings-why' });
                        for (const line of t('review.answerHow.why').split('\n')) {
                            why.createDiv({ cls: 'fakecard-settings-why-item', text: `• ${line}` });
                        }
                    },
                },
                {
                    name: t('review.answerBase.name'),
                    desc: t('review.answerBase.desc'),
                    control: { type: 'number', key: 'answerTimeBase', min: 5, max: 120, step: 5 },
                },
                {
                    name: t('review.answerChunk.name'),
                    desc: t('review.answerChunk.desc'),
                    control: { type: 'number', key: 'answerTimeSecondsPerChunk', min: 0, max: 120, step: 5 },
                },
                {
                    name: t('review.answerPasses.name'),
                    desc: t('review.answerPasses.desc'),
                    control: { type: 'number', key: 'answerTimePasses', min: 1, max: 5, step: 1 },
                },
                {
                    name: t('review.answerFirstPass.name'),
                    desc: t('review.answerFirstPass.desc'),
                    control: { type: 'number', key: 'answerTimeFirstPass', min: 0, max: 120, step: 5 },
                },
                {
                    name: t('review.answerWeight.name'),
                    desc: t('review.answerWeight.desc'),
                    control: { type: 'number', key: 'answerTimeHistoryWeight', min: -60, max: 100, step: 5 },
                },
                {
                    name: t('review.answerMemoryWeight.name'),
                    desc: t('review.answerMemoryWeight.desc'),
                    control: { type: 'number', key: 'answerTimeMemoryWeight', min: -60, max: 100, step: 5 },
                },
                {
                    name: t('review.answerImageChars.name'),
                    desc: t('review.answerImageChars.desc'),
                    control: { type: 'number', key: 'answerTimeImageChars', min: 50, max: 2000, step: 50 },
                },
                {
                    name: t('review.answerSlowStep.name'),
                    desc: t('review.answerSlowStep.desc'),
                    control: { type: 'number', key: 'answerTimeSlowStep', min: 0.1, max: 2, step: 0.1 },
                },
                {
                    name: t('review.answerSlowPoints.name'),
                    desc: t('review.answerSlowPoints.desc'),
                    control: { type: 'number', key: 'answerTimeSlowPoints', min: 0, max: 3, step: 0.1 },
                },
                {
                    name: t('review.keyAgain.name'),
                    desc: t('review.keys.desc'),
                    control: { type: 'text', key: 'ratingKeyAgain', placeholder: '1' },
                },
                {
                    name: t('review.keyHard.name'),
                    desc: t('review.keys.desc'),
                    control: { type: 'text', key: 'ratingKeyHard', placeholder: '2' },
                },
                {
                    name: t('review.keyGood.name'),
                    desc: t('review.keys.desc'),
                    control: { type: 'text', key: 'ratingKeyGood', placeholder: 'Space' },
                },
                {
                    name: t('review.keyEasy.name'),
                    desc: t('review.keys.desc'),
                    control: { type: 'text', key: 'ratingKeyEasy', placeholder: '3' },
                },
            ],
        };
    }

    // --------------------------------------------------------- Audio recordings

    private audioGroup(): SettingDefinitionGroup {
        return {
            type: 'group',
            heading: t('audio.heading'),
            items: [
                {
                    name: t('audio.enabled.name'),
                    desc: t('audio.enabled.desc'),
                    control: { type: 'toggle', key: 'audioEnabled' },
                },
                {
                    name: t('audio.assistPenalty.name'),
                    desc: t('audio.assistPenalty.desc'),
                    control: {
                        type: 'number',
                        key: 'audioAssistPenalty',
                        min: 0,
                        max: 80,
                        step: 5,
                    },
                },
            ],
        };
    }

    // --------------------------------------------------------- Grading template

    private gradingGroup(): SettingDefinitionGroup {
        return {
            type: 'group',
            heading: t('grading.heading'),
            items: [
                {
                    name: t('grading.copyMode.name'),
                    desc: t('grading.copyMode.desc'),
                    control: {
                        type: 'dropdown',
                        key: 'copyMode',
                        options: {
                            id: t('grading.copyMode.id'),
                            full: t('grading.copyMode.full'),
                        },
                        defaultValue: 'id',
                    },
                },
                {
                    name: t('grading.copy.name'),
                    desc: t('grading.copy.desc'),
                    render: (setting) => {
                        setting.addButton((button) => button
                            .setButtonText(t('grading.copy.button'))
                            .onClick(async () => {
                                new Notice(await copyText(GRADING_TEMPLATE)
                                    ? t('grading.copy.done')
                                    : t('grading.copy.failed'));
                            }));
                    },
                },
            ],
        };
    }

    // ------------------------------------------------------------ Learning steps

    /** One step-list field: parse on blur, so half-typed text is not reset. */
    private stepField(
        key: 'learningSteps' | 'relearningSteps',
        setting: Setting,
    ): void {
        setting.addText((text) => {
            text.setValue(this.plugin.settings[key]);
            text.inputEl.addEventListener('blur', () => {
                const value = text.getValue().trim();
                if (parseSteps(value) === null) {
                    new Notice(t('steps.invalid'));
                    text.setValue(this.plugin.settings[key]);
                    return;
                }
                if (value === this.plugin.settings[key]) return;
                this.plugin.settings[key] = value;
                void this.plugin.saveSettings();
            });
            text.inputEl.addEventListener('keydown', (event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                text.inputEl.blur();
            });
        });
    }

    private stepsGroup(): SettingDefinitionGroup {
        return {
            type: 'group',
            heading: t('steps.heading'),
            items: [
                {
                    name: t('steps.enabled.name'),
                    desc: t('steps.enabled.desc'),
                    control: { type: 'toggle', key: 'learningStepsEnabled' },
                },
                {
                    name: t('steps.learning.name'),
                    desc: t('steps.learning.desc'),
                    render: (setting) => this.stepField('learningSteps', setting),
                },
                {
                    name: t('steps.relearning.name'),
                    desc: t('steps.relearning.desc'),
                    render: (setting) => this.stepField('relearningSteps', setting),
                },
            ],
        };
    }

    // ------------------------------------------------------- Anti-middle nudges

    private nudgeGroup(): SettingDefinitionGroup {
        return {
            type: 'group',
            heading: t('nudge.heading'),
            items: [
                {
                    name: t('nudge.antiMiddle.name'),
                    desc: t('nudge.antiMiddle.desc'),
                    control: { type: 'toggle', key: 'antiMiddleNudges' },
                },
            ],
        };
    }

    // ------------------------------------------------------------ After a break

    private recoveryGroup(): SettingDefinitionGroup {
        return {
            type: 'group',
            heading: t('recovery.heading'),
            items: [
                {
                    name: t('recovery.mode.name'),
                    desc: t('recovery.mode.desc'),
                    control: { type: 'toggle', key: 'recoveryMode' },
                },
                {
                    name: t('recovery.cap.name'),
                    desc: t('recovery.cap.desc'),
                    control: { type: 'toggle', key: 'gapIntervalCap' },
                },
                {
                    name: t('recovery.load.name'),
                    desc: t('recovery.load.desc'),
                    control: { type: 'toggle', key: 'adaptiveDailyLoad' },
                },
            ],
        };
    }

    // --------------------------------------------------------------------- Exam

    private examGroup(): SettingDefinitionGroup {
        return {
            type: 'group',
            heading: t('exam.heading'),
            items: [
                {
                    name: t('exam.plans.name'),
                    desc: t('exam.plans.desc'),
                    render: (setting) => {
                        setting.settingEl.addClass('fakecard-exam-setting');
                        const host = setting.settingEl.createDiv({ cls: 'fakecard-exam-plans' });
                        void this.plugin.store.loadDecks()
                            .then((decks) => {
                                if (!host.isConnected) return;
                                this.renderExamPlans(host, decks);
                            })
                            .catch(() => undefined);
                    },
                },
            ],
        };
    }

    /** One row per deck: blank fields inherit the global daily limits. */
    private renderDeckLimits(host: HTMLElement, decks: string[]): void {
        host.empty();
        if (decks.length === 0) {
            host.createDiv({ cls: 'fakecard-deck-limits-empty', text: t('review.deckLimits.empty') });
            return;
        }
        const header = host.createDiv({ cls: 'fakecard-deck-limit-row is-header' });
        header.createSpan({ cls: 'fakecard-deck-limit-deck', text: t('review.deckLimits.deck') });
        header.createSpan({ text: t('review.deckLimits.new') });
        header.createSpan({ text: t('review.deckLimits.reviews') });

        for (const deck of decks) {
            const row = host.createDiv({ cls: 'fakecard-deck-limit-row' });
            row.createSpan({
                cls: 'fakecard-deck-limit-deck',
                text: deckDisplayName(deck),
                attr: { title: deckDisplayName(deck) },
            });
            const addInput = (
                field: 'newCardsPerDay' | 'maxReviewsPerDay',
                name: string,
                globalValue: number,
            ): void => {
                const stored = this.plugin.settings.deckDailyLimits?.[deck]?.[field];
                const input = row.createEl('input', {
                    cls: 'fakecard-deck-limit-input',
                    attr: {
                        type: 'number',
                        min: '0',
                        step: '1',
                        placeholder: tf('Default: {value}', { value: globalValue }),
                        'aria-label': `${deckDisplayName(deck)} — ${name}`,
                        title: name,
                    },
                });
                input.value = stored === undefined ? '' : String(stored);
                input.addEventListener('change', () => {
                    const limits = { ...(this.plugin.settings.deckDailyLimits ?? {}) };
                    const entry: DeckDailyLimit = { ...(limits[deck] ?? {}) };
                    const raw = input.value.trim();
                    if (raw === '') {
                        delete entry[field];
                    } else {
                        const parsed = Number(raw);
                        if (!Number.isFinite(parsed) || parsed < 0) {
                            input.value = entry[field] === undefined ? '' : String(entry[field]);
                            return;
                        }
                        entry[field] = Math.floor(parsed);
                    }
                    if (Object.keys(entry).length === 0) delete limits[deck];
                    else limits[deck] = entry;
                    this.plugin.settings.deckDailyLimits = limits;
                    input.value = entry[field] === undefined ? '' : String(entry[field]);
                    void this.plugin.saveSettings();
                });
            };
            addInput('newCardsPerDay', t('review.newPerDay.name'), this.plugin.settings.newCardsPerDay);
            addInput('maxReviewsPerDay', t('review.maxPerDay.name'), this.plugin.settings.maxReviewsPerDay);
        }
    }

    /** One card per plan: name, countdown, decks, share, estimated load. */
    private renderExamPlans(host: HTMLElement, decks: string[]): void {
        host.empty();
        // Finished plans are hidden here; the review view removes them for good.
        const plans = (this.plugin.settings.examPlans ?? [])
            .filter((plan) => daysLeft(plan.date) >= 0);

        if (plans.length === 0) {
            host.createDiv({ cls: 'fakecard-exam-empty', text: t('exam.plans.empty') });
        }

        plans.forEach((plan) => this.renderExamPlan(host, plan, decks));

        const add = host.createEl('button', { cls: 'fakecard-exam-add', text: t('exam.plans.add') });
        add.addEventListener('click', () => {
            this.plugin.settings.examPlans = [...plans, createExamPlan(plans.length + 1)];
            void this.plugin.saveSettings();
            this.renderExamPlans(host, decks);
        });
    }

    private renderExamPlan(host: HTMLElement, plan: ExamPlanConfig, decks: string[]): void {
        const card = host.createDiv({ cls: 'fakecard-exam-plan' });

        // Name + delete.
        const head = card.createDiv({ cls: 'fakecard-exam-plan-head' });
        const name = head.createEl('input', {
            cls: 'fakecard-exam-plan-name',
            attr: { type: 'text', spellcheck: 'false' },
        });
        name.value = plan.name;
        name.addEventListener('change', () => {
            plan.name = name.value.trim() || 'Exam';
            name.value = plan.name;
            void this.plugin.saveSettings();
        });
        const remove = head.createEl('button', {
            cls: 'fakecard-exam-plan-delete clickable-icon',
            attr: { 'aria-label': t('exam.plan.delete'), title: t('exam.plan.delete') },
        });
        remove.setText('×');
        remove.addEventListener('click', () => {
            this.plugin.settings.examPlans = (this.plugin.settings.examPlans ?? [])
                .filter((entry) => entry.id !== plan.id);
            void this.plugin.saveSettings();
            this.renderExamPlans(host, decks);
        });

        // Countdown, entered as a number of days rather than a date.
        const daysRow = card.createDiv({ cls: 'fakecard-exam-plan-field' });
        daysRow.createSpan({ cls: 'fakecard-exam-plan-label', text: t('exam.plan.days') });
        const daysInput = daysRow.createEl('input', {
            cls: 'fakecard-exam-plan-number',
            attr: {
                type: 'number',
                min: String(EXAM_PLAN_MIN_DAYS),
                max: String(EXAM_PLAN_MAX_DAYS),
                step: '1',
            },
        });
        daysInput.value = String(daysLeft(plan.date));
        daysRow.createSpan({ cls: 'fakecard-exam-plan-unit', text: t('exam.plan.daysUnit') });
        daysInput.addEventListener('change', () => {
            plan.date = dateFromDays(clampDays(Number(daysInput.value)));
            daysInput.value = String(daysLeft(plan.date));
            void this.plugin.saveSettings();
            scheduleRefresh(0);
        });

        // Decks: tick the ones this plan covers; nothing ticked = all decks.
        const deckRow = card.createDiv({ cls: 'fakecard-exam-plan-field fakecard-exam-plan-decks' });
        deckRow.createSpan({ cls: 'fakecard-exam-plan-label', text: t('exam.plan.decks') });
        const ticked = new Set(plan.decks);
        for (const deck of decks) {
            const label = deckRow.createEl('label', { cls: 'fakecard-exam-plan-deck' });
            const box = label.createEl('input', { attr: { type: 'checkbox' } });
            box.checked = ticked.has(deck);
            label.createSpan({ text: deckDisplayName(deck) });
            box.addEventListener('change', () => {
                if (box.checked) ticked.add(deck);
                else ticked.delete(deck);
                plan.decks = decks.filter((entry) => ticked.has(entry));
                void this.plugin.saveSettings();
                scheduleRefresh(0);
            });
        }

        // Share, with the resulting daily load underneath.
        const ratioRow = card.createDiv({ cls: 'fakecard-exam-plan-field' });
        ratioRow.createSpan({ cls: 'fakecard-exam-plan-label', text: t('exam.plan.ratio') });
        const slider = ratioRow.createEl('input', {
            cls: 'fakecard-exam-plan-slider',
            attr: {
                type: 'range',
                min: String(EXAM_PLAN_RATIO_STEP),
                max: '100',
                step: String(EXAM_PLAN_RATIO_STEP),
            },
        });
        slider.value = String(plan.ratio);
        const ratioValue = ratioRow.createSpan({
            cls: 'fakecard-exam-plan-ratio-value',
            text: `${plan.ratio}%`,
        });
        slider.addEventListener('input', () => {
            plan.ratio = clampRatio(Number(slider.value));
            ratioValue.setText(`${plan.ratio}%`);
            scheduleRefresh();
        });
        slider.addEventListener('change', () => {
            void this.plugin.saveSettings();
        });

        const estimate = card.createDiv({ cls: 'fakecard-exam-plan-estimate' });
        const refresh = async (): Promise<void> => {
            const result = await estimateExamPlan(this.plugin, plan);
            if (!estimate.isConnected) return;
            estimate.empty();
            if (result.selected === 0) {
                estimate.setText(t('exam.estimate.empty'));
                return;
            }
            estimate.createDiv({
                cls: 'fakecard-exam-plan-perday',
                text: tf('exam.estimate.line', { perDay: result.perDay, days: result.days }),
            });
            estimate.createDiv({
                cls: 'fakecard-exam-plan-detail',
                text: tf('exam.estimate.detail', {
                    moved: result.moved,
                    selected: result.selected,
                    cap: result.cap,
                }),
            });
            if (result.overloaded) {
                estimate.createDiv({ cls: 'fakecard-exam-plan-warn', text: t('exam.estimate.overloaded') });
            }
        };

        let refreshTimer: number | null = null;
        let saveTimer: number | null = null;
        const scheduleRefresh = (delay = 250): void => {
            if (refreshTimer !== null) window.clearTimeout(refreshTimer);
            refreshTimer = window.setTimeout(() => {
                refreshTimer = null;
                void refresh();
            }, delay);
            if (saveTimer !== null) window.clearTimeout(saveTimer);
            saveTimer = window.setTimeout(() => {
                saveTimer = null;
                void this.plugin.saveSettings();
            }, 400);
        };

        const actions = card.createDiv({ cls: 'fakecard-exam-plan-actions' });
        const build = actions.createEl('button', {
            cls: 'fakecard-exam-plan-build mod-cta',
            text: t('exam.plan.build'),
        });
        build.addEventListener('click', () => {
            void buildExamPlanImpl(this.plugin, plan);
        });

        void refresh();
    }

    // ---------------------------------------------------------- Import / export

    private importExportGroup(): SettingDefinitionGroup {
        return {
            type: 'group',
            heading: t('io.heading'),
            items: [
                {
                    name: t('io.external.name'),
                    desc: t('io.external.desc'),
                },
                {
                    name: t('io.clipboard.name'),
                    desc: t('io.clipboard.desc'),
                    render: (setting) => {
                        setting.addButton((button) => button
                            .setButtonText(t('io.clipboard.button'))
                            .onClick(() => {
                                void this.plugin.importFromClipboard();
                            }));
                    },
                },
                {
                    name: t('io.apkg.name'),
                    desc: t('io.apkg.desc'),
                    render: (setting) => {
                        setting.addButton((button) => button
                            .setButtonText(t('io.apkg.button'))
                            .onClick(() => {
                                this.plugin.importApkgFile();
                            }));
                    },
                },
                {
                    name: t('io.export.name'),
                    desc: t('io.export.desc'),
                    render: (setting) => {
                        setting.addButton((button) => button
                            .setButtonText(t('io.export.button'))
                            .onClick(() => {
                                void this.plugin.exportCards();
                            }));
                    },
                },
                {
                    name: t('io.housekeeping.name'),
                    desc: t('io.housekeeping.desc'),
                    render: (setting) => {
                        setting
                            .addButton((button) => button
                                .setButtonText(t('io.orphans.button'))
                                .onClick(() => {
                                    void this.plugin.cleanOrphans();
                                }))
                            .addButton((button) => button
                                .setButtonText(t('io.graduated.button'))
                                .onClick(() => {
                                    void this.plugin.cleanGraduated();
                                }));
                    },
                },
            ],
        };
    }

    // ------------------------------------------------------------- Maintenance

    /**
     * The things that have no other home: the scratch notes the editor split
     * leaves behind, the backups the destructive actions write, and a way to
     * rebuild the card index without restarting Obsidian.
     */
    private maintenanceGroup(): SettingDefinitionGroup {
        return {
            type: 'group',
            heading: t('maintenance.heading'),
            items: [
                {
                    name: t('maintenance.sweep.name'),
                    desc: t('maintenance.sweep.desc'),
                    render: (setting) => {
                        setting.addButton((button) => button
                            .setButtonText(t('maintenance.sweep.button'))
                            .onClick(async () => {
                                const removed = await this.plugin.tempEdit.cleanup();
                                new Notice(removed > 0
                                    ? ttf('Removed {count} scratch file(s).', { count: removed })
                                    : t('maintenance.sweep.empty'));
                            }));
                    },
                },
                {
                    name: t('maintenance.backup.name'),
                    desc: t('maintenance.backup.desc'),
                    render: (setting) => {
                        setting.addButton((button) => button
                            .setButtonText(t('maintenance.backup.button'))
                            .onClick(() => {
                                new ConfirmDialog(
                                    this.app,
                                    t('maintenance.backup.confirm'),
                                    t('maintenance.backup.button'),
                                    () => this.clearBackups(),
                                ).open();
                            }));
                    },
                },
                {
                    name: t('maintenance.reindex.name'),
                    desc: t('maintenance.reindex.desc'),
                    render: (setting) => {
                        setting.addButton((button) => button
                            .setButtonText(t('maintenance.reindex.button'))
                            .onClick(() => {
                                void this.plugin.rebuildIndex();
                            }));
                    },
                },
            ],
        };
    }

    /** Delete the backup folder's contents; the user confirmed first. */
    private async clearBackups(): Promise<void> {
        const dir = normalizePath(`${this.plugin.store.folder}/backup`);
        const folder = this.plugin.app.vault.getAbstractFileByPath(dir);
        if (!(folder instanceof TFolder)) {
            new Notice(t('maintenance.backup.empty'));
            return;
        }
        let removed = 0;
        for (const child of [...folder.children]) {
            if (!(child instanceof TFile)) continue;
            try {
                await this.plugin.app.fileManager.trashFile(child);
                removed++;
            } catch {
                // Locked or already gone.
            }
        }
        new Notice(removed > 0
            ? ttf('Removed {count} backup file(s).', { count: removed })
            : t('maintenance.backup.empty'));
    }
}
