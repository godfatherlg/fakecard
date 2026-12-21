import { forgetting_curve, State } from 'ts-fsrs';

import type FakeCardPlugin from '../main';
import { isBuried, type CardRecord } from './card';
import { pruneExpiredExamPlans } from './examPlan';
import { dailyReviewLimit } from './limit';
import type { ReviewLog } from './reviews';

/**
 * Today's review limit, after "study more today" and the adaptive size.
 *
 * Kept for callers that only need the global value; the queue itself resolves
 * the limit per deck so decks can carry their own daily caps.
 */
export async function effectiveReviewLimit(plugin: FakeCardPlugin): Promise<number> {
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const logs = plugin.settings.adaptiveDailyLoad
        ? (await plugin.reviews.forDay(yesterday)).filter((log) => !log.ahead)
        : [];
    return dailyReviewLimit({
        base: plugin.settings.maxReviewsPerDay,
        boost: finiteLimit(plugin.reviewLimitBoosts?.['all'], 0),
        adaptive: plugin.settings.adaptiveDailyLoad,
        yesterday: logs,
    });
}

/** One deck's daily allowance and how much of it today's reviews used. */
interface DeckAllowance {
    deck: string;
    reviewBase: number;
    reviewCap: number;
    /** Cap after this deck's own session boost, before the All-decks pool. */
    reviewEffectiveCap: number;
    reviewSpent: number;
    baseReviewRemaining: number;
    /** Reviews this deck was granted by its own boost and still has left. */
    reviewExtraRemaining: number;
    newCap: number;
    /** New-card cap after this deck's own session boost. */
    newEffectiveCap: number;
    newSeen: number;
    baseNewRemaining: number;
    /** New cards this deck was granted by its own boost and still has left. */
    newExtraRemaining: number;
}

interface AllowancePlan {
    byDeck: Map<string, DeckAllowance>;
    totalReviewLimit: number;
    totalReviewSpent: number;
    totalReviewRemaining: number;
    totalNewLimit: number;
    totalNewSeen: number;
    totalNewRemaining: number;
    /** Reviews/new cards allowed beyond per-deck caps ("study more today"). */
    reviewExtraPool: number;
    newExtraPool: number;
}

function finiteLimit(value: unknown, fallback: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(0, Math.floor(parsed));
}

function cardDeck(card: CardRecord): string {
    return card.deck || 'default';
}

/**
 * Per-deck budgets shared by the review queue and the status bar.
 *
 * A deck with no override inherits the global new/review cap. Boosts added
 * while reviewing a single deck belong to that deck only; a boost added in the
 * All decks view is a shared extra pool for that view.
 */
