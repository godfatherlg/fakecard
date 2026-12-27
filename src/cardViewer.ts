import { App, Component, Modal } from 'obsidian';
import type { CardRecord } from './card';
import { tt, ttf } from './i18n';
import { ReviewCardRenderer } from './reviewRender';
import { jumpToCardSource } from './sourceJump';
import type FakeCardPlugin from '../main';

/**
 * Read-only card preview opened from a note badge.
 *
 * Uses the same renderer as review (front first, Show answer reveals the
 * answer) but deliberately has no rating buttons, edit buttons or deck
 * actions: jumping to a card from a note must never change its schedule. The
 * Locate in Browse button hands the card over to Browse, where editing is a
 * deliberate next step.
 */
export class CardReadOnlyModal extends Modal {
    private cards: CardRecord[];
    private index: number;
    private revealed = false;
    private component: Component | null = null;
    private renderer: ReviewCardRenderer | null = null;

    constructor(
        app: App,
        private plugin: FakeCardPlugin,
        cards: CardRecord[],
        startIndex = 0,
    ) {
        super(app);
        this.cards = cards;
        this.index = cards.length > 0
            ? Math.max(0, Math.min(startIndex, cards.length - 1))
            : 0;
    }

    onOpen(): void {
        this.modalEl.addClass('fakecard-readonly-modal');
        this.render();
    }

    private disposeRenderer(): void {
        this.renderer?.close();
        this.renderer = null;
        this.component?.unload();
        this.component = null;
    }

    private render(): void {
        const { contentEl } = this;
        this.disposeRenderer();
        contentEl.empty();
        contentEl.addClass('fakecard-card-viewer');
        if (this.cards.length === 0) return;

        const card = this.cards[this.index];
        const header = contentEl.createDiv({ cls: 'fakecard-card-viewer-header' });
        const title = header.createDiv({ cls: 'fakecard-card-viewer-title' });
        title.createEl('h2', { text: tt('Card preview') });
        title.createSpan({ cls: 'fakecard-card-viewer-readonly', text: tt('Read-only') });
        if (card.type === 'map' && card.mapGroup) {
            title.createSpan({
                cls: 'fakecard-card-viewer-group',
                text: ttf('Mind map · group {group}', { group: card.mapGroup }),
            });
        }

        if (this.cards.length > 1) {
            const nav = header.createDiv({ cls: 'fakecard-card-viewer-nav' });
            const prev = nav.createEl('button', {
                text: '‹',
                attr: { 'aria-label': tt('Previous card') },
            });
            prev.disabled = this.index === 0;
            prev.addEventListener('click', () => {
                if (this.index === 0) return;
                this.index--;
                this.revealed = false;
                this.render();
            });
            nav.createSpan({
                cls: 'fakecard-card-viewer-count',
                text: `${this.index + 1} / ${this.cards.length}`,
            });
            const next = nav.createEl('button', {
                text: '›',
                attr: { 'aria-label': tt('Next card') },
            });
            next.disabled = this.index === this.cards.length - 1;
            next.addEventListener('click', () => {
                if (this.index >= this.cards.length - 1) return;
                this.index++;
                this.revealed = false;
                this.render();
            });
        }

        const body = contentEl.createDiv({ cls: 'fakecard-review-body fakecard-card-viewer-body' });
        if (card.type === 'map') body.addClass('is-map');
        this.component = new Component();
        this.component.load();
        this.renderer = new ReviewCardRenderer(this.app, this.plugin, this.component);

        if (!this.revealed) {
            const front = body.createDiv({ cls: 'fakecard-review-front' });
            if (card.type === 'qa') front.addClass('fakecard-qa-front');
            void this.renderer.render(front, card, false);
        } else if (card.type === 'qa') {
            const front = body.createDiv({ cls: 'fakecard-review-front fakecard-qa-front' });
            void this.renderer.render(front, card, false);
            const back = body.createDiv({ cls: 'fakecard-review-back' });
            void this.renderer.render(back, card, true);
        } else {
            const reveal = body.createDiv({ cls: 'fakecard-review-front' });
            void this.renderer.render(reveal, card, true);
        }

        const footer = contentEl.createDiv({ cls: 'fakecard-card-viewer-footer' });
        if (card.source.path) {
            footer.createSpan({
                cls: 'fakecard-preview-label fakecard-card-viewer-source',
                text: ttf('Source: {path}', { path: card.source.path }),
                attr: { 'aria-label': ttf('Source: {path}', { path: card.source.path }) },
            });
        }
        footer.createDiv({ cls: 'fakecard-card-viewer-spacer' });
        if (!this.revealed && card.type !== 'read') {
            footer.createEl('button', {
                cls: 'fakecard-card-viewer-show',
                text: tt('Show answer'),
            }).addEventListener('click', () => {
                this.revealed = true;
                this.render();
            });
        }
        footer.createEl('button', { text: tt('Locate in Browse') }).addEventListener('click', () => {
            this.close();
            void this.plugin.openBrowse(card.id);
        });
        if (card.source.path) {
            footer.createEl('button', { text: tt('↗ Open at source') }).addEventListener('click', () => {
                void jumpToCardSource(this.app, card).then((jumped) => {
                    if (jumped) this.close();
                });
            });
        }
        footer.createEl('button', { text: tt('Close') }).addEventListener('click', () => {
            this.close();
        });
    }

    onClose(): void {
        this.disposeRenderer();
        this.contentEl.empty();
        this.modalEl.removeClass('fakecard-readonly-modal');
    }
}
