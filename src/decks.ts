import type FakeCardPlugin from '../main';
import { tt } from './i18n';
import type { FakeCardSettings } from './settings';

/** Internal key of the built-in default deck. It never changes in storage. */
export const DEFAULT_DECK = 'default';

/**
 * User-facing deck label. Only the built-in default deck is localised; every
 * other deck keeps the exact name the user chose. `option.value` and all data
 * stay on the internal key, so switching the UI language never breaks cards.
 */
export function deckDisplayName(deck: string): string {
    return deck === DEFAULT_DECK ? tt('Default') : deck;
}

export type DeckNameError = 'empty' | 'same' | 'exists';

export interface DeckRenameResult {
    ok: boolean;
    error?: DeckNameError | 'failed';
    decks?: string[];
    movedCards?: number;
}

/** Why a proposed new deck name cannot be used (null when it is fine). */
export function deckNameError(
    existing: readonly string[],
    rawName: string,
): 'empty' | 'exists' | null {
    const name = rawName.trim();
    if (!name) return 'empty';
    if (existing.includes(name)) return 'exists';
    return null;
}

/** Validate renaming `from` to `rawTo`; renaming to itself is a no-op. */
export function renameDeckError(
    existing: readonly string[],
    from: string,
    rawTo: string,
): DeckNameError | null {
    const to = rawTo.trim();
    if (!to) return 'empty';
    if (to === from) return 'same';
    if (existing.includes(to)) return 'exists';
    return null;
}

/**
 * Replace a deck in the list while preserving order and removing duplicates.
 * A missing old name is still added under the new name so legacy card decks
 * become manageable again.
 */
export function applyDeckRename(
    decks: readonly string[],
    from: string,
    to: string,
): string[] {
    const next: string[] = [];
    for (const deck of decks) {
        const name = deck === from ? to : deck;
        if (!next.includes(name)) next.push(name);
    }
    if (!next.includes(to)) next.push(to);
    return next;
}

/** Update every settings field that stores a deck name. */
export function renameDeckSettings(
    settings: FakeCardSettings,
    from: string,
    to: string,
): void {
    if (settings.defaultDeck === from) settings.defaultDeck = to;

    const limits = settings.deckDailyLimits;
    if (limits && Object.prototype.hasOwnProperty.call(limits, from)) {
        const moved = limits[from];
        delete limits[from];
        limits[to] = limits[to] ? { ...limits[to], ...moved } : moved;
    }

    for (const search of settings.savedSearches ?? []) {
        if (search.deck === from) search.deck = to;
    }

    for (const plan of settings.examPlans ?? []) {
        if (!Array.isArray(plan.decks)) continue;
        const seen = new Set<string>();
        const next: string[] = [];
        for (const deck of plan.decks) {
            const name = deck === from ? to : deck;
            if (seen.has(name)) continue;
            seen.add(name);
            next.push(name);
        }
        plan.decks = next;
    }

    if (settings.examDecks) {
        const parts = settings.examDecks.split(/([,，\s]+)/);
        let changed = false;
        const updated = parts.map((part) => {
            if (!part || /^[,，\s]+$/.test(part)) return part;
            if (part === from) {
                changed = true;
                return to;
            }
            return part;
        });
        if (changed) settings.examDecks = updated.join('');
    }
}

/**
 * Rename a deck everywhere it is stored: decks.json, every card carrying that
 * deck, and the settings references (default deck, daily limits, saved filters,
 * exam plans). Review logs keep their historical deck name; the queue falls
 * back to the card's current deck when an old log no longer matches a live deck.
 */
export async function renameDeck(
    plugin: FakeCardPlugin,
    fromRaw: string,
    toRaw: string,
): Promise<DeckRenameResult> {
    const from = fromRaw.trim();
    const to = toRaw.trim();
    try {
        const decks = await plugin.store.loadDecks();
        const error = renameDeckError(decks, from, to);
        if (error) return { ok: false, error };
        if (from === to) return { ok: false, error: 'same' };

        const nextDecks = applyDeckRename(decks, from, to);
        await plugin.store.saveDecks(nextDecks);

        const cards = await plugin.store.list();
        let movedCards = 0;
        for (const card of cards) {
            if ((card.deck || 'default') !== from) continue;
            card.deck = to;
            if (!await plugin.store.save(card)) return { ok: false, error: 'failed' };
            movedCards++;
        }

        renameDeckSettings(plugin.settings, from, to);
        await plugin.saveSettings();
        plugin.refreshStatusBar();
        return { ok: true, decks: nextDecks, movedCards };
    } catch (error) {
        console.error('fakecard: could not rename deck', from, '->', to, error);
        return { ok: false, error: 'failed' };
    }
}
