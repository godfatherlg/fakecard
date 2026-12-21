import { describe, expect, it } from 'vitest';
import { State } from 'ts-fsrs';
import type { CardRecord } from '../src/card';
import { buildQueueCounts, buildReviewQueue, moveQueueItemBack, moveQueueItemToEnd, prioritizeFreshCards } from '../src/queue';

const DAY = 86400000;

function card(id: string, fsrs: Record<string, unknown> | undefined, extra: Partial<CardRecord> = {}): CardRecord {
    return {
        id,
        type: 'qa',
        front: id,
        back: 'a',
        deck: 'default',
        tags: [],
        source: { path: 'note.md' },
        created: '2026-01-01T00:00:00.000Z',
        updated: '2026-01-01T00:00:00.000Z',
        ...(fsrs ? { fsrs: fsrs as never } : {}),
        ...extra,
    };
}

function plugin(cards: CardRecord[], settings: Partial<Record<string, unknown>> = {}, todayLogs: unknown[] = []) {
    return {
        settings: {
            maxReviewsPerDay: 2,
            newCardsPerDay: 3,
            adaptiveDailyLoad: false,
            pauseNewWhenBacklogged: false,
            ...settings,
        },
        reviewLimitBoosts: {},
        newLimitBoosts: {},
        store: { list: async () => cards },
        reviews: { forDay: async () => todayLogs },
    } as never;
}

const past = new Date(Date.now() - DAY).toISOString();

describe('queue display order', () => {
    it('moves the current card to the end and keeps the others in order', () => {
        const cards = ['a', 'b', 'c'];
        expect(moveQueueItemToEnd(cards, 0)).toBe(true);
        expect(cards).toEqual(['b', 'c', 'a']);
        expect(moveQueueItemToEnd(cards, 1)).toBe(true);
        expect(cards).toEqual(['b', 'a', 'c']);
    });

    it('does nothing when the card is already last or the index is outside the queue', () => {
        const last = ['a', 'b'];
        expect(moveQueueItemToEnd(last, 1)).toBe(false);
        expect(last).toEqual(['a', 'b']);
        expect(moveQueueItemToEnd(last, 2)).toBe(false);
        expect(moveQueueItemToEnd(last, -1)).toBe(false);
        expect(moveQueueItemToEnd(last, 1)).toBe(false);
        expect(last).toEqual(['a', 'b']);
    });

    it('moves the current card back by one, two or more places without touching the rest', () => {
        const once = ['a', 'b', 'c', 'd'];
        expect(moveQueueItemBack(once, 0, 1)).toBe(true);
        expect(once).toEqual(['b', 'a', 'c', 'd']);
        const twice = ['a', 'b', 'c', 'd'];
        expect(moveQueueItemBack(twice, 0, 2)).toBe(true);
        expect(twice).toEqual(['b', 'c', 'a', 'd']);
        const thrice = ['a', 'b', 'c', 'd'];
        expect(moveQueueItemBack(thrice, 0, 3)).toBe(true);
        expect(thrice).toEqual(['b', 'c', 'd', 'a']);
    });

    it('moves back from a later index and clamps at the end of today\'s queue', () => {
        const cards = ['a', 'b', 'c', 'd'];
        expect(moveQueueItemBack(cards, 1, 2)).toBe(true);
        expect(cards).toEqual(['a', 'c', 'd', 'b']);
        const clamped = ['a', 'b', 'c'];
        expect(moveQueueItemBack(clamped, 0, 99)).toBe(true);
        expect(clamped).toEqual(['b', 'c', 'a']);
    });

    it('does nothing for zero steps, a last card or an invalid index', () => {
        const cards = ['a', 'b'];
        expect(moveQueueItemBack(cards, 0, 0)).toBe(false);
        expect(moveQueueItemBack(cards, 1, 1)).toBe(false);
        expect(moveQueueItemBack(cards, 2, 1)).toBe(false);
        expect(moveQueueItemBack(cards, -1, 1)).toBe(false);
        expect(moveQueueItemBack(cards, 0, -1)).toBe(false);
        expect(cards).toEqual(['a', 'b']);
    });

    it('puts freshly added new cards before due/learning cards after Add new cards', () => {
        expect(prioritizeFreshCards(['learning', 'new1', 'new2'], 2))
            .toEqual(['new1', 'new2', 'learning']);
        expect(prioritizeFreshCards(['due', 'new1'], 1))
            .toEqual(['new1', 'due']);
        expect(prioritizeFreshCards(['due', 'new1'], 0))
            .toEqual(['due', 'new1']);
        expect(prioritizeFreshCards(['new1', 'new2'], 2))
            .toEqual(['new1', 'new2']);
    });
});

