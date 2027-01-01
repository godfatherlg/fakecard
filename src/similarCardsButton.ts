import { setIcon } from 'obsidian';

import type FakeCardPlugin from '../main';
import type { CardRecord } from './card';
import { ttf } from './i18n';
import { findSimilarCards, SIMILAR_CARD_FRONT_DEFAULT, SIMILAR_CARD_RED_DEFAULT } from './similarCards';
import { SimilarCardsModal } from './similarCardsModal';
import { setFakecardTooltip } from './ui';

/**
 * Always-present similar-cards button: grey when nothing reaches the setting,
 * clickable above it, and red once the best match hits 90%+. Shared by review
 * and Browse so both views agree on thresholds and appearance.
 */
export async function mountSimilarButton(
    host: HTMLElement,
    plugin: FakeCardPlugin,
    card: CardRecord,
    cls = 'fakecard-review-icon',
    label?: string,
): Promise<void> {
    const button = host.createEl('button', { cls: `${cls} fakecard-similar-button` });
    setIcon(button, 'copy');
    if (label) button.createSpan({ cls: 'fakecard-similar-label', text: label });
    button.disabled = true;
    const threshold = Math.max(0, Math.min(100, plugin.settings.similarCardThreshold ?? 70));
    setFakecardTooltip(button, ttf('No similar cards reach {percent}%', { percent: threshold }));
    const frontPercent = Math.max(0, Math.min(100, plugin.settings.similarCardFrontWeight ?? SIMILAR_CARD_FRONT_DEFAULT));
    const hits = findSimilarCards(card, await plugin.store.list(), threshold, 20, {
        weightedQa: Boolean(plugin.settings.similarCardWeightedQa),
        frontShare: frontPercent / 100,
        ocrTexts: plugin.ocr.all(),
    });
    if (!button.isConnected) return;
    if (hits.length === 0) return;
    button.disabled = false;
    const redThreshold = Math.max(0, Math.min(100, plugin.settings.similarCardRedThreshold ?? SIMILAR_CARD_RED_DEFAULT));
    if (hits[0].score >= redThreshold) button.addClass('is-armed');
    setFakecardTooltip(button, ttf('Similar cards ({percent}%)', { percent: Math.round(hits[0].score) }));
    button.addEventListener('click', () => {
        new SimilarCardsModal(plugin.app, plugin, hits).open();
    });
}
