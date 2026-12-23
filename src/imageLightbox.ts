import { App, Modal } from 'obsidian';

import type { CardRecord } from './card';
import { buildImageFigure, makeImageZoomable } from './imageFigure';
import { tt } from './i18n';

/**
 * A full-window view of an image card. The review pane has to leave room for
 * the toolbar and rating buttons, so a large screenshot is capped at 62vh.
 * This modal gives the picture the window instead, while keeping the same masks
 * and Ctrl+wheel zoom.
 */
export class ImageLightboxModal extends Modal {
    constructor(
        app: App,
        private readonly card: CardRecord,
        private readonly revealed: boolean,
        private readonly maskAll: boolean,
    ) {
        super(app);
    }

    onOpen(): void {
        this.modalEl.addClass('fakecard-image-lightbox');
        this.titleEl.setText(tt('Image'));

        const stage = this.contentEl.createDiv({ cls: 'fakecard-image-stage' });
        const figure = buildImageFigure(this.app, this.card, this.revealed, this.maskAll);
        if (!figure) {
            stage.createEl('p', { text: tt('This card has no picture to show.') });
            return;
        }
        stage.appendChild(figure);
        const image = figure.querySelector('img');
        if (image) void makeImageZoomable(image, stage, figure, 1);
    }

    onClose(): void {
        this.contentEl.empty();
    }
}
