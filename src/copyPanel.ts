import { App, Modal, Notice } from 'obsidian';

import type { CardRecord } from './card';
import { copyImage, copyText, copyTextAndImages } from './clipboard';
import { maskedClozeText } from './gradingCopy';
import type { CopyMode } from './gradingCopy';
import { imageCardClipboardBlob } from './imageClipboard';
import { tt } from './i18n';
import { bindAutoSize } from './ui';

export interface CopyPanelOptions {
    /** Simple puts the card id in the question field; full puts the question. */
    copyMode: CopyMode;
    /** Image cards always copy their masked question picture. */
    maskAllGroups: boolean;
    /** When an image card has OCR text, it replaces the picture. */
    ocrText?: string;
    onClose?: () => void;
}

/**
 * The "copy for an AI" scratch panel.
 *
 * It deliberately never shows or copies the reference answer: the panel only
 * carries the card id, the question side and whatever the user adds.
 */
export class CopyPanelModal extends Modal {
    private questionEl!: HTMLTextAreaElement;
    private notesEl!: HTMLTextAreaElement;
    private uploadList!: HTMLElement;
    private pasteTarget!: HTMLElement;
    private handwritingPreview!: HTMLElement;
    private handwritingBlob: Blob | null = null;
    private uploads: Blob[] = [];
    private uploadUrls: string[] = [];
    private maskedBlob: Blob | null = null;
    private maskedUrl: string | null = null;

    constructor(
        app: App,
        private card: CardRecord,
        private options: CopyPanelOptions,
    ) {
        super(app);
    }

    async onOpen(): Promise<void> {
        this.modalEl.addClass('fakecard-copy-modal');
        this.titleEl.setText(tt('Answer panel'));
        this.contentEl.addClass('fakecard-copy-panel');

        const intro = this.contentEl.createDiv({ cls: 'fakecard-copy-intro' });
        intro.setText(tt('Simple copies the card ID and your answer; full also adds the question. The reference answer never appears.'));

        const questionBlock = this.contentEl.createDiv({ cls: 'fakecard-copy-block' });
        questionBlock.createDiv({
            cls: 'fakecard-copy-label',
            text: this.options.copyMode === 'id' ? tt('Card ID') : tt('Question prompt'),
        });
        this.questionEl = questionBlock.createEl('textarea', {
            cls: 'fakecard-copy-question',
            attr: { rows: '1' },
        });
        this.questionEl.value = this.options.copyMode === 'id'
            ? this.card.id
            : this.questionText();
        bindAutoSize(this.questionEl);
        window.setTimeout(() => bindAutoSize(this.questionEl), 0);

        if (this.card.type === 'image') {
            const preview = this.contentEl.createDiv({ cls: 'fakecard-copy-image-preview' });
            if (this.hasOcr) {
                preview.createDiv({ cls: 'fakecard-copy-ocr', text: this.questionText() });
            } else {
                const img = preview.createEl('img', { attr: { alt: tt('Masked picture') } });
                try {
                    this.maskedBlob = await imageCardClipboardBlob(
                        this.app,
                        this.card,
                        false,
                        this.options.maskAllGroups,
                    );
                } catch {
                    this.maskedBlob = null;
                }
                if (this.maskedBlob) {
                    this.maskedUrl = URL.createObjectURL(this.maskedBlob);
                    img.src = this.maskedUrl;
                } else {
                    preview.createSpan({ text: tt('The masked picture could not be loaded.') });
                }
            }
        }

        const notesBlock = this.contentEl.createDiv({ cls: 'fakecard-copy-block' });
        notesBlock.createDiv({
            cls: 'fakecard-copy-label',
            text: tt('Supplementary notes or voice transcription'),
        });
        this.notesEl = notesBlock.createEl('textarea', {
            cls: 'fakecard-copy-notes',
            attr: {
                rows: '4',
                placeholder: tt('Type, dictate with your system voice input, or paste here.'),
            },
        });

        this.renderAttachments();

        const actions = this.contentEl.createDiv({ cls: 'fakecard-copy-actions' });
        actions.createEl('button', {
            cls: 'mod-cta fakecard-copy-submit',
            text: tt('Finish and copy to clipboard'),
        }).addEventListener('click', () => { void this.finish(); });
        actions.createEl('button', {
            cls: 'fakecard-copy-secondary',
            text: tt('Cancel'),
        }).addEventListener('click', () => this.close());

        this.contentEl.addEventListener('paste', (event) => {
            const files = this.imageFilesFromClipboard(event.clipboardData);
            if (files.length > 0) this.addUploads(files);
        });

        // Voice transcription is the common path: let the user start dictating
        // immediately without a second click. Defer so the modal's own focus
        // pass does not move it back to the first textarea.
        window.setTimeout(() => this.notesEl.focus(), 0);
    }

