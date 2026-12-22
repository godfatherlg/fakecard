import { App, Modal, Setting } from 'obsidian';

import type { CardRecord } from './card';
import type FakeCardPlugin from '../main';
import { tt } from './i18n';
import { autoSizeTextarea } from './ui';

/** Edit recall path / differentiation notes. */
class StudyNotesModal extends Modal {
    private pathEl!: HTMLTextAreaElement;
    private diffEl!: HTMLTextAreaElement;

    constructor(
        app: App,
        private plugin: FakeCardPlugin,
        private card: CardRecord,
        private onSaved?: () => void,
    ) {
        super(app);
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.addClass('fakecard-study-modal');
        contentEl.createEl('h2', { text: tt('Edit recall path and differentiation notes') });

        contentEl.createEl('label', { cls: 'fakecard-field-label', text: tt('Recall path') });
        this.pathEl = contentEl.createEl('textarea', {
            cls: 'fakecard-study-input',
            attr: { rows: '3' },
        });
        this.pathEl.value = this.card.pathPoint ?? '';
        autoSizeTextarea(this.pathEl);

        contentEl.createEl('label', { cls: 'fakecard-field-label', text: tt('Differentiation point') });
        this.diffEl = contentEl.createEl('textarea', {
            cls: 'fakecard-study-input',
            attr: { rows: '3' },
        });
        this.diffEl.value = this.card.differentiationPoint ?? '';
        autoSizeTextarea(this.diffEl);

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

    private async save(): Promise<void> {
        const path = this.pathEl.value.trim();
        const diff = this.diffEl.value.trim();
        if (path) this.card.pathPoint = path;
        else delete this.card.pathPoint;
        if (diff) this.card.differentiationPoint = diff;
        else delete this.card.differentiationPoint;
        this.card.updated = new Date().toISOString();
        await this.plugin.store.save(this.card);
        this.plugin.refreshStatusBar();
        this.plugin.notifyCardEdited();
        this.close();
        this.onSaved?.();
    }

    onClose(): void {
        this.contentEl.empty();
    }
}

export function openStudyNotesModal(
    app: App,
    plugin: FakeCardPlugin,
    card: CardRecord,
    onSaved?: () => void,
): void {
    new StudyNotesModal(app, plugin, card, onSaved).open();
}

/**
 * Quick metadata button for card edit panels: edit recall path and
 * differentiation notes without leaving the panel.
 */
export function renderCardStudyTools(
    container: HTMLElement,
    app: App,
    plugin: FakeCardPlugin,
    card: CardRecord,
    onChanged?: () => void,
): HTMLElement {
    const row = container.createDiv({ cls: 'fakecard-panel-study-tools' });
    const editButton = row.createEl('button', {
        cls: 'fakecard-panel-study-edit',
        text: `✎ ${tt('Edit recall path and differentiation notes')}`,
        attr: { type: 'button' },
    });
    editButton.addEventListener('click', () => {
        openStudyNotesModal(app, plugin, card, () => {
            onChanged?.();
        });
    });
    return row;
}