async function buildAllowancePlan(
    plugin: FakeCardPlugin,
    deckFilter: string,
    everyCard: CardRecord[],
    activeCards: CardRecord[],
    todayLogs: ReviewLog[],
): Promise<AllowancePlan> {
    const settings = plugin.settings;
    const overrides = settings.deckDailyLimits ?? {};
    const deckOfCard = new Map<string, string>();
    for (const card of everyCard) deckOfCard.set(card.id, cardDeck(card));

    const deckSet = new Set<string>();
    if (deckFilter === 'all') {
        for (const card of activeCards) deckSet.add(cardDeck(card));
        if (deckSet.size === 0) deckSet.add('default');
    } else {
        deckSet.add(deckFilter);
    }

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayLogs = settings.adaptiveDailyLoad
        ? (await plugin.reviews.forDay(yesterday)).filter((log) => !log.ahead)
        : [];

    const reviewBoosts = plugin.reviewLimitBoosts ?? {};
    const newBoosts = plugin.newLimitBoosts ?? {};
    const byDeck = new Map<string, DeckAllowance>();
    for (const deck of deckSet) {
        const override = overrides[deck] ?? {};
        const newCap = finiteLimit(override.newCardsPerDay, finiteLimit(settings.newCardsPerDay, 0));
        const reviewBase = finiteLimit(override.maxReviewsPerDay, finiteLimit(settings.maxReviewsPerDay, 0));
        const reviewCap = dailyReviewLimit({
            base: reviewBase,
            boost: 0,
            adaptive: settings.adaptiveDailyLoad,
            yesterday: yesterdayLogs,
        });
        // 'all' is reserved for a boost added in the All decks view; real
        // per-deck boosts live under the deck's own name.
        const deckReviewBoost = deck === 'all' ? 0 : finiteLimit(reviewBoosts[deck], 0);
        const deckNewBoost = deck === 'all' ? 0 : finiteLimit(newBoosts[deck], 0);
        const reviewEffectiveCap = dailyReviewLimit({
            base: reviewBase,
            boost: deckReviewBoost,
            adaptive: settings.adaptiveDailyLoad,
            yesterday: yesterdayLogs,
        });
        byDeck.set(deck, {
            deck,
            reviewBase,
            reviewCap,
            reviewEffectiveCap,
            reviewSpent: 0,
            baseReviewRemaining: 0,
            reviewExtraRemaining: 0,
            newCap,
            newEffectiveCap: newCap + deckNewBoost,
            newSeen: 0,
            baseNewRemaining: 0,
            newExtraRemaining: 0,
        });
    }

    const fallbackDeck = deckFilter !== 'all' ? deckFilter : ([...deckSet][0] ?? 'default');
    const logDeck = (log: ReviewLog): string => {
        // Keep a historical deck snapshot while it still exists, but follow the
        // card when its deck was renamed (the old name is no longer live).
        if (log.deck && byDeck.has(log.deck)) return log.deck;
        if (log.cardId) {
            const found = deckOfCard.get(log.cardId);
            if (found) return found;
        }
        return log.deck ?? fallbackDeck;
    };

    for (const log of todayLogs) {
        const entry = byDeck.get(logDeck(log));
        if (!entry) continue;
        if (!log.ahead) entry.reviewSpent++;
        if (log.wasNew) entry.newSeen++;
    }

    let totalReviewLimit = 0;
    let scopedReviewRemainingSum = 0;
    let totalNewLimit = 0;
    let scopedNewRemainingSum = 0;
    let totalReviewSpent = 0;
    let totalNewSeen = 0;
    for (const entry of byDeck.values()) {
        entry.baseReviewRemaining = Math.max(0, entry.reviewCap - entry.reviewSpent);
        entry.reviewExtraRemaining = Math.max(0, entry.reviewEffectiveCap - entry.reviewSpent)
            - entry.baseReviewRemaining;
        entry.baseNewRemaining = Math.max(0, entry.newCap - entry.newSeen);
        entry.newExtraRemaining = Math.max(0, entry.newEffectiveCap - entry.newSeen)
            - entry.baseNewRemaining;
        totalReviewLimit += entry.reviewEffectiveCap;
        scopedReviewRemainingSum += entry.baseReviewRemaining + entry.reviewExtraRemaining;
        totalNewLimit += entry.newEffectiveCap;
        scopedNewRemainingSum += entry.baseNewRemaining + entry.newExtraRemaining;
        totalReviewSpent += entry.reviewSpent;
        totalNewSeen += entry.newSeen;
    }

    // Boost added in the All decks view is a shared pool for that view only;
    // it must not silently raise a single deck's limit.
    const allReviewBoost = deckFilter === 'all' ? finiteLimit(reviewBoosts['all'], 0) : 0;
    const allNewBoost = deckFilter === 'all' ? finiteLimit(newBoosts['all'], 0) : 0;
    totalReviewLimit += allReviewBoost;
    totalNewLimit += allNewBoost;
    const totalReviewRemaining = Math.max(0, totalReviewLimit - totalReviewSpent);
    const totalNewRemaining = Math.max(0, totalNewLimit - totalNewSeen);

    return {
        byDeck,
        totalReviewLimit,
        totalReviewSpent,
        totalReviewRemaining,
        totalNewLimit,
        totalNewSeen,
        totalNewRemaining,
        reviewExtraPool: Math.max(0, totalReviewRemaining - scopedReviewRemainingSum),
        newExtraPool: Math.max(0, totalNewRemaining - scopedNewRemainingSum),
    };
}

interface ScopedData {
    every: CardRecord[];
    all: CardRecord[];
    waiting: CardRecord[];
    waitingByDeck: Map<string, CardRecord[]>;
    availableNew: CardRecord[];
    availableNewByDeck: Map<string, CardRecord[]>;
    plan: AllowancePlan;
    pausedDecks: Set<string>;
    newPaused: boolean;
}

