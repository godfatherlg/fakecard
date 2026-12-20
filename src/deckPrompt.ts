import { App, Modal, Notice } from 'obsidian';

import type { CardRecord } from './card';
import { applyDeckRename, deckDisplayName, deckNameError, renameDeck, renameDeckError } from './decks';
import { tt, ttf } from './i18n';
import type FakeCardPlugin from '../main';

export interface DeckManagerChange {
    decks: string[];
    /** Deck that should be selected in the calling card panel. */
    selected: string;
    created?: string;
    renamed?: { from: string; to: string };
}

export interface DeckManagerOptions {
    selected?: string;
    onChange?: (change: DeckManagerChange) => void;
    onClose?: () => void;
}

/**
 * Create, rename and inspect decks without leaving the card panel.
 *
 * Creating or renaming a deck notifies the opener so its select updates right
 * away. Renaming also migrates every card and every settings reference through
 * `renameDeck`, so no stale deck names are left behind.
 */
export function openDeckManagerModal(
    app: App,
    plugin: FakeCardPlugin,
    options: DeckManagerOptions = {},
): void {
    new DeckManagerModal(app, plugin, options).open();
}

class DeckManagerModal extends Modal {
    private decks: string[] = [];
    private cards: CardRecord[] = [];
    private selected: string;
    private editing: string | null = null;
    private editingValue = '';
    private input!: HTMLInputElement;
    private listEl!: HTMLElement;
    private busy = false;
    private loaded = false;
    private loadPromise: Promise<void> | null = null;

