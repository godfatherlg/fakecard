import { App, Modal, Notice, TFile } from 'obsidian';

import type { CardRecord } from './card';
import { copyImage, copyText } from './clipboard';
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
        this.titleEl.setText(tt('Copy for AI'));
        this.contentEl.addClass('fakecard-copy-panel');

        const intro = this.contentEl.createDiv({ cls: 'fakecard-copy-intro' });
        intro.setText(tt('Only the question side is shown and copied. The answer never appears here.'));

        const questionBlock = this.contentEl.createDiv({ cls: 'fakecard-copy-block' });
        questionBlock.createDiv({
            cls: 'fakecard-copy-label',
            text: tt('Question prompt'),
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
            cls: 'fakecard-copy-secondary',
            text: tt('Copy card ID'),
        }).addEventListener('click', () => { void this.copyId(); });
        actions.createEl('button', {
            cls: 'mod-cta fakecard-copy-submit',
            text: tt('Finish and copy to clipboard'),
        }).addEventListener('click', () => { void this.finish(); });
        actions.createEl('button', {
            cls: 'fakecard-copy-secondary',
            text: tt('Cancel'),
        }).addEventListener('click', () => this.close());

        this.contentEl.addEventListener('paste', (event) => {
            const files = Array.from(event.clipboardData?.files ?? [])
                .filter((file) => file.type.startsWith('image/'));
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

    private questionText(): string {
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
            text: tt('Draw with a pen, or drop/paste a photo here.'),
        });

        const toolbar = block.createDiv({ cls: 'fakecard-copy-toolbar' });
        const upload = toolbar.createEl('button', {
            cls: 'fakecard-copy-secondary',
            text: tt('Upload photo'),
        });
        upload.addEventListener('click', () => this.openImagePicker());

        const write = toolbar.createEl('button', {
            cls: 'fakecard-copy-secondary',
            text: tt('Open handwriting pad'),
        });
        write.addEventListener('click', () => this.openHandwritingPad());

        const drop = block.createDiv({
            cls: 'fakecard-copy-drop',
            text: tt('Drop or paste a photo here'),
        });
        drop.addEventListener('dragover', (event) => {
            event.preventDefault();
            drop.addClass('is-over');
        });
        drop.addEventListener('dragleave', () => drop.removeClass('is-over'));
        drop.addEventListener('drop', (event) => {
            event.preventDefault();
            drop.removeClass('is-over');
            this.addUploads(Array.from(event.dataTransfer?.files ?? [])
                .filter((file) => file.type.startsWith('image/')));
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

    private openImagePicker(): void {
        new VaultImagePickerModal(this.app, (blob) => this.addUploads([blob])).open();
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
        const lines = [
            `【${tt('Card ID')}】`,
            this.card.id,
            '',
            `【${tt('Question prompt')}】`,
            this.questionEl.value.trim() || '—',
        ];
        const notes = this.notesEl.value.trim();
        if (notes) {
            lines.push('', `【${tt('Supplementary notes')}】`, notes);
        }
        return lines.join('\n');
    }

    private async copyId(): Promise<void> {
        const copied = await copyText(this.card.id);
        new Notice(copied
            ? tt('Card ID copied to the clipboard.')
            : tt('Could not access the clipboard.'));
    }

    private async finish(): Promise<void> {
        const text = this.composeText();
        const extras = await this.attachmentBlobs();
        const hasNotes = this.notesEl.value.trim().length > 0;

        // An image card with no additions is exactly "the masked picture".
        if (this.card.type === 'image' && !hasNotes && extras.length === 0 && this.maskedBlob) {
            if (await copyImage(this.maskedBlob)) {
                new Notice(tt('Masked picture copied to the clipboard.'));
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
            let composed: Blob | null = null;
            try {
                composed = await composeClipboardImage(text, blobs);
            } catch {
                composed = null;
            }
            if (composed && await copyImage(composed)) {
                new Notice(tt('Content copied to the clipboard.'));
                return;
            }
            const fallback = await copyText(text);
            new Notice(fallback
                ? tt('The image could not be copied; the text was copied instead.')
                : tt('Could not access the clipboard.'));
            return;
        }

        const copied = await copyText(text);
        new Notice(copied
            ? tt('Content copied to the clipboard.')
            : tt('Could not access the clipboard.'));
    }

    private async attachmentBlobs(): Promise<Blob[]> {
        const blobs = [...this.uploads];
        if (this.handwritingBlob) blobs.push(this.handwritingBlob);
        return blobs;
    }
}

/** Draw the copied text and images into one PNG for image-bearing cards. */
async function composeClipboardImage(text: string, blobs: Blob[]): Promise<Blob | null> {
    const canvas = createEl('canvas');
    const context = canvas.getContext('2d');
    if (!context) return null;

    // Keep handwriting at its native resolution; a 1000px-wide composite
    // made strokes noticeably soft after the 2400px pad was scaled down.
    const width = 2560;
    const padding = 64;
    const lineHeight = 48;
    context.font = '34px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const lines = wrapText(context, text, width - padding * 2);
    const images = await Promise.all(blobs.map(loadImage));
    const imageHeights = images.map((image) => {
        const maxWidth = width - padding * 2;
        const scale = Math.min(1, maxWidth / image.naturalWidth);
        return Math.max(1, Math.round(image.naturalHeight * scale));
    });
    const textHeight = lines.length * lineHeight;
    const imagesHeight = imageHeights.reduce((sum, height) => sum + height + 18, 0);
    canvas.width = width;
    canvas.height = Math.max(240, padding * 2 + textHeight + imagesHeight);

    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#111';
    context.font = '34px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    let y = padding;
    for (const line of lines) {
        context.fillText(line, padding, y);
        y += lineHeight;
    }
    for (let i = 0; i < images.length; i++) {
        const image = images[i];
        const maxWidth = width - padding * 2;
        const scale = Math.min(1, maxWidth / image.naturalWidth);
        const drawWidth = Math.max(1, Math.round(image.naturalWidth * scale));
        const drawHeight = imageHeights[i];
        context.drawImage(image, padding, y + 9, drawWidth, drawHeight);
        y += drawHeight + 18;
    }
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const lines: string[] = [];
    for (const paragraph of text.split('\n')) {
        if (!paragraph) {
            lines.push('');
            continue;
        }
        let line = '';
        for (const char of paragraph) {
            const next = line + char;
            if (line && context.measureText(next).width > maxWidth) {
                lines.push(line);
                line = char;
            } else {
                line = next;
            }
        }
        lines.push(line);
    }
    return lines;
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blob);
        const image = createEl('img');
        image.onload = () => {
            URL.revokeObjectURL(url);
            resolve(image);
        };
        image.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Could not load image'));
        };
        image.src = url;
    });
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

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg']);
const PICKER_FOLDER_KEY = 'fakecard:copy-image-folder';
const ALL_FOLDERS = '*';

