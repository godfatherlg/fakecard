import { App, Component, Editor, FileSystemAdapter, MarkdownFileInfo, MarkdownRenderer, MarkdownView, Menu, Modal, Notice, Plugin, Setting, TAbstractFile, TFile, WorkspaceLeaf, normalizePath } from 'obsidian';
import type { CardImage, CardRecord, ImageGroup } from './src/card';
import { clozeGroups, highlightToCloze, renderCloze, renderClozeHtml, selectionToClozeText } from './src/cloze';
import { bindInternalLinks, stripVirtualLinkHrefs } from './src/internalLinks';
import { MapPanelModal } from './src/mapPanel';
import { outlineGroups, parseOutline } from './src/outline';
import { splitQa } from './src/qaDoc';
import type { ExamPlanConfig } from './src/examPlan';
import { buildExamPlan as buildExamPlanImpl, legacyExamPlan } from './src/examPlan';
import { tt, ttf } from './src/i18n';
import { ImagePanelModal } from './src/imagePanel';
import { attachImageZoom } from './src/imageFigure';
import {
    importApkgFile as importApkgFileImpl,
    importCardJson as importCardJsonImpl,
    importFromClipboard as importFromClipboardImpl,
} from './src/importer';
import {
    cleanGraduated as cleanGraduatedImpl,
    cleanOrphans as cleanOrphansImpl,
    exportCards as exportCardsImpl,
    exportCardsCsv as exportCardsCsvImpl,
} from './src/maintenance';
import { buildQueueCounts } from './src/queue';
import { ReviewView, REVIEW_VIEW_TYPE } from './src/reviewView';
import { BrowseView, BROWSE_VIEW_TYPE } from './src/browseView';
import { StatsView, STATS_VIEW_TYPE } from './src/statsView';
import { ReviewStore } from './src/reviews';
import { CardDraft, ClozeSplitMode, extractClozeLists, extractClozeScopeDrafts, extractClozeScopes, extractIndependentClozeDrafts, extractMarkedHeadingScopes, extractMarkedHeadings, LineRange, markedHeadingRanges, selectionToGroupedClozeText, splitHeadingSelection } from './src/rules';
import { DEFAULT_SETTINGS, FakeCardSettings, FakeCardSettingTab } from './src/settings';
import { findSourceTargets } from './src/sourceLocate';
import { CardReadOnlyModal } from './src/cardViewer';
import { syncClozeGroup as syncClozeGroupImpl, syncMapGroup as syncMapGroupImpl } from './src/sourceSync';
import { saveImageGroups as saveImageGroupsImpl } from './src/imageSync';
import { CardStore } from './src/store';
import { restoreLimitBoosts } from './src/limitBoosts';
import { TempEditor } from './src/tempEdit';
import { OcrCache } from './src/ocr';
import type { FakeCardPage } from './src/viewNav';
import { WHATS_NEW_VERSION, WhatsNewModal } from './src/whatsNew';
import { clampDayStartHour, msUntilNextStudyDay, studyDayKey } from './src/studyDay';
import { deckDisplayName } from './src/decks';
import { openDeckManagerModal } from './src/deckPrompt';
import { openReadTransition, ReadCardFlow } from './src/readCardFlow';
import { clozeToHighlights } from './src/readCard';
import { parseTags } from './src/ui';

export default class FakeCardPlugin extends Plugin {
    settings: FakeCardSettings;
    store: CardStore;
    reviews: ReviewStore;
    /** Card fields being edited in a real editor split, see `tempEdit.ts`. */
    tempEdit!: TempEditor;
    /** Permanent OCR notes for image cards, see `ocr.ts`. */
    ocr!: OcrCache;
    /**
     * Extra reviews allowed beyond the daily limit, keyed by deck filter (the
     * selected deck, or 'all' for the All decks view). Persisted for the
     * current study day, so reloading the plugin or restarting Obsidian keeps
     * today's extra quota; adding to one deck never leaks quota to another.
     */
    reviewLimitBoosts: Record<string, number> = {};
    /**
     * Extra new cards allowed by "add new cards", keyed by the same deck
     * filter. Like the review boosts, persists for today and is scoped per deck.
     */
    newLimitBoosts: Record<string, number> = {};
    /** Study-day key the in-memory boost maps belong to. */
    private limitBoostsDay = '';


    /** Debounce handle for refreshing views after a settings change. */
    private refreshTimer: number | null = null;
    /** Reading-view roots watched for virtualized chunk swaps, and their source notes. */
    private previewObservers = new WeakMap<HTMLElement, { observer: MutationObserver; sourcePath: string }>();
    private activePreviewObservers = new Set<MutationObserver>();
    /** Debounce timers for refreshing source badges in reading views by note path. */
    private previewBadgeTimers = new Map<string, number>();
    /** Status bar entry showing today's queue, see `refreshStatusBar`. */
    private statusEl: HTMLElement | null = null;
    /** Debounce handle for the status bar: every rating recomputes it. */
    private statusTimer: number | null = null;
    /** Debounce handle for repainting views after an in-editor card edit. */
    private cardRefreshTimer: number | null = null;
    /** Timer that opens the "what is new" dialog after an update. */
    private whatsNewTimer: number | null = null;
    /** Timer that refreshes queues when the configured study day rolls over. */
    private rolloverTimer: number | null = null;
    /** Study-day key last painted/seen, so focus can catch up after sleep. */
    private studyDaySeen = '';
    /** Set by onunload, so delayed startup work does not run after unloading. */
    private unloaded = false;
    /** Settings existed before `lastSeenVersion` did: treat as one upgrade. */
    private upgradedWithoutVersion = false;

