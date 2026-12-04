import type { CardRecord } from './card';
import { tt } from './i18n';

const CLOZE_TOKEN = /\{\{c\d+::([\s\S]*?)(?:::[^}]*?)?\}\}/g;

export type CopyMode = 'question' | 'full';

/** Turn Anki cloze markup into the plain text the question matcher expects. */
export function plainClozeText(text: string): string {
    return text.replace(CLOZE_TOKEN, '$1');
}

/**
 * Text hand-off is available for Q&A, cloze and mind maps. An image card is a
 * picture, not a prompt we can flatten into text, so it stays excluded.
 */
export function isCopyableCard(card: CardRecord): boolean {
    return card.type === 'qa' || card.type === 'cloze' || card.type === 'map';
}

/** The mind-map outline, preserving its indentation and hole markers. */
export function mapForClipboard(card: CardRecord): string {
    return (card.mapText ?? card.front).trim();
}

/**
 * The prompt sent to a grading tool.
 *
 * Question-only mode intentionally leaves the answer out: the WorkBuddy
 * grading skill looks the answer up from the card library by matching this
 * text. Extra headings or a reference answer would break that exact/substring
 * match.
 */
export function questionForClipboard(card: CardRecord): string {
    if (card.type === 'cloze' && card.clozeText) {
        return plainClozeText(card.clozeText);
    }
    if (card.type === 'map' && card.mapText) {
        return plainClozeText(card.mapText);
    }
    return card.front;
}

/**
 * What the question-side copy button puts on the clipboard.
 *
 * Full mode is for AI platforms that cannot read the local fakecard library:
 * it carries the reference answer and a slot for the user's answer. Question
 * mode keeps the self-contained prompt that the local grading skill matches.
 */
export function cardForClipboard(card: CardRecord, mode: CopyMode): string {
    if (!isCopyableCard(card)) return '';
    if (card.type === 'map') {
        const outline = mapForClipboard(card);
        if (mode !== 'full') return outline;
        return [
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
            card.deck,
            '',
            `【${tt('My answer')}】`,
            tt('Paste your answer here, or attach a photo or voice transcription.'),
        ].join('\n');
    }

    const question = questionForClipboard(card).trim();
    if (mode !== 'full') return question;

    const answer = card.back.trim() || '—';
    return [
        `【${tt('Question prompt')}】`,
        question,
        '',
        `【${tt('Reference answer')}】`,
        answer,
        '',
        `【${tt('Card type')}】`,
        card.type === 'qa' ? tt('Q&A') : tt('Cloze'),
        '',
        `【${tt('Deck')}】`,
        card.deck,
        '',
        `【${tt('My answer')}】`,
        tt('Paste your answer here, or attach a photo or voice transcription.'),
    ].join('\n');
}