describe('queue counts', () => {
    const cards = [
        card('review', { state: State.Review, due: past, last_review: past, stability: 5 }),
        card('learning', { state: State.Learning, due: past, last_review: past, stability: 1 }),
        card('new', undefined),
        card('buried', { state: State.Review, due: past, last_review: past }, {
            buriedUntil: new Date(Date.now() + DAY).toISOString(),
        }),
        card('suspended', { state: State.Review, due: past, last_review: past }, { suspended: true }),
        card('graduated', undefined, { graduated: true }),
    ];

    it('separates due, learning and new, and ignores paused or buried cards', async () => {
        const counts = await buildQueueCounts(plugin(cards));
        expect(counts).toEqual({ due: 1, learning: 1, fresh: 1, backlog: 0 });
    });

    it('caps due cards at the daily limit and reports the rest as backlog', async () => {
        const counts = await buildQueueCounts(plugin(cards, { maxReviewsPerDay: 1 }));
        expect(counts).toEqual({ due: 0, learning: 1, fresh: 1, backlog: 1 });
    });

    it('does not count reviews already made today', async () => {
        const logs = [{ rating: 3, wasNew: false }, { rating: 3, wasNew: false }];
        const counts = await buildQueueCounts(plugin(cards, {}, logs));
        expect(counts).toEqual({ due: 0, learning: 0, fresh: 1, backlog: 2 });
    });

    it('can pause new cards when the backlog exceeds the limit', async () => {
        const counts = await buildQueueCounts(plugin(cards, {
            maxReviewsPerDay: 1,
            pauseNewWhenBacklogged: true,
        }));
        expect(counts.fresh).toBe(0);
    });

    it('filters by deck before counting', async () => {
        const mixed = [...cards, card('other', undefined, { deck: 'other' })];
        const counts = await buildQueueCounts(plugin(mixed), 'other');
        expect(counts.fresh).toBe(1);
        expect(counts.due).toBe(0);
    });

    it('keeps a buried new card out of the fresh count', async () => {
        const counts = await buildQueueCounts(plugin([
            card('new', undefined),
            card('buriedNew', undefined, { buriedUntil: new Date(Date.now() + DAY).toISOString() }),
        ]));
        expect(counts).toEqual({ due: 0, learning: 0, fresh: 1, backlog: 0 });
    });
});

function reviewPlugin(
    cards: CardRecord[],
    settings: Partial<Record<string, unknown>> = {},
    todayLogs: unknown[] = [],
) {
    return {
        settings: {
            maxReviewsPerDay: 2,
            newCardsPerDay: 3,
            adaptiveDailyLoad: false,
            pauseNewWhenBacklogged: false,
            recoveryMode: false,
            ...settings,
        },
        reviewLimitBoosts: {},
        newLimitBoosts: {},
        store: { list: async () => cards, loadDecks: async () => ['default'] },
        reviews: { forDay: async () => todayLogs },
    } as never;
}