/** Pick an existing vault image; remembers the folder and puts newest first. */
class VaultImagePickerModal extends Modal {
    private grid!: HTMLElement;

    constructor(app: App, private onPick: (blob: Blob) => void) {
        super(app);
    }

    onOpen(): void {
        this.modalEl.addClass('fakecard-image-picker-modal');
        this.titleEl.setText(tt('Choose a picture from the vault'));

        const files = this.app.vault.getFiles()
            .filter((file) => IMAGE_EXTENSIONS.has(file.extension.toLowerCase()));
        const folders = Array.from(new Set(files.map((file) => file.parent?.path || '/')))
            .sort((a, b) => a.localeCompare(b));
        const saved = this.savedFolder();
        const initial = saved === ALL_FOLDERS || (saved && folders.includes(saved))
            ? saved
            : ALL_FOLDERS;

        const bar = this.contentEl.createDiv({ cls: 'fakecard-image-picker-bar' });
        bar.createSpan({ text: tt('Folder') });
        const select = bar.createEl('select', { cls: 'dropdown' });
        select.createEl('option', { value: ALL_FOLDERS, text: tt('All folders') });
        for (const folder of folders) {
            select.createEl('option', { value: folder, text: folder });
        }
        select.value = initial;
        select.addEventListener('change', () => {
            this.saveFolder(select.value);
            this.renderGrid(files, select.value);
        });

        this.contentEl.createDiv({
            cls: 'fakecard-copy-hint',
            text: tt('Newest pictures in this folder are shown first.'),
        });
        this.grid = this.contentEl.createDiv({ cls: 'fakecard-image-picker-grid' });
        this.renderGrid(files, initial);
    }

    private renderGrid(files: TFile[], folder: string): void {
        this.grid.empty();
        const visible = files
            .filter((file) => folder === ALL_FOLDERS || (file.parent?.path || '/') === folder)
            .sort((a, b) => b.stat.mtime - a.stat.mtime);
        if (visible.length === 0) {
            this.grid.createDiv({
                cls: 'fakecard-copy-hint',
                text: tt('No pictures in this folder.'),
            });
            return;
        }
        for (const file of visible) {
            const button = this.grid.createEl('button', {
                cls: 'fakecard-image-picker-item',
                attr: { 'aria-label': file.path },
            });
            button.createEl('img', {
                attr: {
                    src: this.app.vault.getResourcePath(file),
                    alt: file.basename,
                },
            });
            button.createSpan({ text: file.basename });
            button.addEventListener('click', () => {
                void this.pick(file);
            });
        }
    }

    private async pick(file: TFile): Promise<void> {
        try {
            const buffer = await this.app.vault.readBinary(file);
            const mime = file.extension.toLowerCase() === 'jpg'
                || file.extension.toLowerCase() === 'jpeg'
                ? 'image/jpeg'
                : `image/${file.extension.toLowerCase()}`;
            this.onPick(new Blob([buffer], { type: mime }));
            this.close();
        } catch {
            new Notice(tt('Could not load the picture.'));
        }
    }

    private savedFolder(): string | null {
        const value: unknown = this.app.loadLocalStorage(PICKER_FOLDER_KEY);
        return typeof value === 'string' ? value : null;
    }

    private saveFolder(folder: string): void {
        this.app.saveLocalStorage(PICKER_FOLDER_KEY, folder);
    }
}