    onClose(): void {
        for (const url of this.uploadUrls) URL.revokeObjectURL(url);
        this.uploadUrls = [];
        if (this.maskedUrl) URL.revokeObjectURL(this.maskedUrl);
        this.maskedUrl = null;
        this.options.onClose?.();
    }

    private get hasOcr(): boolean {
        return this.card.type === 'image' && Boolean(this.options.ocrText?.trim());
    }

    private questionText(): string {
        if (this.hasOcr) {
            return maskedClozeText(this.options.ocrText ?? '');
        }
        if (this.card.type === 'cloze' && this.card.clozeText) {
            return maskedClozeText(this.card.clozeText);
        }
        if (this.card.type === 'map' && this.card.mapText) {
            return maskedClozeText(this.card.mapText);
        }
        return this.card.front;
    }

    private attachmentArea(): HTMLElement {
        const block = this.contentEl.createDiv({ cls: 'fakecard-copy-block' });
        block.createDiv({
            cls: 'fakecard-copy-label',
            text: tt('Handwriting or photo'),
        });
        const hint = block.createDiv({
            cls: 'fakecard-copy-hint',
            text: tt('Draw with a pen, drag a photo in, or choose a file from your computer.'),
        });

        const toolbar = block.createDiv({ cls: 'fakecard-copy-toolbar' });
        const upload = toolbar.createEl('button', {
            cls: 'fakecard-copy-secondary',
            text: tt('Upload photo'),
        });
        // A native file input can reach any folder on the computer, unlike a
        // vault-only picker. The OS remembers its own last-used directory.
        const fileInput = toolbar.createEl('input', {
            cls: 'fakecard-copy-file',
            attr: {
                type: 'file',
                accept: 'image/*',
                multiple: 'multiple',
            },
        });
        fileInput.addEventListener('change', () => {
            this.addUploads(Array.from(fileInput.files ?? []));
            fileInput.value = '';
        });
        upload.addEventListener('click', () => fileInput.click());

        const paste = toolbar.createEl('button', {
            cls: 'fakecard-copy-secondary',
            text: tt('Paste image'),
        });
        paste.addEventListener('click', () => { void this.pasteImage(); });

        const write = toolbar.createEl('button', {
            cls: 'fakecard-copy-secondary',
            text: tt('Open handwriting pad'),
        });
        write.addEventListener('click', () => this.openHandwritingPad());

        const drop = block.createDiv({
            cls: 'fakecard-copy-drop',
            text: tt('Click here, then press Ctrl+V to paste an image. You can also drag one in.'),
            attr: { tabindex: '0', role: 'button' },
        });
        this.pasteTarget = drop;
        drop.addEventListener('click', () => drop.focus());
        drop.addEventListener('dragover', (event) => {
            event.preventDefault();
            drop.addClass('is-over');
        });
        drop.addEventListener('dragleave', () => drop.removeClass('is-over'));
        drop.addEventListener('drop', (event) => {
            event.preventDefault();
            drop.removeClass('is-over');
            this.addUploads(this.imageFilesFromClipboard(event.dataTransfer));
        });

        this.handwritingPreview = block.createDiv({ cls: 'fakecard-copy-handwriting-preview' });
        this.uploadList = block.createDiv({ cls: 'fakecard-copy-uploads' });
        hint.setAttr('aria-hidden', 'true');
        return block;
    }