    async onload() {
        await this.loadSettings();
        this.store = this.createCardStore();
        this.reviews = new ReviewStore(this.app, this.settings.libraryFolder, this.settings.dayStartHour);
        this.tempEdit = new TempEditor(this);
        this.ocr = new OcrCache(this);
        await this.ocr.load();
        this.ocr.listen();

        // Warm the per-note index so the reading-view badges can be injected
        // synchronously (post processors cannot await).
        await this.store.list();

        // External changes inside cards/ (sync, hand edits) drop the cache;
        // our own writes are recognised and keep it.
        const cardsPrefix = normalizePath(`${this.settings.libraryFolder}/cards`) + '/';
        const onCardsChange = (file: TAbstractFile): void => {
            if (!file.path.startsWith(cardsPrefix)) return;
            if (this.store.consumeWrite(file.path)) return;
            this.store.invalidate();
            this.refreshStatusBar();
        };
        this.registerEvent(this.app.vault.on('modify', onCardsChange));
        this.registerEvent(this.app.vault.on('create', onCardsChange));
        this.registerEvent(this.app.vault.on('delete', onCardsChange));

        // Same rule for the cached review days: a rating we wrote keeps the
        // cache, an edit or sync from outside drops it.
        const reviewsPrefix = normalizePath(`${this.settings.libraryFolder}/reviews`) + '/';
        const onReviewsChange = (file: TAbstractFile): void => {
            if (!file.path.startsWith(reviewsPrefix)) return;
            if (this.reviews.consumeWrite(file.path)) return;
            this.reviews.invalidate();
            this.refreshStatusBar();
        };
        this.registerEvent(this.app.vault.on('modify', onReviewsChange));
        this.registerEvent(this.app.vault.on('create', onReviewsChange));
        this.registerEvent(this.app.vault.on('delete', onReviewsChange));
        this.registerEvent(this.app.vault.on('rename', onReviewsChange));

        this.addSettingTab(new FakeCardSettingTab(this.app, this));

        // ----- Generation from notes -----
        this.addCommand({
            id: 'generate-qa-from-note',
            name: tt('Generate Q&A cards from the whole note'),
            callback: () => {
                void this.generateFromNote('qa');
            },
        });

        this.addCommand({
            id: 'generate-cloze-from-note',
            name: tt('Generate cloze cards from the whole note'),
            callback: () => {
                void this.generateFromNote('cloze', 'items');
            },
        });
        this.addCommand({
            id: 'generate-grouped-cloze-from-note',
            name: tt('Generate grouped cloze cards from the whole note'),
            callback: () => {
                void this.generateFromNote('cloze', 'groups');
            },
        });

        this.addCommand({
            id: 'generate-map-from-note',
            name: tt('Generate a mind map from this note'),
            callback: () => {
                void this.generateMapFromNote();
            },
        });

        this.addCommand({
            id: 'generate-map-from-selection',
            name: tt('Generate a mind map from the selected lines'),
            callback: () => {
                const view = this.app.workspace.getActiveViewOfType(MarkdownView);
                const selection = view?.editor?.getSelection() ?? '';
                if (!selection.trim()) {
                    new Notice(tt('Select some lines first.'));
                    return;
                }
                new MapPanelModal(
                    this.app,
                    this,
                    view?.file?.path ?? '',
                    undefined,
                    this.mapTextFromSelection(selection),
                ).open();
            },
        });

        this.addCommand({
            id: 'generate-from-selection',
            name: tt('Generate cards from the selected lines'),
            callback: () => {
                void this.generateFromSelection('items');
            },
        });
        this.addCommand({
            id: 'generate-grouped-cloze-from-selection',
            name: tt('Generate grouped cloze cards from the selected lines'),
            callback: () => {
                void this.generateFromSelection('groups');
            },
        });

        // Manual cards from the current selection: the same two actions as the
        // editor context menu, now bindable to a hotkey.
        this.addCommand({
            id: 'new-qa-from-selection',
            name: tt('New Q&A card from selection'),
            callback: () => {
                this.newQaCardFromSelection();
            },
        });
        this.addCommand({
            id: 'new-cloze-from-selection',
            name: tt('New independent cloze cards from selection'),
            callback: () => {
                this.newClozeCardFromSelection('items');
            },
        });
        this.addCommand({
            id: 'new-grouped-cloze-from-selection',
            name: tt('New grouped cloze card from selection'),
            callback: () => {
                this.newClozeCardFromSelection('groups');
            },
        });
        this.addCommand({
            id: 'new-reading-from-selection',
            name: tt('New reading card from selection'),
            callback: () => {
                this.openReadingCardFromSelection();
            },
        });
        this.addCommand({
            id: 'generate-reading-from-note',
            name: tt('Generate a reading card from this note'),
            callback: () => {
                void this.generateReadingFromNote();
            },
        });

        // ----- Review / Browse (main area views) -----
        this.registerView(REVIEW_VIEW_TYPE, (leaf) => new ReviewView(leaf, this));
        this.registerView(BROWSE_VIEW_TYPE, (leaf) => new BrowseView(leaf, this));
        this.registerView(STATS_VIEW_TYPE, (leaf) => new StatsView(leaf, this));
        this.addRibbonIcon('bar-chart-2', tt('fakecard: statistics'), () => {
            void this.openStats();
        });

        // ----- Today's queue in the status bar -----
        // Same three numbers Anki puts on a deck row (due / new / learning), so
        // the day's workload is readable without opening the review pane.
        this.statusEl = this.addStatusBarItem();
        this.statusEl.addClass('fakecard-status');
        this.statusEl.addEventListener('click', () => {
            void this.openReview();
        });
        this.scheduleDayRollover();
        this.registerDomEvent(window, 'focus', () => {
            if (!this.unloaded) this.refreshAfterDayChange();
        });
        this.app.workspace.onLayoutReady(() => {
            // Vault's file tree is guaranteed ready here; re-file any logs
            // written under the old midnight boundary into the configured
            // study day before the views settle on today's counts.
            void this.migrateReviewDays();
            this.refreshAfterDayChange();
            this.refreshStatusBar();
            // Scratch notes from a crashed editing session, now that the vault
            // is up (see TempEditor.sweep).
            void this.tempEdit.sweep();
        });

        // Reading view: show a small badge next to the block a card came from.
        // The note file is never modified - this only injects an element into
        // the rendered DOM.
        this.registerMarkdownPostProcessor((el, ctx) => {
            // The badge says "this block has cards" and belongs to a NOTE. Inside
            // our own views the markdown is a card being reviewed or previewed,
            // where the chip is noise - and it showed on both sides of the card.
            if (el.closest('.fakecard-review-body, .fakecard-card-view, .fakecard-field-preview-body, .fakecard-card-viewer')) return;
            if (el.closest('.fakecard-scratch')) return;
            if (!this.settings.showCardBadge) return;
            if (this.store.cardsForPath(ctx.sourcePath).length === 0) return;

            // Obsidian 1.15 renders reading view in virtualized chunks: the
            // postprocessor runs on wrappers that are still detached and are
            // attached only when scrolled into view (without calling the
            // postprocessor again). Schedule a note-level pass and watch the
            // preview root for scroll chunk swaps.
            this.schedulePreviewBadges(ctx.sourcePath);
        });
        this.register(() => {
            for (const timer of this.previewBadgeTimers.values()) window.clearTimeout(timer);
            this.previewBadgeTimers.clear();
            for (const observer of this.activePreviewObservers) observer.disconnect();
            this.activePreviewObservers.clear();
        });
        this.addCommand({
            id: 'review',
            name: tt('Start reviewing'),
            callback: () => {
                void this.openReview();
            },
        });
        this.addCommand({
            id: 'review-edit-current',
            name: tt('Edit this card'),
            callback: () => {
                this.requireReviewView()?.editCurrentCard();
            },
        });
        this.addCommand({
            id: 'review-move-current-to-end',
            name: tt('Move this card to the end of today\'s queue'),
            callback: () => {
                this.requireReviewView()?.moveCurrentCardToEnd();
            },
        });
        this.addCommand({
            id: 'browse-cards',
            name: tt('Browse and edit cards'),
            callback: () => {
                void this.openBrowse();
            },
        });
        this.addCommand({
            id: 'new-image-card',
            name: tt('New image occlusion card (from clipboard)'),
            callback: () => {
                void this.newImageCard();
            },
        });
        this.addCommand({
            id: 'occlusion-from-cursor',
            name: tt('Make occlusion card from the image at the cursor'),
            callback: () => {
                void this.occlusionFromCursor();
            },
        });
        this.addCommand({
            id: 'statistics',
            name: tt('Open statistics'),
            callback: () => {
                void this.openStats();
            },
        });

        // ----- Manual panels -----
        this.addCommand({
            id: 'new-card',
            name: tt('New card (manual)'),
            callback: () => {
                void this.newCard();
            },
        });



        // ----- External AI import (no built-in model) -----
        this.addCommand({
            id: 'import-from-clipboard',
            name: tt('Import cards from clipboard (JSON)'),
            callback: () => {
                void this.importFromClipboard();
            },
        });

        this.addCommand({
            id: 'import-apkg',
            name: tt('Import cards from Anki (.apkg)'),
            callback: () => {
                this.importApkgFile();
            },
        });

        this.addCommand({
            id: 'export-cards',
            name: tt('Export all cards (JSON)'),
            callback: () => {
                void this.exportCards();
            },
        });

        this.addCommand({
            id: 'export-cards-csv',
            name: tt('Export all cards (CSV)'),
            callback: () => {
                void this.exportCardsCsv();
            },
        });

        this.addCommand({
            id: 'clean-orphans',
            name: tt('Clean up orphan cards (source note deleted)'),
            callback: () => {
                void this.cleanOrphans();
            },
        });

        this.addCommand({
            id: 'clean-graduated',
            name: tt('Remove graduated child cards'),
            callback: () => {
                void this.cleanGraduated();
            },
        });

        this.addCommand({
            id: 'reschedule-for-exam',
            name: tt('Build an exam plan (spread cards until the exam)'),
            callback: () => {
                void this.buildExamPlan();
            },
        });

        this.addCommand({
            id: 'open-library',
            name: tt('Open the card library folder'),
            callback: () => {
                void this.store.ensure();
                new Notice(ttf('Card library: {path}', { path: this.settings.libraryFolder }));
            },
        });

        // obsidian://fakecard?data=<url-encoded JSON>
        this.registerObsidianProtocolHandler('fakecard', (params) => {
            void this.handleProtocol(params);
        });

        // Selected text: right-click to create a card from it. Text selections
        // do fire editor-menu (images do not), so the native menu is kept and
        // our items are appended.
        this.registerEvent(this.app.workspace.on('editor-menu', (menu: Menu, editor: Editor, info: MarkdownView | MarkdownFileInfo) => {
            const selection = editor.getSelection();
            if (typeof selection !== 'string' || selection.trim().length === 0) return;
            const file = info.file;
            if (!file) return;

            menu.addSeparator();
            menu.addItem((item) => item
                .setTitle(tt('fakecard: new Q&A card from selection'))
                .setIcon('help-circle')
                .onClick(() => {
                    this.openQaCardFromSelection(selection, file.path);
                }));
            menu.addItem((item) => item
                .setTitle(tt('fakecard: new independent cloze cards from selection'))
                .setIcon('layers')
                .onClick(() => {
                    this.openIndependentClozeFromSelection(selection, file.path);
                }));
            menu.addItem((item) => item
                .setTitle(tt('fakecard: new grouped cloze card from selection'))
                .setIcon('layers')
                .onClick(() => {
                    this.openGroupedClozeFromSelection(selection, file.path);
                }));
            menu.addItem((item) => item
                .setTitle(tt('fakecard: new mind map from selection'))
                .setIcon('git-fork')
                .onClick(() => {
                    new MapPanelModal(
                        this.app,
                        this,
                        file.path,
                        undefined,
                        this.mapTextFromSelection(selection),
                    ).open();
                }));
            menu.addItem((item) => item
                .setTitle(tt('fakecard: new reading card from selection'))
                .setIcon('book-open')
                .onClick(() => {
                    this.openReadingCardFromSelection(selection, file.path);
                }));
        }));

        // Alt+click an image in the editor to mask it. The native right-click
        // menu is left untouched - Obsidian's own image actions keep working.
        this.registerDomEvent(activeWindow, 'mousedown', (event: MouseEvent) => {
            if (!this.settings.altClickOcclusion) return;
            if (!event.altKey || event.button !== 0) return;
            const target = event.target;
            if (!(target instanceof HTMLImageElement)) return;
            if (!target.closest('.cm-editor')) return;
            const path = this.vaultPathFromImageSrc(target.src);
            if (!path) return;
            event.preventDefault();
            event.stopPropagation();
            new ImagePanelModal(
                this.app,
                this,
                path,
                this.app.workspace.getActiveFile()?.path ?? '',
            ).open();
        }, true);

        // ----- File context menu -----
        // Same flow as the selection menu: open temporary Markdown first.
        this.registerEvent(this.app.workspace.on('file-menu', (menu: Menu, file) => {
            if (!(file instanceof TFile) || file.extension !== 'md') return;
            menu.addItem((item) => item
                .setTitle(tt('fakecard: new Q&A card from file'))
                .setIcon('help-circle')
                .onClick(() => {
                    void this.newQaCardFromFile(file);
                }));
            menu.addItem((item) => item
                .setTitle(tt('fakecard: new independent cloze cards from file'))
                .setIcon('layers')
                .onClick(() => {
                    void this.newIndependentClozeFromFile(file);
                }));
            menu.addItem((item) => item
                .setTitle(tt('fakecard: new grouped cloze card from file'))
                .setIcon('layers')
                .onClick(() => {
                    void this.newGroupedClozeFromFile(file);
                }));
            menu.addItem((item) => item
                .setTitle(tt('fakecard: new mind map from file'))
                .setIcon('git-fork')
                .onClick(() => {
                    void this.generateMapFromFile(file);
                }));
            menu.addItem((item) => item
                .setTitle(tt('fakecard: new reading card from file'))
                .setIcon('book-open')
                .onClick(() => {
                    void this.newReadingCardFromFile(file);
                }));
        }));

        // Show "what is new" once, right after an update - never on a fresh
        // install, where notes about past releases are of no use to anyone.
        // Only when the notes really belong to this version, so a release that
        // forgot to update them stays quiet instead of showing stale text.
        //
        // It has to wait for onLayoutReady: a modal opened while the workspace
        // is still restoring its layout gets thrown away with the old DOM, and
        // the timer alone is not enough because the plugin can be loaded long
        // before the layout is ready. The version is written only once the
        // dialog is actually shown, so an interrupted start does not swallow
        // the notice for good.
        const currentVersion = this.manifest.version;
        const isUpdate = this.settings.lastSeenVersion !== ''
            ? this.settings.lastSeenVersion !== currentVersion
            // No stored version at all. A brand-new install stays quiet, but a
            // settings file written before this feature existed is an upgrade
            // that would otherwise never see another note.
            : this.upgradedWithoutVersion;
        if (isUpdate && WHATS_NEW_VERSION === currentVersion) {
            this.app.workspace.onLayoutReady(() => {
                if (this.unloaded) return;
                this.whatsNewTimer = window.setTimeout(() => {
                    this.whatsNewTimer = null;
                    if (this.unloaded || this.settings.lastSeenVersion === currentVersion) return;
                    this.settings.lastSeenVersion = currentVersion;
                    void this.saveData(this.settings);
                    new WhatsNewModal(this.app, currentVersion).open();
                }, 1500);
            });
        } else if (isUpdate) {
            this.settings.lastSeenVersion = currentVersion;
            void this.saveData(this.settings);
        }
    }