async function loadScopedData(plugin: FakeCardPlugin, deckFilter: string): Promise<ScopedData> {
    const every = await plugin.store.list();
    const scoped = deckFilter === 'all'
        ? every
        : every.filter((card) => card.deck === deckFilter);
    const all = scoped.filter((card) => !card.suspended && !card.graduated);
    const todayLogs = await plugin.reviews.forDay(new Date());
    const plan = await buildAllowancePlan(plugin, deckFilter, every, all, todayLogs);
    const now = Date.now();

    const waiting = all
        .filter((card) => card.fsrs
            && card.fsrs.state !== State.New
            && new Date(card.fsrs.due).getTime() <= now
            && !isBuried(card, now))
        .sort((a, b) => new Date(a.fsrs!.due).getTime() - new Date(b.fsrs!.due).getTime());
    const waitingByDeck = new Map<string, CardRecord[]>();
    for (const card of waiting) {
        const deck = cardDeck(card);
        const list = waitingByDeck.get(deck) ?? [];
        list.push(card);
        waitingByDeck.set(deck, list);
    }

    const availableNew = all
        .filter((card) => (!card.fsrs || card.fsrs.state === State.New) && !isBuried(card, now))
        .sort((a, b) => a.created.localeCompare(b.created));
    const availableNewByDeck = new Map<string, CardRecord[]>();
    for (const card of availableNew) {
        const deck = cardDeck(card);
        const list = availableNewByDeck.get(deck) ?? [];
        list.push(card);
        availableNewByDeck.set(deck, list);
    }

    const pausedDecks = new Set<string>();
    if (plugin.settings.pauseNewWhenBacklogged) {
        for (const entry of plan.byDeck.values()) {
            const deckWaiting = waitingByDeck.get(entry.deck) ?? [];
            if (deckWaiting.length > entry.reviewEffectiveCap) pausedDecks.add(entry.deck);
        }
    }
    const newPaused = [...pausedDecks].some((deck) =>
        (availableNewByDeck.get(deck)?.length ?? 0) > 0);

    return {
        every,
        all,
        waiting,
        waitingByDeck,
        availableNew,
        availableNewByDeck,
        plan,
        pausedDecks,
        newPaused,
    };
}

/**
 * Today's counts, without building the queue.
 *
 * The status bar repaints after every rating and only needs four numbers.
 * Building the real queue there sorted every card and measured retrievability
 * for the recovery order - work that is thrown away.
 */
export async function buildQueueCounts(
    plugin: FakeCardPlugin,
    deckFilter = 'all',
): Promise<{ due: number; fresh: number; learning: number; backlog: number }> {
    const data = await loadScopedData(plugin, deckFilter);
    const { waiting, waitingByDeck, availableNewByDeck, plan, pausedDecks } = data;

    let scopedDue = 0;
    for (const entry of plan.byDeck.values()) {
        const deckWaiting = waitingByDeck.get(entry.deck) ?? [];
        const quota = entry.baseReviewRemaining + entry.reviewExtraRemaining;
        scopedDue += Math.min(deckWaiting.length, quota);
    }
    const extraDue = Math.min(Math.max(0, waiting.length - scopedDue), plan.reviewExtraPool);
    const dueTotal = scopedDue + extraDue;
    const learningWaiting = waiting.filter((card) => card.fsrs
        && (card.fsrs.state === State.Learning || card.fsrs.state === State.Relearning)).length;
    const learning = Math.min(dueTotal, learningWaiting);

    let scopedFresh = 0;
    let extraAvailable = 0;
    for (const entry of plan.byDeck.values()) {
        if (pausedDecks.has(entry.deck)) continue;
        const deckNew = availableNewByDeck.get(entry.deck) ?? [];
        const quota = entry.baseNewRemaining + entry.newExtraRemaining;
        const take = Math.min(deckNew.length, quota);
        scopedFresh += take;
        extraAvailable += deckNew.length - take;
    }
    const fresh = scopedFresh + Math.min(extraAvailable, plan.newExtraPool);

    return {
        due: dueTotal - learning,
        fresh,
        learning,
        backlog: waiting.length - dueTotal,
    };
}