    constructor(
        app: App,
        private readonly plugin: FakeCardPlugin,
        private readonly options: DeckManagerOptions,
    ) {
        super(app);
        this.selected = options.selected ?? '';
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.addClass('fakecard-deck-manager-modal');
        this.titleEl.setText(tt('Manage decks'));

        contentEl.createEl('p', {
            cls: 'fakecard-deck-manager-hint',
            text: tt('Rename a deck here to update its cards, the default deck, daily limits, saved filters and exam plans. To move a card, select it in Browse and change its Deck or use Move to….'),
        });

        const createRow = contentEl.createDiv({ cls: 'fakecard-deck-manager-create' });
        this.input = createRow.createEl('input', {
            cls: 'fakecard-deck-name',
            attr: { type: 'text', placeholder: tt('New deck name') },
        });
        const createButton = createRow.createEl('button', {
            cls: 'mod-cta',
            text: tt('New deck'),
        });
        createButton.addEventListener('click', () => { void this.createDeck(); });
        this.input.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            void this.createDeck();
        });

        this.listEl = contentEl.createDiv({ cls: 'fakecard-deck-manager-list' });
        this.listEl.createDiv({
            cls: 'fakecard-deck-manager-empty',
            text: tt('Loading…'),
        });

        const buttons = contentEl.createDiv({ cls: 'modal-button-container' });
        buttons.createEl('button', { text: tt('Done') })
            .addEventListener('click', () => this.close());

        this.input.disabled = true;
        this.loadPromise = this.load().finally(() => {
            this.input.disabled = false;
            this.input.focus();
        });
    }

    onClose(): void {
        this.contentEl.empty();
        this.options.onClose?.();
    }

    private async load(): Promise<void> {
        try {
            const [stored, cards] = await Promise.all([
                this.plugin.store.loadDecks(),
                this.plugin.store.list(),
            ]);
            const names: string[] = [];
            const add = (name: string): void => {
                if (!names.includes(name)) names.push(name);
            };
            for (const deck of stored) add(deck);
            for (const card of cards) add(card.deck || 'default');
            if (this.selected && !stored.includes(this.selected)
                && !cards.some((card) => (card.deck || 'default') === this.selected)) {
                add(this.selected);
            }
            this.decks = names;
            this.cards = cards;
            if (!this.selected) this.selected = names[0] ?? 'default';
            this.loaded = true;
            this.renderList();
        } catch (error) {
            console.error('fakecard: could not load decks', error);
            new Notice(tt('Could not load the decks.'));
            this.listEl.empty();
            this.listEl.createDiv({
                cls: 'fakecard-deck-manager-empty',
                text: tt('Could not load the decks.'),
            });
        }
    }

    private countFor(deck: string): number {
        return this.cards.filter((card) => (card.deck || 'default') === deck).length;
    }

    private renderList(): void {
        this.listEl.empty();
        if (!this.loaded) return;
        if (this.decks.length === 0) {
            this.listEl.createDiv({
                cls: 'fakecard-deck-manager-empty',
                text: ttf('{count} card(s)', { count: 0 }),
            });
            return;
        }

        for (const deck of this.decks) {
            const row = this.listEl.createDiv({
                cls: `fakecard-deck-manager-row${deck === this.selected ? ' is-selected' : ''}`,
            });
            if (this.editing === deck) {
                const renameInput = row.createEl('input', {
                    cls: 'fakecard-deck-rename-input',
                    attr: {
                        type: 'text',
                        'aria-label': tt('Rename deck'),
                    },
                });
                renameInput.value = this.editingValue;
                renameInput.addEventListener('input', () => {
                    this.editingValue = renameInput.value;
                });
                renameInput.addEventListener('keydown', (event) => {
                    if (event.key === 'Enter') {
                        event.preventDefault();
                        void this.commitRename(deck, renameInput.value);
                    } else if (event.key === 'Escape') {
                        event.preventDefault();
                        this.cancelEditing();
                    }
                });
                row.createEl('button', {
                    cls: 'mod-cta',
                    text: tt('Save'),
                }).addEventListener('click', () => {
                    void this.commitRename(deck, renameInput.value);
                });
                row.createEl('button', { text: tt('Cancel') })
                    .addEventListener('click', () => this.cancelEditing());
                window.setTimeout(() => {
                    renameInput.focus();
                    renameInput.select();
                }, 0);
                continue;
            }

            row.createSpan({
                cls: 'fakecard-deck-manager-name',
                text: deckDisplayName(deck),
                attr: { title: deckDisplayName(deck) },
            });
            row.createSpan({
                cls: 'fakecard-deck-manager-count',
                text: ttf('{count} card(s)', { count: this.countFor(deck) }),
            });
            row.createEl('button', {
                cls: 'fakecard-deck-manager-rename',
                text: tt('Rename'),
            }).addEventListener('click', () => this.startEditing(deck));
        }
        this.listEl.querySelector<HTMLElement>('.is-selected')?.scrollIntoView({
            block: 'nearest',
        });
    }

    private startEditing(deck: string): void {
        this.editing = deck;
        this.editingValue = deckDisplayName(deck);
        this.renderList();
        const input = this.listEl.querySelector<HTMLInputElement>('.fakecard-deck-rename-input');
        input?.focus();
        input?.select();
    }

    private cancelEditing(): void {
        this.editing = null;
        this.editingValue = '';
        this.renderList();
    }

    private async ensureLoaded(): Promise<void> {
        if (!this.loadPromise) return;
        try {
            await this.loadPromise;
        } catch {
            // load() already told the user; the action can stop here.
        }
    }

    private async createDeck(): Promise<void> {
        if (this.busy) return;
        await this.ensureLoaded();
        if (!this.loaded) return;
        const name = this.input.value.trim();
        const error = deckNameError(this.decks, name);
        if (error === 'empty') {
            new Notice(tt('Deck name cannot be empty.'));
            this.input.focus();
            return;
        }
        if (error === 'exists' || this.decks.some((deck) => deckDisplayName(deck) === name)) {
            new Notice(tt('A deck with this name already exists.'));
            this.input.focus();
            return;
        }

        this.busy = true;
        try {
            const next = [...this.decks, name];
            await this.plugin.store.saveDecks(next);
            this.decks = next;
            this.selected = name;
            this.input.value = '';
            this.renderList();
            this.options.onChange?.({
                decks: [...this.decks],
                selected: this.selected,
                created: name,
            });
            await this.plugin.saveSettings();
            this.plugin.refreshStatusBar();
            this.input.focus();
        } catch (error) {
            console.error('fakecard: could not create deck', name, error);
            new Notice(tt('Could not create the deck.'));
        } finally {
            this.busy = false;
        }
    }

    private async commitRename(from: string, raw: string): Promise<void> {
        if (this.busy) return;
        await this.ensureLoaded();
        if (!this.loaded) return;
        const to = raw.trim();
        const error = renameDeckError(this.decks, from, to);
        if (error === 'empty') {
            new Notice(tt('Deck name cannot be empty.'));
            return;
        }
        if (error === 'same' || to === deckDisplayName(from)) {
            this.cancelEditing();
            return;
        }
        if (error === 'exists'
            || this.decks.some((deck) => deck !== from && deckDisplayName(deck) === to)) {
            new Notice(tt('A deck with this name already exists.'));
            return;
        }

        this.busy = true;
        try {
            const result = await renameDeck(this.plugin, from, to);
            if (!result.ok) {
                if (result.error === 'failed') new Notice(tt('Could not rename the deck.'));
                return;
            }
            this.decks = applyDeckRename(this.decks, from, to);
            this.cards = await this.plugin.store.list();
            if (this.selected === from) this.selected = to;
            this.editing = null;
            this.editingValue = '';
            this.renderList();
            this.options.onChange?.({
                decks: [...this.decks],
                selected: this.selected,
                renamed: { from, to },
            });
        } finally {
            this.busy = false;
        }
    }
}