    onunload(): void {
        this.unloaded = true;
        if (this.whatsNewTimer !== null) window.clearTimeout(this.whatsNewTimer);
        if (this.refreshTimer !== null) window.clearTimeout(this.refreshTimer);
        if (this.statusTimer !== null) window.clearTimeout(this.statusTimer);
        if (this.cardRefreshTimer !== null) window.clearTimeout(this.cardRefreshTimer);
        if (this.rolloverTimer !== null) window.clearTimeout(this.rolloverTimer);
        this.rolloverTimer = null;
        // Discard any open editor draft and drop its scratch file.
        void this.tempEdit?.flushAll();
        // A pending paint must not write into the old element after a reload.
        this.statusEl = null;
    }

    async loadSettings() {
        const loaded = (await this.loadData()) as Partial<FakeCardSettings> | null;
        // Drop the old "default amount" setting now that the dialog always
        // asks the reader to type the count.
        if (loaded) delete (loaded as Record<string, unknown>).boostStep;
        this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded ?? {});
        // Settings saved before the "what is new" notes existed carry no
        // version. Empty means "never seen" and used to be read as a fresh
        // install, which disabled the notes for good.
        this.upgradedWithoutVersion = !!loaded && !loaded.lastSeenVersion;
        // 1.0.35 splits the history weight in two: answering (-20) and recall
        // (+20). A settings file saved while this was a single +20 weight has no
        // `answerTimeMemoryWeight`; put the answering default back, so the pair
        // starts out as intended instead of both being positive.
        if (loaded && loaded.answerTimeMemoryWeight === undefined
            && this.settings.answerTimeHistoryWeight === 20) {
            this.settings.answerTimeHistoryWeight = DEFAULT_SETTINGS.answerTimeHistoryWeight;
        }
        if (typeof this.settings.pauseTimerOnBlur !== 'boolean') {
            this.settings.pauseTimerOnBlur = DEFAULT_SETTINGS.pauseTimerOnBlur;
        }
        this.settings.dayStartHour = clampDayStartHour(this.settings.dayStartHour);
        this.restoreDailyBoosts();
        const consolidationLimit = Number(this.settings.consolidationLimit);
        this.settings.consolidationLimit = Number.isFinite(consolidationLimit)
            ? Math.min(200, Math.max(0, Math.round(consolidationLimit)))
            : DEFAULT_SETTINGS.consolidationLimit;
        if (!Array.isArray(this.settings.examPlans)) this.settings.examPlans = [];
        // Per-deck limits come from hand-editable data too; keep only finite
        // non-negative integers and drop empty deck entries.
        const rawDeckLimits = this.settings.deckDailyLimits;
        const cleanedDeckLimits: Record<string, { newCardsPerDay?: number; maxReviewsPerDay?: number }> = {};
        if (rawDeckLimits && typeof rawDeckLimits === 'object' && !Array.isArray(rawDeckLimits)) {
            for (const [deck, value] of Object.entries(rawDeckLimits)) {
                if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
                const entry = value as { newCardsPerDay?: unknown; maxReviewsPerDay?: unknown };
                const cleaned: { newCardsPerDay?: number; maxReviewsPerDay?: number } = {};
                const newLimit = Number(entry.newCardsPerDay);
                if (entry.newCardsPerDay !== '' && entry.newCardsPerDay !== null
                    && entry.newCardsPerDay !== undefined && Number.isFinite(newLimit)) {
                    cleaned.newCardsPerDay = Math.max(0, Math.floor(newLimit));
                }
                const reviewLimit = Number(entry.maxReviewsPerDay);
                if (entry.maxReviewsPerDay !== '' && entry.maxReviewsPerDay !== null
                    && entry.maxReviewsPerDay !== undefined && Number.isFinite(reviewLimit)) {
                    cleaned.maxReviewsPerDay = Math.max(0, Math.floor(reviewLimit));
                }
                if (Object.keys(cleaned).length > 0) cleanedDeckLimits[deck] = cleaned;
            }
        }
        this.settings.deckDailyLimits = cleanedDeckLimits;
        // A data file edited by hand may carry anything; only two layouts exist.
        if (this.settings.reviewLayout !== 'wide') this.settings.reviewLayout = 'center';
        // Card IDs are the simple default; old "question" data and bad values
        // fall back to that unique lookup key.
        if (this.settings.copyMode !== 'full') this.settings.copyMode = 'id';
        // Keep the playback-assist discount in the range the settings UI offers;
        // old data has no value at all and must start at the default.
        const assistPenalty = Number(this.settings.audioAssistPenalty);
        this.settings.audioAssistPenalty = Number.isFinite(assistPenalty)
            ? Math.min(80, Math.max(0, assistPenalty))
            : DEFAULT_SETTINGS.audioAssistPenalty;
        // The old single exam date becomes the first plan, so an update does
        // not lose the countdown the user already had.
        if (this.settings.examPlans.length === 0) {
            const migrated = legacyExamPlan(
                this.settings.examDate ?? '',
                this.settings.examDecks ?? '',
                this.settings.examPlanRatio ?? 100,
            );
            if (migrated) this.settings.examPlans = [migrated];
        }
    }

    async saveSettings() {
        // A changed rollover hour starts a different study day, so older
        // session boosts must not carry over into it.
        this.expireDailyBoosts();
        this.copyDailyBoostsToSettings();
        // A changed rollover hour re-files existing logs before views reload.
        await this.reviews?.syncDayStartHour(this.settings.dayStartHour);
        await this.saveData(this.settings);
        this.scheduleDayRollover();
        this.scheduleViewRefresh();
    }

    /**
     * Re-file stored reviews under the current study-day boundary once the
     * vault is ready. Runs again after a short delay when there was nothing to
     * move, because a very large vault can still be filling its file tree just
     * after layout-ready while a small one has already finished.
     */
    private async migrateReviewDays(retry = true): Promise<void> {
        try {
            const moved = await this.reviews.rebucketDays();
            if (moved > 0) {
                this.scheduleViewRefresh();
                return;
            }
            if (retry) {
                window.setTimeout(() => {
                    if (!this.unloaded) void this.migrateReviewDays(false);
                }, 1500);
            }
        } catch (error) {
            console.error('fakecard: could not re-file review days', error);
        }
    }

    /** (Re)arm the timer for the next configured study-day boundary. */
    private scheduleDayRollover(): void {
        if (this.rolloverTimer !== null) {
            window.clearTimeout(this.rolloverTimer);
            this.rolloverTimer = null;
        }
        const now = new Date();
        this.studyDaySeen = studyDayKey(now, this.settings.dayStartHour);
        const delay = msUntilNextStudyDay(now, this.settings.dayStartHour) + 1000;
        this.rolloverTimer = window.setTimeout(() => {
            this.rolloverTimer = null;
            this.refreshAfterDayChange();
            this.scheduleDayRollover();
        }, Math.max(1000, delay));
    }

    /** Refresh every view once the configured study day has moved on. */
    private refreshAfterDayChange(): void {
        const key = studyDayKey(new Date(), this.settings.dayStartHour);
        if (key === this.studyDaySeen) return;
        this.studyDaySeen = key;
        if (this.expireDailyBoosts()) {
            this.copyDailyBoostsToSettings();
            void this.saveData(this.settings);
        }
        this.scheduleViewRefresh();
    }

    /**
     * The status bar entry: today's queue as due / new / learning.
     *
     * Debounced, because every rating asks for it and ratings can arrive
     * faster than the queue can be read.
     */
    refreshStatusBar(): void {
        if (!this.statusEl) return;
        if (this.statusTimer !== null) window.clearTimeout(this.statusTimer);
        this.statusTimer = window.setTimeout(() => {
            this.statusTimer = null;
            void this.paintStatusBar();
        }, 300);
    }

    private async paintStatusBar(): Promise<void> {
        const el = this.statusEl;
        if (!el) return;
        // Follow the open pane's deck filter, so the bar and the card counter
        // never disagree about the size of today's queue.
        const leaf = this.app.workspace.getLeavesOfType(REVIEW_VIEW_TYPE)[0] ?? null;
        const deck = leaf?.view instanceof ReviewView ? leaf.view.deck : 'all';
        let queue: { due: number; fresh: number; learning: number };
        try {
            queue = await buildQueueCounts(this, deck);
        } catch {
            return;
        }
        // The view may have been torn down while the queue was being read.
        if (!this.statusEl) return;

        el.empty();
        el.setAttr('aria-label', ttf(
            'Today: {due} due, {new} new, {learning} learning. Click to review.',
            { due: queue.due, new: queue.fresh, learning: queue.learning },
        ));
        const parts: Array<[string, number, string]> = [
            [tt('Due'), queue.due, 'is-due'],
            [tt('New'), queue.fresh, 'is-new'],
            [tt('Learning'), queue.learning, 'is-learning'],
        ];
        for (const [label, count, cls] of parts) {
            const part = el.createSpan({
                cls: `fakecard-status-part ${cls}${count === 0 ? ' is-empty' : ''}`,
            });
            part.createSpan({ cls: 'fakecard-status-label', text: tt(label) });
            part.createSpan({ cls: 'fakecard-status-count', text: String(count) });
        }
    }

    /**
     * Settings must take effect immediately: open views reload shortly after a
     * change (debounced, so dragging a slider does not rebuild them on every
     * tick).
     */
    private scheduleViewRefresh(): void {
        if (this.refreshTimer !== null) window.clearTimeout(this.refreshTimer);
        this.refreshTimer = window.setTimeout(() => {
            this.refreshTimer = null;
            for (const leaf of this.app.workspace.getLeavesOfType(REVIEW_VIEW_TYPE)) {
                const view = leaf.view;
                if (view instanceof ReviewView) void view.reload();
            }
            for (const leaf of this.app.workspace.getLeavesOfType(BROWSE_VIEW_TYPE)) {
                const view = leaf.view;
                if (view instanceof BrowseView) void view.reload();
            }
            for (const leaf of this.app.workspace.getLeavesOfType(STATS_VIEW_TYPE)) {
                const view = leaf.view;
                if (view instanceof StatsView) void view.reload();
            }
            // Daily limits and the deck list live in the settings.
            this.refreshStatusBar();
        }, 250);
    }

    /**
     * Study a hand-picked set of cards - the stats page's hardest list. Opens
     * the review view on exactly those cards; their schedules are untouched
     * until they are rated.
     */
    /** The normal review tab, excluding consolidation tabs. */
    private findReviewLeaf(consolidation: boolean): WorkspaceLeaf | null {
        for (const leaf of this.app.workspace.getLeavesOfType(REVIEW_VIEW_TYPE)) {
            const view = leaf.view;
            if (view instanceof ReviewView
                && view.isConsolidationSession() === consolidation) {
                return leaf;
            }
        }
        return null;
    }

    async openReviewWith(cards: CardRecord[], consolidation = false): Promise<void> {
        // Consolidation gets its own tab: opening it must never replace a
        // normal review session that is already in progress.
        if (consolidation) {
            const leaf = this.app.workspace.getLeaf('tab');
            await leaf.setViewState({ type: REVIEW_VIEW_TYPE, active: true });
            const view = leaf.view;
            if (view instanceof ReviewView) view.startExtra(cards, true);
            return;
        }

        let leaf = this.findReviewLeaf(false);
        if (!leaf) {
            leaf = this.app.workspace.getLeaf('tab');
            await leaf.setViewState({ type: REVIEW_VIEW_TYPE, active: true });
        }
        void this.app.workspace.revealLeaf(leaf);
        const view = leaf.view;
        if (view instanceof ReviewView) view.startExtra(cards, false);
    }

    /**
     * Drop the card cache and repaint every view from disk. For hand-edited
     * JSON or a sync that changed files while Obsidian was open.
     */
    async rebuildIndex(): Promise<void> {
        this.store.invalidate();
        this.reviews.invalidate();
        this.refreshStatusBar();
        for (const leaf of this.app.workspace.getLeavesOfType(BROWSE_VIEW_TYPE)) {
            const view = leaf.view;
            if (view instanceof BrowseView) void view.reload();
        }
        for (const leaf of this.app.workspace.getLeavesOfType(STATS_VIEW_TYPE)) {
            const view = leaf.view;
            if (view instanceof StatsView) void view.reload();
        }
        for (const leaf of this.app.workspace.getLeavesOfType(REVIEW_VIEW_TYPE)) {
            const view = leaf.view;
            if (view instanceof ReviewView) void view.reload();
        }
        new Notice(tt('Card index rebuilt.'));
    }

    /**
     * Re-run markdown rendering in open notes. The card badge is injected by a
     * post-processor that reads a setting, so toggling it needs a re-render
     * rather than a reload.
     */
    rerenderNotes(): void {
        for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
            const view = leaf.view;
            if (view instanceof MarkdownView && view.getMode() === 'preview') {
                view.previewMode.rerender(true);
            }
        }
    }

    /**
     * A card was saved by something other than the views - the editor split in
     * `tempEdit.ts` writes straight into the JSON. Repaint what is on screen
     * without rebuilding the review session: same card, same side.
     */
    notifyCardEdited(): void {
        if (this.cardRefreshTimer !== null) window.clearTimeout(this.cardRefreshTimer);
        this.cardRefreshTimer = window.setTimeout(() => {
            this.cardRefreshTimer = null;
            for (const leaf of this.app.workspace.getLeavesOfType(REVIEW_VIEW_TYPE)) {
                const view = leaf.view;
                if (view instanceof ReviewView) view.refreshCurrentCard();
            }
            for (const leaf of this.app.workspace.getLeavesOfType(BROWSE_VIEW_TYPE)) {
                const view = leaf.view;
                if (view instanceof BrowseView) void view.reload();
            }
        }, 300);
    }

    /** Restore today's boosts, dropping any saved under an earlier study day. */
    private restoreDailyBoosts(): void {
        const day = studyDayKey(new Date(), this.settings.dayStartHour);
        const restored = restoreLimitBoosts(
            day,
            this.settings.dailyBoostDay,
            this.settings.dailyReviewBoosts,
            this.settings.dailyNewBoosts,
        );
        this.reviewLimitBoosts = restored.review;
        this.newLimitBoosts = restored.fresh;
        this.limitBoostsDay = day;
        this.copyDailyBoostsToSettings();
    }

    /** True when the study day moved on and yesterday's boosts were cleared. */
    private expireDailyBoosts(): boolean {
        const day = studyDayKey(new Date(), this.settings.dayStartHour);
        if (this.limitBoostsDay === day && this.settings.dailyBoostDay === day) return false;
        this.reviewLimitBoosts = {};
        this.newLimitBoosts = {};
        this.limitBoostsDay = day;
        return true;
    }

    private copyDailyBoostsToSettings(): void {
        this.settings.dailyBoostDay = this.limitBoostsDay;
        this.settings.dailyReviewBoosts = { ...this.reviewLimitBoosts };
        this.settings.dailyNewBoosts = { ...this.newLimitBoosts };
    }

    private persistDailyBoosts(): void {
        this.copyDailyBoostsToSettings();
        void this.saveData(this.settings);
    }

    /**
     * "Add reviews": raise the review limit for one deck filter for today.
     * Only due cards can fill the gap, so nothing is studied early by it.
     */
    boostReviewLimit(deck: string, count: number): void {
        const amount = Math.max(1, Math.floor(count));
        this.expireDailyBoosts();
        this.reviewLimitBoosts[deck] = (this.reviewLimitBoosts[deck] ?? 0) + amount;
        this.persistDailyBoosts();
    }

    /** "Add new cards": one extra batch for one deck filter for today. */
    boostNewLimit(deck: string, count: number): void {
        const amount = Math.max(1, Math.floor(count));
        this.expireDailyBoosts();
        this.newLimitBoosts[deck] = (this.newLimitBoosts[deck] ?? 0) + amount;
        this.persistDailyBoosts();
    }

    /** A CardStore that repaints source-note badges after every saved card. */
    private createCardStore(): CardStore {
        return new CardStore(this.app, this.settings.libraryFolder, (card) => {
            const sourcePath = card.source?.path;
            if (sourcePath) this.schedulePreviewBadges(sourcePath);
        });
    }

    /** Recreate both stores after the library folder changes. */
    rebuildStores(): void {
        this.store = this.createCardStore();
        this.reviews = new ReviewStore(this.app, this.settings.libraryFolder, this.settings.dayStartHour);
        this.ocr = new OcrCache(this);
        void this.ocr.load().catch(() => undefined);
        void this.reviews.rebucketDays().catch(() => undefined);
        // Warm the new library so badges and lists see it right away.
        void this.store.list().catch(() => undefined);
    }

    // ----- Generation -----

    /**
     * A note's outline: its headings and list items, with `==highlight==`
     * turned into holes - the same convention a cloze card uses, so a note
     * written for one can produce the other.
     */
    mapTextFromNote(markdown: string): string {
        const body = markdown
            .replace(/^---\n[\s\S]*?\n---\n/, '')
            .replace(/```[\s\S]*?```/g, '');
        // Everything in the note takes part: headings and list items keep their
        // shape, and a paragraph between them becomes its own node (joined into
        // one line, so a wrapped paragraph is one node, not five).
        const outline: string[] = [];
        let paragraph: string[] = [];
        const flush = (): void => {
            if (paragraph.length === 0) return;
            outline.push(`- ${paragraph.join(' ').trim()}`);
            paragraph = [];
        };
        for (const line of body.split('\n')) {
            const trimmed = line.trim();
            if (!trimmed) {
                flush();
                continue;
            }
            if (/^#{1,6}\s/.test(trimmed) || /^\s*(?:[-*+]|\d+[.)])\s/.test(line)) {
                flush();
                outline.push(line);
                continue;
            }
            paragraph.push(trimmed);
        }
        flush();
        const text = outline.join('\n');
        // Same conversion a cloze card gets: ==text== becomes a hole, and a
        // following %%note%% becomes that hole's hint.
        return selectionToClozeText(text);
    }

    /** A selection is already an outline: same cloze conversion, line by line. */
    mapTextFromSelection(selection: string): string {
        return selectionToClozeText(selection);
    }

    async generateMapFromFile(file: TFile): Promise<void> {
        const markdown = await this.app.vault.read(file);
        const text = this.mapTextFromNote(markdown);
        if (!text.trim()) {
            new Notice(tt('No headings or list items in this note.'));
            return;
        }
        new MapPanelModal(this.app, this, file.path, undefined, text).open();
    }

    async generateMapFromNote(): Promise<void> {
        const file = this.app.workspace.getActiveFile();
        if (!file) {
            new Notice(tt('Open a note first.'));
            return;
        }
        await this.generateMapFromFile(file);
    }

    async generateFromNote(kind: 'qa' | 'cloze', clozeMode: ClozeSplitMode = 'items'): Promise<void> {
        const file = this.app.workspace.getActiveFile();
        if (!file) {
            new Notice(tt('Open a note first.'));
            return;
        }
        await this.generateFromFile(file, kind, clozeMode);
    }

    async generateFromFile(
        file: TFile,
        kind: 'qa' | 'cloze',
        clozeMode: ClozeSplitMode = 'items',
    ): Promise<void> {
        const markdown = await this.app.vault.read(file);
        await this.generateFromMarkdown(markdown, file.path, kind, undefined, clozeMode);
    }

    async generateFromSelection(clozeMode: ClozeSplitMode = 'items'): Promise<void> {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        const editor = view?.editor;
        if (!view || !editor || !view.file) {
            new Notice(tt('Open a note first.'));
            return;
        }
        const from = editor.getCursor('from').line;
        const to = editor.getCursor('to').line;
        const range: LineRange = {
            from: Math.min(from, to),
            to: Math.max(from, to),
        };
        await this.generateFromMarkdown(editor.getValue(), view.file.path, 'both', range, clozeMode);
    }

    private async generateFromMarkdown(
        markdown: string,
        path: string,
        kind: 'qa' | 'cloze' | 'both',
        range?: LineRange,
        clozeMode: ClozeSplitMode = 'items',
    ): Promise<void> {
        const drafts: CardDraft[] = [];
        if (kind === 'qa' || kind === 'both') {
            drafts.push(...extractMarkedHeadings(markdown, this.settings.markerSymbol, range));
        }
        if (kind === 'cloze' || kind === 'both') {
            // In mixed generation, highlights inside marked-heading Q&A
            // sections belong to the Q&A card only and must not become cloze.
            const excluded = kind === 'both'
                ? markedHeadingRanges(markdown, this.settings.markerSymbol)
                : [];
            drafts.push(...extractClozeLists(markdown, range, clozeMode, excluded));
        }

        if (drafts.length === 0) {
            const hint = kind === 'qa'
                ? `No marked heading found (a heading containing "${this.settings.markerSymbol}").`
                : 'No list with ==highlights== found.';
            new Notice(hint);
            return;
        }
        new CardPreviewModal(this.app, drafts, path, this).open();
    }

    // ----- Manual panels -----

    async newCard(): Promise<void> {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        // Defensive: some editor implementations return a selection object
        // instead of a string, which used to be pasted as "[object Object]".
        const rawSelection = view?.editor?.getSelection();
        const selection = typeof rawSelection === 'string' ? rawSelection : '';
        new CardTypeModal(this.app, this, view?.file?.path ?? '', selection).open();
    }

    /** File right-click: marked heading sections only, edited in Markdown first. */
    async newQaCardFromFile(file: TFile): Promise<void> {
        const markdown = await this.app.vault.read(file);
        const scopes = extractMarkedHeadingScopes(markdown, this.settings.markerSymbol);
        if (scopes.length === 0) {
            new Notice(`No marked heading found (a heading containing "${this.settings.markerSymbol}").`);
            return;
        }
        const now = new Date().toISOString();
        const draft: CardRecord = {
            id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            type: 'qa',
            deck: this.settings.defaultDeck || 'default',
            front: scopes.join('\n\n'),
            back: '',
            source: { path: file.path },
            tags: [],
            created: now,
            updated: now,
        };
        let previewed = false;
        void this.tempEdit.openDraft(draft, 'markdown', {
            onText: async (text, final) => {
                if (!final || previewed) return;
                const drafts = extractMarkedHeadings(text, this.settings.markerSymbol);
                if (drafts.length === 0) {
                    new Notice(`No marked heading found (a heading containing "${this.settings.markerSymbol}").`);
                    return;
                }
                previewed = true;
                new CardPreviewModal(
                    this.app,
                    drafts,
                    file.path,
                    this,
                    draft.deck,
                    draft.tags,
                ).open();
            },
        });
    }

    async newIndependentClozeFromFile(file: TFile): Promise<void> {
        await this.openClozeFileDraft(file, 'items');
    }

    async newGroupedClozeFromFile(file: TFile): Promise<void> {
        await this.openClozeFileDraft(file, 'groups');
    }

    /**
     * File-level cloze creation: open only the highlighted scopes (top-level
     * list items or lowest heading sections), not the whole note, in temporary
     * Markdown. Done turns the edited text back into scoped drafts for preview.
     */
    private async openClozeFileDraft(file: TFile, mode: ClozeSplitMode): Promise<void> {
        const markdown = await this.app.vault.read(file);
        const scopes = extractClozeScopes(markdown);
        if (scopes.length === 0) {
            new Notice(tt('No list with ==highlights== found.'));
            return;
        }
        const initial = scopes.map((scope) => selectionToGroupedClozeText(scope)).join('\n\n');
        const now = new Date().toISOString();
        const draft: CardRecord = {
            id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            type: 'cloze',
            deck: this.settings.defaultDeck || 'default',
            front: '',
            back: '',
            clozeText: initial,
            source: { path: file.path },
            tags: [],
            created: now,
            updated: now,
        };
        let previewed = false;
        void this.tempEdit.openDraft(draft, 'clozeText', {
            onText: async (text, final) => {
                if (!final || previewed) return;
                const drafts = extractClozeScopeDrafts(text, mode);
                if (drafts.length === 0) {
                    new Notice(tt('No list with ==highlights== found.'));
                    return;
                }
                previewed = true;
                new CardPreviewModal(
                    this.app,
                    drafts,
                    file.path,
                    this,
                    draft.deck,
                    draft.tags,
                ).open();
            },
        }, undefined, 'file');
    }

    /** Command: Q&A panel from the selected text of the active note. */
    newQaCardFromSelection(): void {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        const rawSelection = view?.editor?.getSelection();
        const selection = typeof rawSelection === 'string' ? rawSelection : '';
        if (!selection.trim()) {
            new Notice(tt('Select some lines first.'));
            return;
        }
        if (!view?.file) {
            new Notice(tt('Open a note first.'));
            return;
        }
        this.openQaCardFromSelection(selection, view.file.path);
    }

    /** Command: cloze cards from the selected text of the active note. */
    newClozeCardFromSelection(mode: ClozeSplitMode = 'items'): void {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        const rawSelection = view?.editor?.getSelection();
        const selection = typeof rawSelection === 'string' ? rawSelection : '';
        if (!selection.trim()) {
            new Notice(tt('Select some lines first.'));
            return;
        }
        if (!view?.file) {
            new Notice(tt('Open a note first.'));
            return;
        }
        if (mode === 'groups') this.openGroupedClozeFromSelection(selection, view.file.path);
        else this.openIndependentClozeFromSelection(selection, view.file.path);
    }

    /**
     * Reading cards follow the same granularity as regular cards: generate
     * Q&A from marked headings and cloze from unmarked highlights, preview the
     * drafts, then downgrade the created cards into reading cards.
     */
    private generateReadingDrafts(markdown: string, path: string, range?: LineRange): void {
        const drafts: CardDraft[] = [
            ...extractMarkedHeadings(markdown, this.settings.markerSymbol, range),
            ...extractClozeLists(
                markdown,
                range,
                'items',
                markedHeadingRanges(markdown, this.settings.markerSymbol),
            ),
        ];
        if (drafts.length === 0) {
            new Notice(tt('No marked heading or ==highlight== found.'));
            return;
        }
        new CardPreviewModal(this.app, drafts, path, this, undefined, undefined, true).open();
    }

    /** Command / selection menu: reading cards from the selected text. */
    openReadingCardFromSelection(selection?: string, sourcePath?: string): void {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        const raw = selection ?? view?.editor?.getSelection();
        const text = typeof raw === 'string' ? raw : '';
        if (!text.trim()) {
            new Notice(tt('Select some lines first.'));
            return;
        }
        const path = sourcePath ?? view?.file?.path ?? '';
        this.generateReadingDrafts(text, path);
    }

    /** Command / file menu: reading cards from a whole note. */
    async newReadingCardFromFile(file: TFile): Promise<void> {
        const markdown = await this.app.vault.read(file);
        this.generateReadingDrafts(markdown, file.path);
    }

    async generateReadingFromNote(): Promise<void> {
        const file = this.app.workspace.getActiveFile();
        if (!file) {
            new Notice(tt('Open a note first.'));
            return;
        }
        await this.newReadingCardFromFile(file);
    }

    openQaCardFromSelection(selection: string, sourcePath: string): void {
        const { front, back } = splitHeadingSelection(selection);
        this.openTextCardDraft('qa', sourcePath, front, back, '');
    }

    /**
     * New text cards open in the same scratch Markdown split as an existing
     * card, so links, math and live preview look like the review screen. The
     * card is created when Done (or Back to panel) commits the split; closing
     * the split with its X discards the draft.
     */
    private openTextCardDraft(
        field: 'qa' | 'clozeText',
        sourcePath: string,
        front: string,
        back: string,
        clozeText: string,
        clozeMode: 'groups' | 'items' = 'groups',
    ): void {
        const now = new Date().toISOString();
        const draft: CardRecord = {
            id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            type: field === 'qa' ? 'qa' : 'cloze',
            deck: this.settings.defaultDeck || 'default',
            front,
            back,
            clozeText,
            source: { path: sourcePath },
            tags: [],
            created: now,
            updated: now,
        };
        let saved = false;
        let previewed = false;

        void this.tempEdit.openDraft(draft, field, {
            onText: async (text, final) => {
                if (!final || saved) return;

                if (field === 'qa') {
                    const parts = splitQa(text);
                    if (!parts || !parts.front || !parts.back) {
                        new Notice(tt('Both the question and the answer are required.'));
                        return;
                    }
                    const card = this.createQaCard(
                        parts.front,
                        parts.back,
                        sourcePath,
                        draft.deck,
                    );
                    card.tags = [...draft.tags];
                    if (!await this.store.save(card)) return;
                    saved = true;
                    new Notice(tt('Card saved.'));
                    return;
                }

                if (clozeMode === 'items') {
                    if (previewed) return;
                    const drafts = extractIndependentClozeDrafts(text);
                    if (drafts.length === 0) {
                        new Notice(tt('No list with ==highlights== found.'));
                        return;
                    }
                    previewed = true;
                    new CardPreviewModal(
                        this.app,
                        drafts,
                        sourcePath,
                        this,
                        draft.deck,
                        draft.tags,
                    ).open();
                    return;
                }

                if (clozeGroups(text).length === 0) {
                    new Notice(tt('No mask found - wrap some text in {{c1::...}} first.'));
                    return;
                }
                const cards = this.createClozeCards(text, sourcePath, undefined, draft.deck);
                let made = 0;
                for (const card of cards) {
                    card.tags = [...draft.tags];
                    if (await this.store.save(card)) made++;
                }
                if (made === 0) return;
                saved = true;
                new Notice(made === 1
                    ? tt('Card saved.')
                    : ttf('Saved {count} card(s).', { count: made }));
            },
        });
    }

    /**
     * One card per list item. The list is edited in temporary Markdown first;
     * Done opens the usual preview so items can still be picked.
     */
    openIndependentClozeFromSelection(selection: string, sourcePath: string): void {
        this.openTextCardDraft(
            'clozeText',
            sourcePath,
            '',
            '',
            selectionToGroupedClozeText(selection),
            'items',
        );
    }

    /** One cloze text with c1/c2/c3 groups; each group becomes a card. */
    openGroupedClozeFromSelection(selection: string, sourcePath: string): void {
        this.openTextCardDraft(
            'clozeText',
            sourcePath,
            '',
            '',
            selectionToGroupedClozeText(selection),
        );
    }

    /**
     * Image occlusion card: use the given image, or pull one from the
     * clipboard (a screenshot, for example) and save it into the library.
     */
    /**
     * Image occlusion from the editor without touching any menu: put the
     * cursor on (or select) an image embed and run the command.
     */
    async occlusionFromCursor(): Promise<void> {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        const editor = view?.editor;
        if (!view || !editor || !view.file) {
            new Notice(tt('Open a note first.'));
            return;
        }
        const selection = editor.getSelection();
        const text = selection || editor.getLine(editor.getCursor().line);
        const path = this.imagePathFromMarkdown(text, view.file.path);
        if (!path) {
            new Notice(tt('No image on this line. Put the cursor on an ![[image]] line, or select the image embed.'));
            return;
        }
        new ImagePanelModal(this.app, this, path, view.file.path).open();
    }

    /** First image embed in a piece of Markdown, resolved to a vault path. */
    private imagePathFromMarkdown(text: string, sourcePath: string): string | null {
        // ![[image.png]] / ![[image.png|300]]
        const wiki = /!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/.exec(text);
        if (wiki) {
            const dest = this.app.metadataCache.getFirstLinkpathDest(wiki[1].trim(), sourcePath);
            return dest ? dest.path : null;
        }
        // ![alt](path)
        const markdown = /!\[[^\]]*\]\(([^)]+)\)/.exec(text);
        if (markdown) {
            const dest = this.app.metadataCache.getFirstLinkpathDest(markdown[1].trim(), sourcePath);
            return dest ? dest.path : null;
        }
        return null;
    }

    async newImageCard(imagePath?: string): Promise<void> {
        const path = imagePath ?? await this.clipboardImagePath();
        if (!path) {
            new Notice(tt('Put an image on the clipboard first, or right-click an image in a note.'));
            return;
        }
        new ImagePanelModal(this.app, this, path, this.app.workspace.getActiveFile()?.path ?? '').open();
    }

    /**
     * Read an image from the system clipboard and copy it into the library.
     * Returns null when the clipboard holds no image (or the browser refuses
     * permission - the caller offers Ctrl+V and a file picker instead).
     */
    async clipboardImagePath(): Promise<string | null> {
        try {
            const items = await navigator.clipboard.read();
            for (const item of items) {
                const type = item.types.find((entry) => entry.startsWith('image/'));
                if (!type) continue;
                const blob = await item.getType(type);
                return await this.writeLibraryImage(await blob.arrayBuffer(), type.split('/')[1] ?? 'png');
            }
        } catch {
            // No clipboard permission or no image - handled by the caller.
        }
        return null;
    }

    /** Copy a picked image file into the library. Null when it cannot be written. */
    async importImageFile(file: File): Promise<string | null> {
        try {
            const ext = (file.name.split('.').pop() ?? 'png').toLowerCase();
            return await this.writeLibraryImage(await file.arrayBuffer(), ext);
        } catch {
            return null;
        }
    }

    private async writeLibraryImage(buffer: ArrayBuffer, ext: string): Promise<string> {
        const dir = normalizePath(`${this.settings.libraryFolder}/images`);
        if (!this.app.vault.getAbstractFileByPath(dir)) {
            await this.app.vault.createFolder(dir);
        }
        const safeExt = ext.replace(/[^a-z0-9]/gi, '') || 'png';
        const path = normalizePath(`${dir}/${Date.now()}.${safeExt}`);
        await this.app.vault.createBinary(path, buffer);
        return path;
    }

    /**
     * Turn an app:// image URL back into a vault path.
     *
     * Obsidian serves images as app://<vault-hash>/<ABSOLUTE file path>?<mtime>,
     * e.g. app://4999.../F:/Vault/Note/Pasted image 1.png?179472. The absolute
     * path has to be trimmed to the vault root before it means anything to
     * getAbstractFileByPath.
     */
    private vaultPathFromImageSrc(src: string): string | null {
        try {
            const url = new URL(src);
            if (url.protocol !== 'app:') return null;
            const absolute = decodeURIComponent(url.pathname).replace(/^\/+/, '');

            let relative = absolute;
            const adapter = this.app.vault.adapter;
            if (adapter instanceof FileSystemAdapter) {
                const base = adapter.getBasePath().replace(/\\/g, '/').replace(/\/+$/, '');
                if (absolute.startsWith(base + '/')) {
                    relative = absolute.slice(base.length + 1);
                }
            }

            return this.app.vault.getAbstractFileByPath(relative) ? relative : null;
        } catch {
            return null;
        }
    }

    /**
     * The review view a command should act on. Prefer the active tab; with
     * one review tab open (the normal case) a command run from the command
     * palette still finds it.
     */
    private currentReviewView(): ReviewView | null {
        const active = this.app.workspace.getActiveViewOfType(ReviewView);
        if (active) return active;
        const leaves = this.app.workspace.getLeavesOfType(REVIEW_VIEW_TYPE);
        if (leaves.length === 1 && leaves[0].view instanceof ReviewView) {
            return leaves[0].view;
        }
        return null;
    }

    private requireReviewView(): ReviewView | null {
        const view = this.currentReviewView();
        if (!view) new Notice(tt('Open the review view first.'));
        return view;
    }

    async openReview(): Promise<void> {
        let leaf = this.findReviewLeaf(false);
        if (!leaf) {
            // Main area tab - reviewing is a primary activity, not a sidebar.
            leaf = this.app.workspace.getLeaf('tab');
            await leaf.setViewState({ type: REVIEW_VIEW_TYPE, active: true });
        }
        void this.app.workspace.revealLeaf(leaf);
        const view = leaf.view;
        if (view instanceof ReviewView) await view.reload();
    }

    async openBrowse(cardId?: string): Promise<void> {
        let leaf: WorkspaceLeaf | null = this.app.workspace.getLeavesOfType(BROWSE_VIEW_TYPE)[0] ?? null;
        if (!leaf) {
            leaf = this.app.workspace.getLeaf('tab');
            await leaf.setViewState({ type: BROWSE_VIEW_TYPE, active: true });
        }
        await this.app.workspace.revealLeaf(leaf);
        const view = leaf.view;
        if (!(view instanceof BrowseView)) return;
        await view.reload();
        if (cardId) view.selectCard(cardId);
    }

    private schedulePreviewBadges(sourcePath: string): void {
        if (!sourcePath || this.unloaded) return;
        const pending = this.previewBadgeTimers.get(sourcePath);
        if (pending !== undefined) window.clearTimeout(pending);
        // Coalesce a bulk import (hundreds of saves) into one decoration pass
        // per note, while still updating an open reading view almost at once.
        const timer = window.setTimeout(() => {
            this.previewBadgeTimers.delete(sourcePath);
            this.decoratePreviewsForPath(sourcePath);
        }, 50);
        this.previewBadgeTimers.set(sourcePath, timer);
    }

    private decoratePreviewsForPath(sourcePath: string): void {
        if (this.unloaded || !this.settings.showCardBadge) return;
        if (this.store.cardsForPath(sourcePath).length === 0) return;
        this.app.workspace.iterateAllLeaves((leaf) => {
            const view = leaf.view;
            if (!(view instanceof MarkdownView)) return;
            if (view.file?.path !== sourcePath || view.getMode() !== 'preview') return;
            const root = view.contentEl.querySelector<HTMLElement>('.markdown-preview-view');
            if (!root) return;
            this.observePreviewRoot(root, sourcePath);
            this.decoratePreviewRoot(root, sourcePath);
        });
    }

    private observePreviewRoot(root: HTMLElement, sourcePath: string): void {
        if (this.previewObservers.has(root)) return;
        const target = root.querySelector<HTMLElement>('.markdown-preview-sizer') ?? root;
        const observer = new MutationObserver(() => {
            if (!root.isConnected) {
                observer.disconnect();
                this.activePreviewObservers.delete(observer);
                this.previewObservers.delete(root);
                return;
            }
            this.schedulePreviewBadges(sourcePath);
        });
        observer.observe(target, { childList: true, subtree: true });
        this.previewObservers.set(root, { observer, sourcePath });
        this.activePreviewObservers.add(observer);
    }

    /**
     * Add one source badge per rendered block in the currently attached
     * reading-view DOM. Runs whenever the virtualized view attaches chunks or
     * the note re-renders, so scrolled-in sections get badges too.
     */
    private decoratePreviewRoot(root: HTMLElement, sourcePath: string): void {
        if (!root.isConnected || !this.settings.showCardBadge) return;
        if (root.closest('.fakecard-card-viewer')) return;
        const cards = this.store.cardsForPath(sourcePath);
        if (cards.length === 0) return;

        // Keep one badge per card even if Obsidian keeps a cached wrapper
        // around and attaches it again later.
        const badged = new Set<string>();
        for (const existing of Array.from(root.querySelectorAll<HTMLElement>('.fakecard-source-badge'))) {
            const ids = (existing.getAttribute('data-fakecard-cards') ?? '').split(',').filter(Boolean);
            if (ids.length === 0 || ids.some((id) => badged.has(id))) {
                existing.remove();
                continue;
            }
            for (const id of ids) badged.add(id);
        }
        const unbadged = cards.filter((card) => !badged.has(card.id));
        if (unbadged.length === 0) return;

        for (const { target, cards: targetCards } of findSourceTargets(root, unbadged)) {
            if (targetCards.length === 0) continue;
            const ordered = [...targetCards];
            ordered.sort((a, b) => {
                if (a.type === 'map' && b.type === 'map' && a.mapGroupId && a.mapGroupId === b.mapGroupId) {
                    return (a.mapGroup ?? 0) - (b.mapGroup ?? 0);
                }
                return 0;
            });
            const ids = ordered.map((card) => card.id);
            const label = ids.length > 1
                ? ttf('This block has {count} cards', { count: ids.length })
                : tt('fakecard: this block has cards');
            const onlyImages = ordered.every((card) => card.type === 'image');
            const badge = target.createSpan({
                cls: onlyImages ? 'fakecard-source-badge is-image' : 'fakecard-source-badge',
                text: ids.length > 1 ? `📇 ${ids.length}` : '📇',
                attr: {
                    'aria-label': label,
                    'data-fakecard-cards': ids.join(','),
                },
            });
            badge.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                void this.openCardPreview(ids);
            });
        }
    }

    /** Open the read-only card preview for one or several cards from a block. */
    async openCardPreview(cardIds: readonly string[]): Promise<void> {
        const wanted = new Set(cardIds);
        if (wanted.size === 0) return;
        const byId = new Map((await this.store.list()).map((card) => [card.id, card]));
        const live: CardRecord[] = [];
        const seen = new Set<string>();
        for (const id of cardIds) {
            if (seen.has(id)) continue;
            seen.add(id);
            const card = byId.get(id);
            if (card) live.push(card);
        }
        if (live.length === 0) {
            new Notice(tt('Card not found - it may have been deleted.'));
            return;
        }
        new CardReadOnlyModal(this.app, this, live).open();
    }

    async openStats(): Promise<void> {
        let leaf: WorkspaceLeaf | null = this.app.workspace.getLeavesOfType(STATS_VIEW_TYPE)[0] ?? null;
        if (!leaf) {
            leaf = this.app.workspace.getLeaf('tab');
            await leaf.setViewState({ type: STATS_VIEW_TYPE, active: true });
        }
        void this.app.workspace.revealLeaf(leaf);
        const view = leaf.view;
        if (view instanceof StatsView) await view.reload();
    }

    /**
     * Switch the page a fakecard tab shows (the nav strip below Statistics /
     * Browse). An already-open page is revealed and refreshed instead, so a
     * review session living in its own tab survives navigation.
     */
    async navigateTo(page: FakeCardPage, from: WorkspaceLeaf): Promise<void> {
        const type = page === 'stats'
            ? STATS_VIEW_TYPE
            : page === 'browse'
                ? BROWSE_VIEW_TYPE
                : REVIEW_VIEW_TYPE;

        const existing = type === REVIEW_VIEW_TYPE
            ? this.findReviewLeaf(false)
            : this.app.workspace.getLeavesOfType(type)[0] ?? null;
        if (existing && existing !== from) {
            void this.app.workspace.revealLeaf(existing);
            const view = existing.view;
            if (view instanceof StatsView) await view.reload();
            else if (view instanceof BrowseView) await view.reload();
            else if (view instanceof ReviewView) await view.reload();
            return;
        }

        // Replace the current tab: the nav is one surface, not a tab factory.
        await from.setViewState({ type, active: true });
    }

    // ----- External import -----

    async importFromClipboard(): Promise<void> {
        return importFromClipboardImpl(this);
    }

    async cleanOrphans(): Promise<void> {
        return cleanOrphansImpl(this);
    }

    async buildExamPlan(plan?: ExamPlanConfig): Promise<void> {
        return buildExamPlanImpl(this, plan);
    }

    async cleanGraduated(): Promise<void> {
        return cleanGraduatedImpl(this);
    }

    async exportCardsCsv(): Promise<void> {
        return exportCardsCsvImpl(this);
    }

    async exportCards(): Promise<void> {
        return exportCardsImpl(this);
    }

    importApkgFile(): void {
        importApkgFileImpl(this);
    }

    async handleProtocol(params: Record<string, string>): Promise<void> {
        const raw = params.data ?? params.cards;
        if (!raw) {
            new Notice(tt('fakecard: missing "data" parameter.'));
            return;
        }
        try {
            const count = await importCardJsonImpl(this, raw);
            new Notice(ttf('Imported {count} card(s).', { count }));
        } catch {
            new Notice(tt('fakecard: the data is not valid card JSON.'));
        }
    }

    async importCardJson(jsonText: string): Promise<number> {
        return importCardJsonImpl(this, jsonText);
    }

    // ----- Card factories -----

    createQaCard(front: string, back: string, sourcePath: string, deck = this.settings.defaultDeck || 'default', heading?: string): CardRecord {
        const now = new Date().toISOString();
        return {
            id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            type: 'qa',
            deck,
            front,
            back,
            source: { path: sourcePath, snapshot: front.slice(0, 80), heading },
            tags: [],
            created: now,
            updated: now,
        };
    }

    createReadingCard(front: string, sourcePath: string, deck = this.settings.defaultDeck || 'default'): CardRecord {
        const now = new Date().toISOString();
        return {
            id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            type: 'read',
            deck,
            front,
            back: '',
            source: { path: sourcePath, snapshot: front.slice(0, 80) },
            tags: [],
            created: now,
            updated: now,
        };
    }

    /**
     * One card PER mask group, the way Anki does it: each group gets its own
     * id, its own FSRS state and its own due date. A group that is easier than
     * another therefore schedules independently.
     */
    createImageCards(image: CardImage, sourcePath: string): CardRecord[] {
        const now = new Date().toISOString();
        const embed = `![[${image.path}]]`;
        return image.groups.map((group) => ({
            id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            type: 'image' as const,
            deck: this.settings.defaultDeck || 'default',
            front: embed,
            back: embed,
            image: {
                path: image.path,
                groups: [group],
                ...(image.zoom !== undefined ? { zoom: image.zoom } : {}),
                ...(image.charBox ? { charBox: { ...image.charBox } } : {}),
            },
            source: { path: sourcePath, snapshot: image.path },
            tags: [],
            created: now,
            updated: now,
        }));
    }

    /**
     * One card PER cloze group (Anki model). All cards share the same
     * clozeText and a common clozeGroupId; each asks only its own group and
     * schedules independently.
     */
    createClozeCards(clozeText: string, sourcePath: string, sourceText?: string, deck = this.settings.defaultDeck || 'default'): CardRecord[] {
        // Accept ==highlight== from external tools; normalize to Anki syntax.
        const normalized = clozeText.includes('{{c')
            ? clozeText
            : highlightToCloze(clozeText, 1);

        const groups = clozeGroups(normalized);
        const wanted = groups.length > 0 ? groups : [1];
        const groupId = `g_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const now = new Date().toISOString();
        const fullText = renderCloze(normalized, new Set<number>());

        return wanted.map((group) => ({
            id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            type: 'cloze' as const,
            deck,
            front: renderCloze(normalized, new Set([group])),
            back: fullText,
            clozeText: normalized,
            clozeGroupId: groupId,
            clozeGroup: group,
            source: { path: sourcePath, snapshot: sourceText ?? normalized.slice(0, 80) },
            tags: [],
            created: now,
            updated: now,
        }));
    }

    /**
     * One card per hole group of an outline, exactly like a cloze card: the map
     * text is the single source of truth, `front`/`back` are derived for search
     * and export, and each card asks only its own group.
     */
    createMapCards(mapText: string, sourcePath: string, sourceText?: string, deck = this.settings.defaultDeck || 'default'): CardRecord[] {
        const root = parseOutline(mapText);
        const groups = outlineGroups(root);
        const wanted = groups.length > 0 ? groups : [1];
        const now = new Date().toISOString();
        const plain = mapText.replace(/\{\{c\d+::([\s\S]*?)(?:::[^}]*?)?\}\}/g, '$1');

        return wanted.map((group) => ({
            id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            type: 'map' as const,
            deck,
            front: plain,
            back: plain,
            mapText,
            mapGroup: group,
            source: { path: sourcePath, snapshot: sourceText ?? mapText.slice(0, 80) },
            tags: [],
            created: now,
            updated: now,
        }));
    }

    /**
     * Rewrite a whole map: every card cut from it shares `mapGroupId`, so an
     * edit that adds c3 or drops c2 has to change the set of cards, not just the
     * text of the one being edited.
     */
    /** Deck and tags are properties of the whole map, not of one of its cards. */
    async applyMapMeta(card: CardRecord, deck: string, tags: string[]): Promise<boolean> {
        const all = await this.store.list();
        const groupId = card.mapGroupId;
        let ok = true;
        for (const entry of all) {
            if (entry.type !== 'map') continue;
            const sameMap = groupId ? entry.mapGroupId === groupId : entry.id === card.id;
            if (!sameMap) continue;
            entry.deck = deck;
            entry.tags = [...tags];
            entry.updated = new Date().toISOString();
            if (!await this.store.save(entry)) ok = false;
        }
        return ok;
    }

    async syncMapGroup(card: CardRecord, mapText: string): Promise<boolean> {
        return syncMapGroupImpl(this, card, mapText);
    }

    async saveImageGroups(
        sourceCard: CardRecord,
        image: CardImage,
        plan: Array<{ oldId: number; group: ImageGroup }>,
        sourcePath: string,
    ): Promise<boolean> {
        return saveImageGroupsImpl(this, sourceCard, image, plan, sourcePath);
    }

    createCards(draft: CardDraft, sourcePath: string): CardRecord[] {
        if (draft.type === 'cloze' && draft.clozeText) {
            if (draft.clozeGroup !== undefined) {
                return [this.createClozeGroupCard(draft, sourcePath)];
            }
            return this.createClozeCards(draft.clozeText, sourcePath, draft.sourceText);
        }
        return [this.createQaCard(draft.front, draft.back, sourcePath, 'default', draft.heading)];
    }

    /** One group from a grouped cloze text; siblings share `clozeGroupId`. */
    private createClozeGroupCard(draft: CardDraft, sourcePath: string): CardRecord {
        const clozeText = draft.clozeText ?? '';
        const group = draft.clozeGroup ?? 1;
        const now = new Date().toISOString();
        return {
            id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            type: 'cloze',
            deck: this.settings.defaultDeck || 'default',
            front: renderCloze(clozeText, new Set([group])),
            back: draft.back,
            clozeText,
            clozeGroupId: draft.clozeGroupId ?? `g_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            clozeGroup: group,
            source: {
                path: sourcePath,
                snapshot: draft.sourceText ?? clozeText.slice(0, 80),
            },
            tags: [],
            created: now,
            updated: now,
        };
    }

    async syncClozeGroup(card: CardRecord, clozeText: string): Promise<boolean> {
        return syncClozeGroupImpl(this, card, clozeText);
    }
}

