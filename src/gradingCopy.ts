import type { CardRecord } from './card';
import { deckDisplayName } from './decks';
import { tt } from './i18n';
import { ocrToCloze } from './ocr';

const CLOZE_TOKEN = /\{\{c\d+::([\s\S]*?)(?:::[^}]*?)?\}\}/g;

export type CopyMode = 'id' | 'full';

/** Turn Anki cloze markup into plain text. */
export function plainClozeText(text: string): string {
    return text.replace(CLOZE_TOKEN, '$1');
}

/** Keep the question side: every cloze hole (or `==highlight==`) becomes a blank. */
export function maskedClozeText(text: string): string {
    return (text.includes('{{c') ? text : ocrToCloze(text)).replace(CLOZE_TOKEN, '____');
}

/** The mind-map outline, preserving its indentation and hole markers. */
export function mapForClipboard(card: CardRecord): string {
    return (card.mapText ?? card.front).trim();
}

/**
 * The prompt sent to a grading tool in full mode.
 *
 * The ID is not included here: the caller labels it separately so a copied
 * prompt can still be matched exactly by a local grading skill.
 */
export function questionForClipboard(card: CardRecord, ocrText = ''): string {
    if (card.type === 'image' && ocrText.trim()) {
        return plainClozeText(ocrToCloze(ocrText));
    }
    if (card.type === 'cloze' && card.clozeText) {
        return plainClozeText(card.clozeText);
    }
    if (card.type === 'map' && card.mapText) {
        return plainClozeText(card.mapText);
    }
    return card.front;
}

function fullHeader(card: CardRecord): string[] {
    return [
        `【${tt('Card ID')}】`,
        card.id,
        '',
    ];
}

/**
 * Text the copy button puts on the clipboard.
 *
 * Every card has a simple mode: the raw card id, which AI platforms that can
 * read the fakecard library use to look up the card. Full mode carries the
 * question and reference answer for text/map cards; an image card is handled
 * as a bitmap by `imageCardClipboardBlob` instead.
 */
export function cardForClipboard(card: CardRecord, mode: CopyMode, ocrText = ''): string {
    if (mode === 'id') return card.id;
    if (card.type === 'image') {
        const ocr = ocrText.trim();
        if (!ocr) return '';
        const cloze = ocrToCloze(ocr);
        return [
            ...fullHeader(card),
            `【${tt('Question prompt')}】`,
            maskedClozeText(cloze),
            '',
            `【${tt('Reference answer')}】`,
            plainClozeText(cloze),
            '',
            `【${tt('Card type')}】`,
            tt('Image occlusion'),
            '',
            `【${tt('Deck')}】`,
            deckDisplayName(card.deck ?? 'default'),
            '',
            `【${tt('My answer')}】`,
            tt('Paste your answer here, or attach a photo or voice transcription.'),
        ].join('\n');
    }

    if (card.type === 'map') {
        const outline = mapForClipboard(card);
        return [
            ...fullHeader(card),
            `【${tt('Map outline')}】`,
            outline,
            '',
            `【${tt('Reference answer')}】`,
            plainClozeText(outline),
            '',
            `【${tt('Card type')}】`,
            tt('Mind map'),
            '',
            `【${tt('Deck')}】`,
            deckDisplayName(card.deck ?? 'default'),
            '',
            `【${tt('My answer')}】`,
            tt('Paste your answer here, or attach a photo or voice transcription.'),
        ].join('\n');
    }

    const question = questionForClipboard(card).trim();
    const answer = card.back.trim() || '—';
    return [
        ...fullHeader(card),
        `【${tt('Question prompt')}】`,
        question,
        '',
        `【${tt('Reference answer')}】`,
        answer,
        '',
        `【${tt('Card type')}】`,
        card.type === 'read'
            ? tt('Reading card')
            : card.type === 'qa'
                ? tt('Q&A')
                : tt('Cloze'),
        '',
        `【${tt('Deck')}】`,
        deckDisplayName(card.deck ?? 'default'),
        '',
        `【${tt('My answer')}】`,
        tt('Paste your answer here, or attach a photo or voice transcription.'),
    ].join('\n');
}
