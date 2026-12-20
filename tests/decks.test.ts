import { describe, expect, it } from 'vitest';
import type { CardRecord } from '../src/card';
import {
    applyDeckRename,
    deckDisplayName,
    deckNameError,
    renameDeck,
    renameDeckError,
    renameDeckSettings,
} from '../src/decks';
import type { FakeCardSettings } from '../src/settings';

function card(id: string, deck = 'default'): CardRecord {
    return {
        id,
        type: 'qa',
        front: id,
        back: 'a',
        deck,
        tags: [],
        source: { path: 'note.md' },
        created: '2026-01-01T00:00:00.000Z',
        updated: '2026-01-01T00:00:00.000Z',
    };
}

function settings(overrides: Partial<FakeCardSettings> = {}): FakeCardSettings {
    return {
        defaultDeck: 'default',
        deckDailyLimits: {},
        savedSearches: [],
        examPlans: [],
        ...overrides,
    } as FakeCardSettings;
}

describe('deck names', () => {
    it('localises only the built-in default deck for display', () => {
        expect(deckDisplayName('default')).toBe('Default');
        expect(deckDisplayName('方剂')).toBe('方剂');
        expect(deckDisplayName('Default')).toBe('Default');
    });

    it('rejects empty and duplicate names', () => {
        expect(deckNameError(['default', 'A'], '   ')).toBe('empty');
        expect(deckNameError(['default', 'A'], 'A')).toBe('exists');
        expect(deckNameError(['default', 'A'], ' B ')).toBeNull();
    });

    it('validates renames and treats the current name as a no-op', () => {
        expect(renameDeckError(['A', 'B'], 'A', '')).toBe('empty');
        expect(renameDeckError(['A', 'B'], 'A', 'A')).toBe('same');
        expect(renameDeckError(['A', 'B'], 'A', 'B')).toBe('exists');
        expect(renameDeckError(['A', 'B'], 'A', 'C')).toBeNull();
    });

    it('replaces a deck in place, removes duplicates and revives missing names', () => {
        expect(applyDeckRename(['default', 'A', 'B'], 'A', 'C'))
            .toEqual(['default', 'C', 'B']);
        expect(applyDeckRename(['default', 'A', 'B'], 'C', 'B'))
            .toEqual(['default', 'A', 'B']);
        expect(applyDeckRename(['default', 'B'], 'C', 'C'))
            .toEqual(['default', 'B', 'C']);
    });

    it('updates default deck, limits, saved filters, exam plans and legacy exam decks', () => {
        const s = settings({
            defaultDeck: 'A',
            deckDailyLimits: {
                A: { newCardsPerDay: 4 },
                C: { maxReviewsPerDay: 9 },
            },
            savedSearches: [
                { name: 'one', query: '', deck: 'A', tags: [] } as never,
                { name: 'two', query: '', deck: 'B', tags: [] } as never,
            ],
            examPlans: [
                { name: 'plan', date: '2026-06-01', share: 1, decks: ['A', 'B', 'A'] } as never,
            ],
            examDecks: 'A, B',
        });
        renameDeckSettings(s, 'A', 'C');
        expect(s.defaultDeck).toBe('C');
        expect(s.deckDailyLimits).toEqual({
            C: { newCardsPerDay: 4, maxReviewsPerDay: 9 },
        });
        expect(s.savedSearches.map((search) => search.deck)).toEqual(['C', 'B']);
        expect(s.examPlans?.[0].decks).toEqual(['C', 'B']);
        expect(s.examDecks).toBe('C, B');
    });
});

describe('renameDeck', () => {
    it('moves cards and all settings references to the new name', async () => {
        const cards = [card('a1', 'A'), card('a2', 'A'), card('plain')];
        const decks = ['default', 'A', 'B'];
        const s = settings({
            defaultDeck: 'A',
            deckDailyLimits: { A: { maxReviewsPerDay: 2 } },
            savedSearches: [{ name: 'f', query: '', deck: 'A', tags: [] } as never],
            examPlans: [{ name: 'p', date: '2026-06-01', share: 1, decks: ['A', 'B'] } as never],
        });
        let savedDecks: string[] = [];
        let savedSettings = 0;
        const plugin = {
            settings: s,
            store: {
                loadDecks: async () => decks,
                saveDecks: async (next: string[]) => { savedDecks = next; },
                list: async () => cards,
                save: async () => true,
            },
            saveSettings: async () => { savedSettings++; },
            refreshStatusBar: () => undefined,
        } as never;

        const result = await renameDeck(plugin, 'A', 'C');
        expect(result).toEqual({
            ok: true,
            decks: ['default', 'C', 'B'],
            movedCards: 2,
        });
        expect(savedDecks).toEqual(['default', 'C', 'B']);
        expect(cards.map((entry) => entry.deck)).toEqual(['C', 'C', 'default']);
        expect(s.defaultDeck).toBe('C');
        expect(s.deckDailyLimits).toEqual({ C: { maxReviewsPerDay: 2 } });
        expect(s.savedSearches[0].deck).toBe('C');
        expect(s.examPlans?.[0].decks).toEqual(['C', 'B']);
        expect(savedSettings).toBe(1);
    });

    it('does not touch cards when the new name already exists', async () => {
        const cards = [card('a1', 'A')];
        const plugin = {
            settings: settings(),
            store: {
                loadDecks: async () => ['default', 'A', 'B'],
                saveDecks: async () => { throw new Error('should not save'); },
                list: async () => cards,
                save: async () => { throw new Error('should not save card'); },
            },
            saveSettings: async () => undefined,
            refreshStatusBar: () => undefined,
        } as never;
        expect(await renameDeck(plugin, 'A', 'B')).toEqual({ ok: false, error: 'exists' });
        expect(cards[0].deck).toBe('A');
    });
});