class CardTypeModal extends Modal {
    constructor(
        app: App,
        private plugin: FakeCardPlugin,
        private sourcePath: string,
        // Not `selection`: Obsidian's Modal already uses that name for the DOM
        // selection it restores on close, and `open()` overwrites the value.
        private selectionText: string,
    ) {
        super(app);
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.createEl('h2', { text: tt('New card') });
        contentEl.createEl('p', { cls: 'fakecard-help', text: tt('Pick a card type. The editor opens next.') });

        const list = contentEl.createDiv({ cls: 'fakecard-preview' });

        const row = (title: string, desc: string, onClick: () => void) => {
            const item = list.createDiv({ cls: 'fakecard-preview-row fakecard-clickable' });
            const body = item.createDiv({ cls: 'fakecard-preview-body' });
            body.createDiv({ cls: 'fakecard-preview-front', text: title });
            body.createDiv({ cls: 'fakecard-preview-back', text: desc });
            item.addEventListener('click', onClick);
        };

        row(tt('Q&A'), tt('Question on the front, answer on the back.'), () => {
            this.close();
            this.plugin.openQaCardFromSelection(this.selectionText, this.sourcePath);
        });

        row(
            tt('Cloze: independent list items'),
            tt('Each first-level list item becomes its own card (nested items stay inside it). This is the default when generating from a note.'),
            () => {
                this.close();
                this.plugin.openIndependentClozeFromSelection(this.selectionText, this.sourcePath);
            },
        );

        row(
            tt('Cloze: one text with groups'),
            tt('Keep c1/c2/c3 groups in one text. Each first-level list item is one group (nested items share it); each group becomes its own review card.'),
            () => {
                this.close();
                this.plugin.openGroupedClozeFromSelection(this.selectionText, this.sourcePath);
            },
        );

        row(tt('Mind map'), tt('Paste an outline - headings and list items become a map, {{c1::...}} the masks.'), () => {
            this.close();
            // Highlights become holes and a following %%note%% becomes that
            // hole's hint, exactly as for a cloze card.
            new MapPanelModal(
                this.app,
                this.plugin,
                this.sourcePath,
                undefined,
                selectionToClozeText(this.selectionText),
            ).open();
        });

        row(tt('Image occlusion'), tt('Draw mask groups on an image (from the clipboard, or right-click any image).'), () => {
            this.close();
            void this.plugin.newImageCard();
        });

        row(tt('Create a reading card'), tt('Read on schedule without answering or flipping; mark key points with ==highlights==.'), () => {
            this.close();
            if (this.selectionText.trim()) {
                this.plugin.openReadingCardFromSelection(this.selectionText, this.sourcePath);
            } else {
                openReadTransition({
                    plugin: this.plugin,
                    mode: 'create',
                    sourcePath: this.sourcePath,
                });
            }
        });
    }

