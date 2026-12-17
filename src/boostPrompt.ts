import { App, Modal } from 'obsidian';

import { tt, ttf } from './i18n';

export interface BoostPromptOptions {
    title: string;
    description: string;
    inputLabel: string;
    max: number;
    confirmText: string;
    onConfirm: (count: number) => void;
}

/**
 * Asks how many extra cards to allow after a session. The amount is entered by
 * the reader instead of always adding a fixed step, and is scoped to the deck
 * shown in the description.
 */
export class BoostCountModal extends Modal {
    constructor(app: App, private options: BoostPromptOptions) {
        super(app);
    }

    onOpen(): void {
        this.titleEl.setText(this.options.title);
        const { contentEl } = this;
        contentEl.createEl('p', { text: this.options.description });

        const field = contentEl.createDiv({ cls: 'fakecard-boost-field' });
        field.createEl('label', {
            text: this.options.inputLabel,
            attr: { for: 'fakecard-boost-count' },
        });
        const input = field.createEl('input', {
            type: 'number',
            cls: 'fakecard-boost-input',
            attr: {
                id: 'fakecard-boost-count',
                min: '1',
                max: String(this.options.max),
                step: '1',
                inputmode: 'numeric',
                placeholder: ttf('1 to {max}', { max: this.options.max }),
            },
        });
        const error = field.createEl('p', { cls: 'fakecard-boost-error' });

        const buttons = contentEl.createDiv({ cls: 'modal-button-container' });
        buttons.createEl('button', { text: tt('Cancel') }).addEventListener('click', () => this.close());
        const confirm = buttons.createEl('button', { cls: 'mod-cta', text: this.options.confirmText });
        const submit = (): void => {
            const parsed = Number(input.value.trim());
            if (!Number.isFinite(parsed)
                || !Number.isInteger(parsed)
                || parsed < 1
                || parsed > this.options.max) {
                error.setText(ttf('Enter a whole number from 1 to {max}.', { max: this.options.max }));
                input.focus();
                return;
            }
            this.close();
            this.options.onConfirm(parsed);
        };
        confirm.addEventListener('click', submit);
        input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                submit();
            }
        });
        input.addEventListener('input', () => error.setText(''));
        window.setTimeout(() => {
            input.focus();
            input.select();
        }, 0);
    }

    onClose(): void {
        this.contentEl.empty();
    }
}
