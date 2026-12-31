import { App, Modal } from 'obsidian';

import type FakeCardPlugin from '../main';
import { tt, ttf } from './i18n';
import { SIMILAR_CARD_RED_DEFAULT, type SimilarCardHit } from './similarCards';

/** List cards similar to the one on screen; clicking one opens it in Browse. */
export class SimilarCardsModal extends Modal {
    constructor(
        app: App,
        private plugin: FakeCardPlugin,
        private hits: SimilarCardHit[],
    ) {
        super(app);
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.createEl('h2', { text: ttf('Similar cards ({count})', { count: this.hits.length }) });
        contentEl.createEl('p', { cls: 'fakecard-help', text: tt('Click a card to open it in Browse.') });
        const redThreshold = Math.max(0, Math.min(100, this.plugin.settings.similarCardRedThreshold ?? SIMILAR_CARD_RED_DEFAULT));
        const list = contentEl.createDiv({ cls: 'fakecard-similar-list' });
        for (const hit of this.hits) {
            const row = list.createEl('button', { cls: 'fakecard-similar-row' });
            if (hit.score >= redThreshold) row.addClass('is-high');
            row.createSpan({
                cls: 'fakecard-similar-score',
                text: `${Math.round(hit.score)}%`,
            });
            const body = row.createDiv({ cls: 'fakecard-similar-body' });
            body.createDiv({ cls: 'fakecard-similar-type', text: hit.card.type });
            const text = hit.card.type === 'map'
                ? (hit.card.mapText || hit.card.front)
                : hit.card.type === 'cloze'
                    ? (hit.card.clozeText || hit.card.back || hit.card.front)
                    : hit.card.front;
            body.createDiv({
                cls: 'fakecard-similar-front',
                text: (text || '').replace(/\s+/g, ' ').trim().slice(0, 120),
            });
            row.addEventListener('click', () => {
                this.close();
                void this.plugin.openBrowse(hit.card.id);
            });
        }
    }
}