    onClose(): void {
        this.contentEl.empty();
    }
}

class CardPreviewModal extends Modal {
    private renderComponent: Component | null = null;
    private deckEl!: HTMLSelectElement;
    private tagsEl!: HTMLInputElement;

    constructor(
        app: App,
        private drafts: CardDraft[],
        private sourcePath: string,
        private plugin: FakeCardPlugin,
        private deck?: string,
        private tags?: string[],
        private asReading = false,
    ) {
        super(app);
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.createEl('h2', { text: ttf('Preview {count} card(s)', { count: this.drafts.length }) });
        this.renderComponent = new Component();
        this.renderComponent.load();

        const selected = new Set<number>(this.drafts.map((_, index) => index));
        const list = contentEl.createDiv({ cls: 'fakecard-preview' });

        this.drafts.forEach((draft, index) => {
            const row = list.createDiv({ cls: 'fakecard-preview-row' });

            const checkbox = row.createEl('input');
            checkbox.type = 'checkbox';
            checkbox.checked = true;
            checkbox.addEventListener('change', () => {
                if (checkbox.checked) selected.add(index);
                else selected.delete(index);
            });

            const body = row.createDiv({ cls: 'fakecard-preview-body fakecard-rendered-preview-body' });
            body.createDiv({
                cls: 'fakecard-preview-type',
                text: this.asReading
                    ? (draft.type === 'qa'
                        ? tt('Reading card (heading form)')
                        : tt('Reading card (cloze form)'))
                    : (draft.type === 'qa' ? tt('Q&A') : tt('Cloze')),
            });
            const preview = body.createDiv({ cls: 'fakecard-preview-card' });
            this.renderPreviewSide(preview, draft, false);
            this.renderPreviewSide(preview, draft, true);
        });

        contentEl.createEl('label', { cls: 'fakecard-field-label', text: tt('Deck') });
        const deckRow = contentEl.createDiv({ cls: 'fakecard-deck-row' });
        this.deckEl = deckRow.createEl('select', { cls: 'dropdown' });
        deckRow.createEl('button', {
            cls: 'fakecard-deck-new',
            text: tt('Manage decks'),
        }).addEventListener('click', () => {
            openDeckManagerModal(this.app, this.plugin, {
                selected: this.deckEl.value,
                onChange: (change) => this.renderDeckOptions(change.decks, change.selected),
            });
        });
        void this.fillDeckOptions(this.deck ?? this.plugin.settings.defaultDeck ?? 'default');

        contentEl.createEl('label', { cls: 'fakecard-field-label', text: tt('Tags') });
        this.tagsEl = contentEl.createEl('input', { cls: 'fakecard-tags-input' });
        this.tagsEl.type = 'text';
        this.tagsEl.placeholder = tt('tag1, tag2');
        this.tagsEl.value = (this.tags ?? []).join(', ');

        new Setting(contentEl).addButton((button) => button
            .setButtonText(tt('Create cards'))
            .setCta()
            .onClick(async () => {
                let created = 0;
                const flow = this.asReading ? new ReadCardFlow(this.plugin) : null;
                const deck = this.deckEl.value || this.deck;
                const tags = parseTags(this.tagsEl.value);
                for (const index of selected) {
                    const draft = this.drafts[index];
                    const cards = this.plugin.createCards(draft, this.sourcePath);
                    for (const card of cards) {
                        if (deck) card.deck = deck;
                        card.tags = tags.length > 0 ? [...tags] : [...(this.tags ?? [])];
                        await this.plugin.store.save(card);
                    }
                    if (flow) {
                        // A marked-heading Q&A section keeps its own highlights;
                        // a cloze draft turns its holes back into highlights.
                        const readingText = draft.type === 'qa'
                            ? draft.back
                            : clozeToHighlights(draft.clozeText ?? draft.sourceText ?? '');
                        const byGroup = new Map<string, CardRecord[]>();
                        for (const card of cards) {
                            const key = card.clozeGroupId ?? card.id;
                            if (!byGroup.has(key)) byGroup.set(key, []);
                            byGroup.get(key)!.push(card);
                        }
                        for (const group of byGroup.values()) {
                            const [first, ...siblings] = group;
                            if (await flow.downgrade(first, readingText, siblings)) created++;
                        }
                    } else {
                        created += cards.length;
                    }
                }
                new Notice(ttf('Created {count} card(s).', { count: created }));
                this.close();
            }));
    }

