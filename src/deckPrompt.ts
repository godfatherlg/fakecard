import { App, Modal, Notice } from 'obsidian';

import { tt } from './i18n';
import type FakeCardPlugin from '../main';

/**
 * Create a deck without leaving the card panel.
 *
 * `decks.json` is the source of truth; this only adds a name and hands it back
 * to the select that opened the dialog, so the panel can use it immediately.
 */
export function openNewDeckModal(
    app: App,
    plugin: FakeCardPlugin,
    onCreated: (deck: string) => void,
): void {
    new NewDeckModal(app, plugin, onCreated).open();
}

class NewDeckModal extends Modal {
    private input!: HTMLInputElement;
    private busy = false;

    constructor(
        app: App,
        private readonly plugin: FakeCardPlugin,
        private readonly onCreated: (deck: string) => void,
    ) {
        super(app);
    }

    onOpen(): void {
        this.titleEl.setText(tt('New deck'));
        this.contentEl.createEl('p', {
            text: tt('Create a deck now; it will be selected in the card panel.'),
        });

        this.input = this.contentEl.createEl('input', {
            cls: 'fakecard-deck-name',
            attr: { type: 'text', placeholder: tt('Deck name') },
        });

        const buttons = this.contentEl.createDiv({ cls: 'modal-button-container' });
        buttons.createEl('button', {
            text: tt('Cancel'),
        }).addEventListener('click', () => this.close());
        buttons.createEl('button', {
            cls: 'mod-cta',
            text: tt('Create'),
        }).addEventListener('click', () => { void this.create(); });

        this.input.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            void this.create();
        });
        window.setTimeout(() => this.input.focus(), 0);
    }

    private async create(): Promise<void> {
        if (this.busy) return;
        const name = this.input.value.trim();
        if (!name) {
            new Notice(tt('Deck name cannot be empty.'));
            return;
        }

        this.busy = true;
        try {
            const decks = await this.plugin.store.loadDecks();
            if (!decks.includes(name)) {
                await this.plugin.store.saveDecks([...decks, name]);
            }
            this.onCreated(name);
            this.close();
        } catch {
            new Notice(tt('Could not create the deck.'));
        } finally {
            this.busy = false;
        }
    }
}