/** Retrievability of a card right now; 1 for a card that was never seen. */
function retrievability(card: CardRecord, now: number): number {
    const fsrs = card.fsrs;
    if (!fsrs || fsrs.state === State.New) return 1;
    const last = fsrs.last_review ? new Date(fsrs.last_review).getTime() : new Date(fsrs.due).getTime();
    const elapsed = Math.max(0, (now - last) / 86400000);
    const stability = fsrs.stability ?? 0;
    return stability > 0 ? forgetting_curve(elapsed, stability) : 0;
}

/**
 * Today's review session, split the way Anki splits it: cards due for review,
 * cards still inside their learning steps, and cards that were never seen.
 * The two due groups are a subset of the same list, so `due + learning + fresh`
 * is exactly `cards.length`.
 */
export interface ReviewQueue {
    decks: string[];
    cards: CardRecord[];
    /** Exam plans dropped because their day has passed. */
    expired: number;
    /** Due cards that are past their learning steps. */
    due: number;
    /** Due cards still inside the learning steps (minutes, not days). */
    learning: number;
    /** Never-seen cards, capped by the daily limit. */
    fresh: number;
    /** New cards already introduced today, across all decks. */
    newSeen: number;
    /** Today's new-card allowance, including the temporary boost. */
    newLimit: number;
    /** New-card allowance still unused today. */
    newRemaining: number;
    /** New cards available in this deck filter, before the daily cap. */
    newAvailable: number;
    /** New cards are held back because due work is over the review limit. */
    newPaused: boolean;
    /** Due cards the daily limit kept out of today's session. */
    backlog: number;
    /** Cards hidden until tomorrow by a bury - not rescheduled, just held back. */
    buried: number;
    /** Cards in this deck filter that could be scheduled at all. */
    total: number;
    /** Today's queue is ordered for coming back after a long gap. */
    recovery: boolean;
}

function selectDeckDue(
    list: CardRecord[],
    cap: number,
    recovery: boolean,
    now: number,
): CardRecord[] {
    if (cap <= 0 || list.length === 0) return [];
    if (!recovery) return list.slice(0, Math.min(cap, list.length));

    const weak = list.filter((card) => retrievability(card, now) < 0.5);
    const weakIds = new Set(weak.map((card) => card.id));
    const familiar = list
        .filter((card) => !weakIds.has(card.id))
        .sort((a, b) => retrievability(b, now) - retrievability(a, now));
    const fragile = weak.sort((a, b) => retrievability(b, now) - retrievability(a, now));
    const take = Math.min(cap, list.length);
    const familiarTake = Math.min(familiar.length, Math.ceil(take * 0.8));
    const weakTake = Math.min(fragile.length, take - familiarTake);
    const selected = [
        ...familiar.slice(0, familiarTake),
        ...fragile.slice(0, weakTake),
    ];
    const left = take - selected.length;
    if (left > 0) {
        const unused = familiarTake < familiar.length ? familiar.slice(familiarTake) : fragile.slice(weakTake);
        selected.push(...unused.slice(0, left));
    }
    return selected;
}

/**
 * Move one queue slot to the end without rating the card.
 *
 * Only the display order of the current session changes; the card itself and
 * its schedule are not touched. Returns false when there is nothing to move.
 */
export function moveQueueItemToEnd<T>(cards: T[], index: number): boolean {
    if (index < 0 || index >= cards.length - 1) return false;
    const [item] = cards.splice(index, 1);
    cards.push(item);
    return true;
}

/**
 * Move the current queue slot back by `steps` later cards without rating it.
 *
 * Used by repeated short presses: one tap moves the card behind the next card,
 * a second tap behind the card after that, and so on, clamped to the end of
 * today's queue. The card now at `index` is the next one to show. Only the
 * display order changes; the card and its schedule are untouched.
 */
export function moveQueueItemBack<T>(cards: T[], index: number, steps: number): boolean {
    if (index < 0 || index >= cards.length) return false;
    const count = Math.min(cards.length - 1 - index, Math.max(0, Math.floor(steps)));
    if (count <= 0) return false;
    const [item] = cards.splice(index, 1);
    cards.splice(index + count, 0, item);
    return true;
}