describe('review queue', () => {
    const buriedUntil = new Date(Date.now() + DAY).toISOString();
    const cards = [
        card('due', { state: State.Review, due: past, last_review: past, stability: 5 }),
        card('fresh', undefined),
        card('buried', { state: State.Review, due: past, last_review: past, stability: 5 }, { buriedUntil }),
        card('buriedNew', undefined, { buriedUntil }),
    ];

    it('keeps buried cards out of the session but counts them', async () => {
        const queue = await buildReviewQueue(reviewPlugin(cards), 'all', { prune: false });
        expect(queue.cards.map((entry) => entry.id)).toEqual(['due', 'fresh']);
        expect(queue.buried).toBe(2);
        expect(queue.total).toBe(4);
    });

    it('brings a bury back once its deadline has passed', async () => {
        const yesterday = new Date(Date.now() - DAY).toISOString();
        const woke = cards.map((entry) => (
            entry.buriedUntil ? { ...entry, buriedUntil: yesterday } : entry
        ));
        const queue = await buildReviewQueue(reviewPlugin(woke), 'all', { prune: false });
        expect(queue.buried).toBe(0);
        expect(queue.cards.map((entry) => entry.id)).toEqual(['due', 'buried', 'fresh', 'buriedNew']);
    });

    it('reports the new-card quota and lets a boost add to it', async () => {
        const plugin = reviewPlugin([card('fresh', undefined)], { newCardsPerDay: 2 }) as {
            newLimitBoosts: Record<string, number>;
        };
        const before = await buildReviewQueue(plugin as never, 'all', { prune: false });
        expect(before.newSeen).toBe(0);
        expect(before.newLimit).toBe(2);
        expect(before.newRemaining).toBe(2);
        expect(before.newAvailable).toBe(1);

        plugin.newLimitBoosts['all'] = 3;
        const after = await buildReviewQueue(plugin as never, 'all', { prune: false });
        expect(after.newLimit).toBe(5);
        expect(after.newRemaining).toBe(5);
    });

    it('adds new cards to the deck the boost was granted in', async () => {
        const cards = [
            card('a1', undefined, { deck: 'A' }),
            card('a2', undefined, { deck: 'A' }),
            card('a3', undefined, { deck: 'A' }),
            card('b1', undefined, { deck: 'B' }),
            card('b2', undefined, { deck: 'B' }),
            card('b3', undefined, { deck: 'B' }),
        ];
        const settings = { newCardsPerDay: 1 };
        const plugin = reviewPlugin(cards, settings) as {
            newLimitBoosts: Record<string, number>;
        };
        plugin.newLimitBoosts['A'] = 2;

        const a = await buildReviewQueue(plugin as never, 'A', { prune: false });
        expect(a.cards.filter((entry) => entry.deck === 'A')).toHaveLength(3);
        expect(a.newLimit).toBe(3);

        const b = await buildReviewQueue(plugin as never, 'B', { prune: false });
        expect(b.cards.filter((entry) => entry.deck === 'B')).toHaveLength(1);
        expect(b.newLimit).toBe(1);

        const all = await buildReviewQueue(plugin as never, 'all', { prune: false });
        expect(all.cards.filter((entry) => entry.deck === 'A')).toHaveLength(3);
        expect(all.cards.filter((entry) => entry.deck === 'B')).toHaveLength(1);
        expect(all.newLimit).toBe(4);
    });

    it('adds reviews to the deck the boost was granted in', async () => {
        const dueAt = new Date(Date.now() - 1000).toISOString();
        const due = (id: string, deck: string) =>
            card(id, { state: State.Review, due: dueAt, last_review: dueAt, stability: 5 }, { deck });
        const cards = [
            due('a1', 'A'), due('a2', 'A'), due('a3', 'A'),
            due('b1', 'B'), due('b2', 'B'), due('b3', 'B'),
        ];
        const plugin = reviewPlugin(cards, { maxReviewsPerDay: 1 }) as {
            reviewLimitBoosts: Record<string, number>;
        };
        plugin.reviewLimitBoosts['A'] = 2;

        const a = await buildReviewQueue(plugin as never, 'A', { prune: false });
        expect(a.cards.map((entry) => entry.id)).toEqual(['a1', 'a2', 'a3']);
        expect(a.backlog).toBe(0);

        const b = await buildReviewQueue(plugin as never, 'B', { prune: false });
        expect(b.cards.map((entry) => entry.id)).toEqual(['b1']);
        expect(b.backlog).toBe(2);

        const all = await buildReviewQueue(plugin as never, 'all', { prune: false });
        expect(all.cards.filter((entry) => entry.deck === 'A')).toHaveLength(3);
        expect(all.cards.filter((entry) => entry.deck === 'B')).toHaveLength(1);
        expect(all.backlog).toBe(2);

        const counts = await buildQueueCounts(plugin as never, 'A');
        expect(counts).toEqual({ due: 3, learning: 0, fresh: 0, backlog: 0 });
    });

    it('keeps an All decks boost out of a single-deck review', async () => {
        const dueAt = new Date(Date.now() - 1000).toISOString();
        const cards = [
            card('a1', { state: State.Review, due: dueAt, last_review: dueAt, stability: 5 }, { deck: 'A' }),
            card('a2', { state: State.Review, due: dueAt, last_review: dueAt, stability: 5 }, { deck: 'A' }),
            card('b1', { state: State.Review, due: dueAt, last_review: dueAt, stability: 5 }, { deck: 'B' }),
        ];
        const plugin = reviewPlugin(cards, { maxReviewsPerDay: 0 }) as {
            reviewLimitBoosts: Record<string, number>;
        };
        plugin.reviewLimitBoosts['all'] = 2;
        const all = await buildReviewQueue(plugin as never, 'all', { prune: false });
        expect(all.cards).toHaveLength(2);
        const onlyA = await buildReviewQueue(plugin as never, 'A', { prune: false });
        expect(onlyA.cards).toHaveLength(0);
        expect(onlyA.backlog).toBe(2);
    });

    it('caps reviews separately per deck in All decks and in a single deck', async () => {
        const due = (id: string, deck: string, dueAt: string) =>
            card(id, { state: State.Review, due: dueAt, last_review: dueAt, stability: 5 }, { deck });
        const cards = [
            due('a1', 'A', new Date(Date.now() - 4000).toISOString()),
            due('a2', 'A', new Date(Date.now() - 3000).toISOString()),
            due('b1', 'B', new Date(Date.now() - 2000).toISOString()),
            due('b2', 'B', new Date(Date.now() - 1000).toISOString()),
        ];
        const settings = {
            maxReviewsPerDay: 10,
            deckDailyLimits: {
                A: { maxReviewsPerDay: 1 },
                B: { maxReviewsPerDay: 2 },
            },
        };
        const all = await buildReviewQueue(reviewPlugin(cards, settings), 'all', { prune: false });
        expect(all.cards.map((entry) => entry.id)).toEqual(['a1', 'b1', 'b2']);
        expect(all.backlog).toBe(1);
        const counts = await buildQueueCounts(reviewPlugin(cards, settings), 'all');
        expect(counts).toEqual({ due: 3, learning: 0, fresh: 0, backlog: 1 });

        const onlyA = await buildReviewQueue(reviewPlugin(cards, settings), 'A', { prune: false });
        expect(onlyA.cards.map((entry) => entry.id)).toEqual(['a1']);
    });

    it('caps new cards separately per deck', async () => {
        const cards = [
            card('a1', undefined, { deck: 'A' }),
            card('a2', undefined, { deck: 'A' }),
            card('b1', undefined, { deck: 'B' }),
            card('b2', undefined, { deck: 'B' }),
            card('b3', undefined, { deck: 'B' }),
        ];
        const settings = {
            newCardsPerDay: 3,
            deckDailyLimits: {
                A: { newCardsPerDay: 1 },
                B: { newCardsPerDay: 2 },
            },
        };
        const all = await buildReviewQueue(reviewPlugin(cards, settings), 'all', { prune: false });
        expect(all.fresh).toBe(3);
        expect(all.cards.filter((entry) => entry.deck === 'A')).toHaveLength(1);
        expect(all.cards.filter((entry) => entry.deck === 'B')).toHaveLength(2);
        expect(all.newLimit).toBe(3);

        const onlyA = await buildReviewQueue(reviewPlugin(cards, settings), 'A', { prune: false });
        expect(onlyA.fresh).toBe(1);
        expect(onlyA.newLimit).toBe(1);
    });

    it('counts today reviews against the deck they belong to', async () => {
        const dueAt = new Date(Date.now() - 1000).toISOString();
        const cards = [
            card('a1', { state: State.Review, due: dueAt, last_review: dueAt, stability: 5 }, { deck: 'A' }),
            card('b1', { state: State.Review, due: dueAt, last_review: dueAt, stability: 5 }, { deck: 'B' }),
            card('b2', { state: State.Review, due: dueAt, last_review: dueAt, stability: 5 }, { deck: 'B' }),
        ];
        const logs = [{ cardId: 'a1', rating: 3, wasNew: false }];
        const settings = {
            maxReviewsPerDay: 1,
            deckDailyLimits: {
                A: { maxReviewsPerDay: 1 },
                B: { maxReviewsPerDay: 1 },
            },
        };
        const all = await buildReviewQueue(reviewPlugin(cards, settings, logs), 'all', { prune: false });
        expect(all.cards.map((entry) => entry.id)).toEqual(['b1']);
        const onlyB = await buildReviewQueue(reviewPlugin(cards, settings, logs), 'B', { prune: false });
        expect(onlyB.cards.map((entry) => entry.id)).toEqual(['b1']);
    });

    it('follows a renamed deck for today reviews recorded under its old name', async () => {
        const dueAt = new Date(Date.now() - 1000).toISOString();
        const cards = [
            card('a1', { state: State.Review, due: dueAt, last_review: dueAt, stability: 5 }, { deck: 'Renamed' }),
            card('b1', { state: State.Review, due: dueAt, last_review: dueAt, stability: 5 }, { deck: 'B' }),
        ];
        const logs = [{ cardId: 'a1', deck: 'Old name', rating: 3, wasNew: false }];
        const settings = {
            maxReviewsPerDay: 1,
            deckDailyLimits: {
                Renamed: { maxReviewsPerDay: 1 },
                B: { maxReviewsPerDay: 1 },
            },
        };
        const all = await buildReviewQueue(reviewPlugin(cards, settings, logs), 'all', { prune: false });
        expect(all.cards.map((entry) => entry.id)).toEqual(['b1']);
    });
});