    private renderAttachments(): void {
        this.attachmentArea();
    }

    private openHandwritingPad(): void {
        new HandwritingModal(this.app, (blob) => {
            this.handwritingBlob = blob;
            this.renderHandwritingPreview();
        }).open();
    }

    private renderHandwritingPreview(): void {
        this.handwritingPreview.empty();
        if (!this.handwritingBlob) return;
        const figure = this.handwritingPreview.createEl('figure', { cls: 'fakecard-copy-upload' });
        const url = URL.createObjectURL(this.handwritingBlob);
        this.uploadUrls.push(url);
        figure.createEl('img', { attr: { src: url, alt: tt('Handwriting preview') } });
        const remove = figure.createEl('button', {
            cls: 'fakecard-copy-secondary',
            text: tt('Remove handwriting'),
        });
        remove.addEventListener('click', () => {
            this.handwritingBlob = null;
            this.renderHandwritingPreview();
        });
    }

    private imageFilesFromClipboard(data: DataTransfer | null): Blob[] {
        if (!data) return [];
        const files = Array.from(data.files).filter((file) => file.type.startsWith('image/'));
        if (files.length > 0) return files;
        return Array.from(data.items)
            .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
            .map((item) => item.getAsFile())
            .filter((file): file is File => file !== null);
    }

    private async pasteImage(): Promise<void> {
        try {
            if (!navigator.clipboard?.read) throw new Error('No clipboard read API');
            const items = await navigator.clipboard.read();
            const images: Blob[] = [];
            for (const item of items) {
                for (const type of item.types) {
                    if (type.startsWith('image/')) images.push(await item.getType(type));
                }
            }
            if (images.length > 0) {
                this.addUploads(images);
                return;
            }
            new Notice(tt('No picture in the clipboard. Click the dashed area and press Ctrl+V.'));
        } catch {
            this.pasteTarget.focus();
            new Notice(tt('Press Ctrl+V to paste the picture.'));
        }
    }

    private addUploads(files: Blob[]): void {
        for (const file of files) {
            if (!file.type.startsWith('image/')) continue;
            this.uploads.push(file);
            const url = URL.createObjectURL(file);
            this.uploadUrls.push(url);
            const figure = this.uploadList.createEl('figure', { cls: 'fakecard-copy-upload' });
            figure.createEl('img', { attr: { src: url, alt: tt('Uploaded handwriting photo') } });
        }
    }

    private composeText(): string {
        // Simple mode carries the lookup key and the user's own answer. Full
        // mode adds the question side on top of that, with no section labels
        // and no reference answer.
        const lines = [this.card.id];
        if (this.options.copyMode === 'full') {
            const question = this.questionEl.value.trim();
            if (question) lines.push(question);
        }
        const notes = this.notesEl.value.trim();
        if (notes) lines.push(notes);
        return lines.join('\n');
    }