/**
 * Put the newly added cards at the front of a rebuilt queue.
 *
 * `buildReviewQueue` normally lists due cards before new cards, which is right
 * for a normal session. After an explicit "Add new cards" action the user is
 * waiting for those new cards; due learning cards (from 1m/10m steps) must not
 * appear first and make it look like the new cards were never added. `fresh`
 * is the number of new cards at the end of `cards`; only the display order of
 * this session changes.
 */
export function prioritizeFreshCards<T>(cards: T[], fresh: number): T[] {
    const count = Math.min(cards.length, Math.max(0, Math.floor(fresh)));
    if (count === 0 || count === cards.length) return [...cards];
    const split = cards.length - count;
    return [...cards.slice(split), ...cards.slice(0, split)];
}

/**
 * Builds the queue for one deck filter.
 *
 * Shared by the review view and the status bar so the pane and the bar can
 * never disagree about what "today" holds. Each deck obeys its own daily
 * limits even in the All decks view.
 */
export async function buildReviewQueue(
    plugin: FakeCardPlugin,
    deckFilter: string,
    // Pruning saves the settings, which reloads every view: only the caller
    // that can show the "a plan has passed" notice asks for it.
    options: { prune?: boolean } = {},
): Promise<ReviewQueue> {
    // Plans whose exam day is over are dropped; card data (stability,
    // difficulty, history) is never touched, cards just go back to FSRS.
    const expired = options.prune === false ? 0 : await pruneExpiredExamPlans(plugin);
    const decks = await plugin.store.loadDecks();
    const data = await loadScopedData(plugin, deckFilter);
    const { all, waiting, waitingByDeck, availableNewByDeck, plan, pausedDecks } = data;
    const now = Date.now();

    // Recovery: while a large share of the due cards is well past its stability,
    // the oldest-due-first order would open every day with the worst cards.
    // Show the ones still remembered first and drip the weak ones in.
    const weak = plugin.settings.recoveryMode
        ? waiting.filter((card) => retrievability(card, now) < 0.5)
        : [];
    const recovery = weak.length >= Math.max(10, Math.floor(waiting.length * 0.2));

    const due: CardRecord[] = [];
    for (const entry of plan.byDeck.values()) {
        const deckWaiting = waitingByDeck.get(entry.deck) ?? [];
        const quota = entry.baseReviewRemaining + entry.reviewExtraRemaining;
        due.push(...selectDeckDue(deckWaiting, quota, recovery, now));
    }
    if (plan.reviewExtraPool > 0 && due.length < waiting.length) {
        const selectedIds = new Set(due.map((card) => card.id));
        const rest = waiting.filter((card) => !selectedIds.has(card.id));
        due.push(...rest.slice(0, plan.reviewExtraPool));
    }
    due.sort((a, b) => new Date(a.fsrs!.due).getTime() - new Date(b.fsrs!.due).getTime());

    const fresh: CardRecord[] = [];
    for (const entry of plan.byDeck.values()) {
        if (pausedDecks.has(entry.deck)) continue;
        const deckNew = availableNewByDeck.get(entry.deck) ?? [];
        const quota = entry.baseNewRemaining + entry.newExtraRemaining;
        fresh.push(...deckNew.slice(0, Math.min(deckNew.length, quota)));
    }
    if (plan.newExtraPool > 0) {
        const selectedIds = new Set(fresh.map((card) => card.id));
        const rest = data.availableNew.filter((card) =>
            !selectedIds.has(card.id) && !pausedDecks.has(cardDeck(card)));
        fresh.push(...rest.slice(0, plan.newExtraPool));
    }
    fresh.sort((a, b) => a.created.localeCompare(b.created));

    const learning = due.filter((card) => card.fsrs
        && (card.fsrs.state === State.Learning || card.fsrs.state === State.Relearning)).length;

    return {
        decks,
        cards: [...due, ...fresh],
        expired,
        due: due.length - learning,
        learning,
        fresh: fresh.length,
        newSeen: plan.totalNewSeen,
        newLimit: plan.totalNewLimit,
        newRemaining: plan.totalNewRemaining,
        newAvailable: data.availableNew.length,
        newPaused: data.newPaused,
        // Due cards the daily limit kept out of the session: they are today's
        // work, just not reached yet.
        backlog: waiting.length - due.length,
        buried: all.filter((card) => isBuried(card, now)).length,
        total: all.length,
        recovery,
    };
}