    private async fillDeckOptions(selected: string): Promise<void> {
        const decks = await this.plugin.store.loadDecks();
        this.renderDeckOptions(decks, selected);
    }

    private renderDeckOptions(decks: string[], selected: string): void {
        if (!this.deckEl?.isConnected) return;
        const names = decks.includes(selected) ? decks : [...decks, selected];
        this.deckEl.empty();
        for (const deck of names) {
            const option = this.deckEl.createEl('option');
            option.value = deck;
            option.textContent = deckDisplayName(deck);
        }
        this.deckEl.value = names.includes(selected) ? selected : (names[0] ?? 'default');
    }

    /** One side of a draft preview, rendered the same way as the review view. */
    private renderPreviewSide(parent: HTMLElement, draft: CardDraft, back: boolean): void {
        const side = parent.createDiv({
            cls: back ? 'fakecard-preview-side is-back' : 'fakecard-preview-side',
        });
        side.createDiv({
            cls: 'fakecard-preview-side-label',
            text: back ? tt('Back') : tt('Front'),
        });
        const content = side.createDiv({ cls: 'fakecard-preview-markdown markdown-rendered' });
        const cloze = draft.type === 'cloze' && draft.clozeText ? draft.clozeText : null;
        let text = back ? draft.back : draft.front;
        if (cloze) {
            if (back) {
                text = renderClozeHtml(cloze, new Set<number>());
            } else {
                const groups = clozeGroups(cloze);
                const asked = draft.clozeGroup ?? groups[0] ?? 1;
                text = renderClozeHtml(cloze, new Set([asked]), asked);
            }
        }
        const component = this.renderComponent;
        if (!component) return;
        void MarkdownRenderer.render(this.app, text, content, this.sourcePath, component)
            .then(() => {
                stripVirtualLinkHrefs(content);
                bindInternalLinks(this.app, content, this.sourcePath);
                attachImageZoom(content, content);
            });
    }

    onClose(): void {
        this.renderComponent?.unload();
        this.renderComponent = null;
        this.contentEl.empty();
    }
}


