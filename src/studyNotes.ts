import { App, Modal, Notice, Setting } from 'obsidian';
import type { CardRecord } from './card';
import type FakeCardPlugin from '../main';
import { tt } from './i18n';
import { bindAutoSize } from './ui';

/**
 * Edit the two answer-side memory notes without changing the card's main text.
 *
 * They are deliberately separate from Question and Answer: they explain how to
 * get to the answer or how to tell it apart from a neighbour, and they are shown
 * collapsed after the answer is revealed.
 */
export class StudyNotesModal extends Modal {
    private pathEl!: HTMLTextAreaElement;
    private diffEl!: HTMLTextAreaElement;

    constructor(
        app: App,
        private plugin: FakeCardPlugin,
        private card: CardRecord,
        private onSaved?: () => void,
        private onClosed?: () => void,
    ) {
        super(app);
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.createEl('h2', { text: tt('Edit recall path and differentiation notes') });
        contentEl.createEl('p', {
            cls: 'fakecard-help',
            text: tt('These notes appear on the answer side only, collapsed by default. Use them for the route from question to answer, or for what this card is easily confused with.'),
        });

        contentEl.createEl('label', { cls: 'fakecard-field-label', text: tt('Recall path') });
        this.pathEl = contentEl.createEl('textarea', {
            cls: 'fakecard-cloze-editor fakecard-autosize fakecard-qa-field',
        });
        this.pathEl.rows = 3;
        this.pathEl.value = this.card.pathPoint ?? '';
        this.pathEl.placeholder = tt('What mistake happened, how to understand it, and how to get from the question to the answer.');
        bindAutoSize(this.pathEl);

        contentEl.createEl('label', { cls: 'fakecard-field-label', text: tt('Differentiation point') });
        this.diffEl = contentEl.createEl('textarea', {
            cls: 'fakecard-cloze-editor fakecard-autosize fakecard-qa-field',
        });
        this.diffEl.rows = 3;
        this.diffEl.value = this.card.differentiationPoint ?? '';
        this.diffEl.placeholder = tt('Which other concept or card this gets mixed with, and how to tell them apart.');
        bindAutoSize(this.diffEl);

        new Setting(contentEl)
            .addButton((button) => button
                .setButtonText(tt('Save changes'))
                .setCta()
                .onClick(() => {
                    void this.save();
                }))
            .addButton((button) => button
                .setButtonText(tt('Cancel'))
                .onClick(() => this.close()));
    }

    onClose(): void {
        this.contentEl.empty();
        this.onClosed?.();
    }

    private async save(): Promise<void> {
        this.card.pathPoint = this.pathEl.value.trim() || undefined;
        this.card.differentiationPoint = this.diffEl.value.trim() || undefined;
        this.card.updated = new Date().toISOString();
        if (!await this.plugin.store.save(this.card)) {
            new Notice(tt('Could not save this card.'));
            return;
        }
        new Notice(tt('Card saved.'));
        this.close();
        this.onSaved?.();
    }
}