    private async finish(): Promise<void> {
        const text = this.composeText();
        const extras = await this.attachmentBlobs();
        const hasNotes = this.notesEl.value.trim().length > 0;

        // An image card with OCR copies its text instead of the picture.
        if (this.hasOcr) {
            if (await copyText(text)) {
                this.close();
                return;
            }
            new Notice(tt('Could not access the clipboard.'));
            return;
        }

        // An image card with no additions is exactly "the masked picture".
        if (this.card.type === 'image' && !hasNotes && extras.length === 0 && this.maskedBlob) {
            if (await copyImage(this.maskedBlob)) {
                this.close();
                return;
            }
            const fallback = await copyText(text);
            new Notice(fallback
                ? tt('The image could not be copied; the text was copied instead.')
                : tt('Could not access the clipboard.'));
            return;
        }

        if (this.card.type === 'image' || extras.length > 0) {
            const blobs = [
                ...(this.maskedBlob ? [this.maskedBlob] : []),
                ...extras,
            ];
            if (await copyTextAndImages(text, blobs)) {
                this.close();
                return;
            }
            const fallback = await copyText(text);
            new Notice(fallback
                ? tt('The pictures could not be copied; the text was copied instead.')
                : tt('Could not access the clipboard.'));
            return;
        }

        if (await copyText(text)) {
            this.close();
            return;
        }
        new Notice(tt('Could not access the clipboard.'));
    }

    private async attachmentBlobs(): Promise<Blob[]> {
        const blobs = [...this.uploads];
        if (this.handwritingBlob) blobs.push(this.handwritingBlob);
        return blobs;
    }
}

/** A full-size pad: the panel keeps only a small preview afterwards. */
class HandwritingModal extends Modal {
    private canvas!: HTMLCanvasElement;
    private drawing = false;
    private last = { x: 0, y: 0 };

    constructor(app: App, private onDone: (blob: Blob) => void) {
        super(app);
    }

    onOpen(): void {
        this.modalEl.addClass('fakecard-handwriting-modal');
        this.titleEl.setText(tt('Handwriting pad'));
        this.contentEl.addClass('fakecard-handwriting-content');

        const pad = this.contentEl.createDiv({ cls: 'fakecard-handwriting-pad' });
        this.canvas = pad.createEl('canvas', { cls: 'fakecard-handwriting-canvas' });
        this.canvas.width = 2400;
        this.canvas.height = 1600;
        this.resetCanvas();
        this.bindDrawing();

        const actions = this.contentEl.createDiv({ cls: 'fakecard-copy-actions' });
        actions.createEl('button', {
            cls: 'fakecard-copy-secondary',
            text: tt('Clear handwriting'),
        }).addEventListener('click', () => this.resetCanvas());
        actions.createEl('button', {
            cls: 'fakecard-copy-secondary',
            text: tt('Cancel'),
        }).addEventListener('click', () => this.close());
        actions.createEl('button', {
            cls: 'mod-cta',
            text: tt('Done'),
        }).addEventListener('click', () => {
            this.canvas.toBlob((blob) => {
                if (blob) this.onDone(blob);
                this.close();
            }, 'image/png');
        });
    }

    private resetCanvas(): void {
        const ctx = this.canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
    }

    private bindDrawing(): void {
        const ctx = this.canvas.getContext('2d');
        if (!ctx) return;
        const point = (event: PointerEvent): { x: number; y: number } => {
            const rect = this.canvas.getBoundingClientRect();
            return {
                x: ((event.clientX - rect.left) / rect.width) * this.canvas.width,
                y: ((event.clientY - rect.top) / rect.height) * this.canvas.height,
            };
        };
        this.canvas.addEventListener('pointerdown', (event) => {
            event.preventDefault();
            this.drawing = true;
            this.last = point(event);
            this.canvas.setPointerCapture(event.pointerId);
        });
        this.canvas.addEventListener('pointermove', (event) => {
            if (!this.drawing) return;
            event.preventDefault();
            const next = point(event);
            ctx.beginPath();
            ctx.moveTo(this.last.x, this.last.y);
            ctx.lineTo(next.x, next.y);
            ctx.stroke();
            this.last = next;
        });
        const end = (event: PointerEvent): void => {
            this.drawing = false;
            if (this.canvas.hasPointerCapture(event.pointerId)) {
                this.canvas.releasePointerCapture(event.pointerId);
            }
        };
        this.canvas.addEventListener('pointerup', end);
        this.canvas.addEventListener('pointercancel', end);
        this.canvas.addEventListener('pointerleave', end);
    }
}
