/**
 * Reading card ("mother card") content conversion and scoring.
 *
 * A reading card is plain Markdown with `==highlights==`, no answer side and
 * no flip. Highlights are the candidates for cloze holes: promoting turns them
 * into `{{cN::...}}`, downgrading turns holes back into highlights.
 *
 * Everything in this module is pure so the conversion and score rules can be
 * tested without Obsidian.
 */
import {
    DEFAULT_ANSWER_SECONDS,
    DEFAULT_RECALL_PASSES,
    DEFAULT_SECONDS_PER_CHUNK,
    visibleAnswerLength,
    type AnswerTimeBreakdown,
} from './answerTime';
import type { CardImage, CardRecord } from './card';
import { highlightToCloze, parseCloze } from './cloze';
import type { MapViewState } from './mapView';
import type { FakeCardSettings } from './settings';

export type ReadOriginType = 'qa' | 'cloze' | 'image' | 'map';

/** Type-specific fields saved before a regular card is downgraded to a reading card. */
export interface ReadOrigin {
    type: ReadOriginType;
    front: string;
    back: string;
    clozeText?: string;
    clozeGroup?: number;
    clozeGroupId?: string;
    mapText?: string;
    mapGroup?: number;
    mapGroupId?: string;
    mapView?: MapViewState;
    image?: CardImage;
    pathPoint?: string;
    differentiationPoint?: string;
}

/** Snapshot kept on a reading card so promotion can restore its original type. */
export interface ReadingSnapshot {
    origin: ReadOrigin;
    /** The exact reading text generated at downgrade time; edits change `card.front`. */
    generatedFront: string;
    /** Other group cards removed when a multi-group card was merged into one reading card. */
    siblings?: CardRecord[];
}

const HIGHLIGHT_RE = /==((?:(?!==)[\s\S])+?)==/g;

/** Replace every cloze hole with an Obsidian highlight, dropping the hint. */
export function clozeToHighlights(text: string): string {
    return (text ?? '').replace(/\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/g, (_m, answer: string) => `==${answer}==`);
}

/** All highlight texts in document order. */
export function highlightTexts(text: string): string[] {
    HIGHLIGHT_RE.lastIndex = 0;
    const result: string[] = [];
    let match: RegExpExecArray | null;
    while ((match = HIGHLIGHT_RE.exec(text)) !== null) {
        if (match[1].trim()) result.push(match[1]);
    }
    return result;
}

export interface HighlightsToClozeOptions {
    /** Group assigned to highlights that did not match an old hole. */
    group?: number;
    /** Original cloze text, used to restore groups and hints when unchanged. */
    previous?: string;
}

/**
 * Turn highlights into cloze holes.
 *
 * If the highlights still match the saved cloze text hole for hole, the saved
 * text is returned verbatim, so c1/c2 groups and `::hint` survive a round trip.
 * Otherwise each highlight is wrapped, reusing the old group number wherever
 * the position and answer text still match.
 */
export function highlightsToCloze(text: string, options: HighlightsToClozeOptions = {}): string {
    const group = Math.max(1, Math.floor(options.group ?? 1));
    const previous = options.previous;
    const oldHoles = previous ? parseCloze(previous) : [];
    const oldTexts = oldHoles.map((hole) => hole.text);
    const newTexts = highlightTexts(text);
    if (previous && newTexts.length > 0
        && newTexts.length === oldTexts.length
        && newTexts.every((value, i) => value === oldTexts[i])) {
        return previous;
    }

    HIGHLIGHT_RE.lastIndex = 0;
    let index = 0;
    return (text ?? '').replace(HIGHLIGHT_RE, (match, answer: string) => {
        if (!answer.trim()) return match;
        const old = oldHoles[index];
        const reuse = old && old.text === answer ? old.group : group;
        index++;
        return highlightToCloze(`==${answer}==`, reuse);
    });
}

/** Combine a Q&A pair into readable prose with the answer highlighted. */
export function qaToReadingText(front: string, back: string): string {
    const question = (front ?? '').trim();
    const answer = (back ?? '').trim();
    if (!answer) return question;
    const marked = answer.startsWith('==') && answer.endsWith('==')
        ? answer
        : `==${answer}==`;
    return question ? `${question}\n\n${marked}` : marked;
}

/**
 * Build a Q&A pair from edited reading prose: the last paragraph carrying a
 * highlight becomes the answer, everything before it the question.
 */
export function readingToQa(text: string): { front: string; back: string } {
    const trimmed = (text ?? '').trim();
    const parts = trimmed.split(/\n\s*\n/);
    for (let i = parts.length - 1; i >= 0; i--) {
        const part = parts[i];
        if (!HIGHLIGHT_RE.test(part)) continue;
        HIGHLIGHT_RE.lastIndex = 0;
        const back = part.replace(HIGHLIGHT_RE, (_m, answer: string) => answer).trim();
        const front = [...parts.slice(0, i), part.replace(HIGHLIGHT_RE, '').trim()]
            .filter(Boolean).join('\n\n').trim();
        return { front, back };
    }
    return { front: trimmed, back: '' };
}

/**
 * Reading score for promotion: newest-first, a Hard (or Again) clears the
 * accumulated score, Good counts 1 and Easy counts 1.5.
 */
export function readingScore(logs: readonly { rating: number }[]): number {
    let score = 0;
    for (const log of logs) {
        if (log.rating >= 4) score += 1.5;
        else if (log.rating === 3) score += 1;
        else break;
    }
    return score;
}

/**
 * Suggested reading time: one pass (base + reading time by length, scaled by
 * FSRS difficulty) times the configured number of passes. No answering base,
 * no first-pass organising extra - it is a quiet hint, never scored.
 */
export function readingBudget(card: CardRecord, settings: FakeCardSettings): AnswerTimeBreakdown {
    const base = Math.max(5, Math.round(settings.answerTimeBase ?? DEFAULT_ANSWER_SECONDS));
    const secondsPerChunk = Math.max(0, settings.answerTimeSecondsPerChunk ?? DEFAULT_SECONDS_PER_CHUNK);
    const passes = Math.min(5, Math.max(1, Math.round(settings.answerTimePasses ?? DEFAULT_RECALL_PASSES)));
    const characters = visibleAnswerLength(card.front ?? '');
    const lengthSeconds = (characters / 40) * secondsPerChunk;
    const reps = card.fsrs?.reps ?? 0;
    const difficulty = card.fsrs?.difficulty ?? 5.5;
    const spread = Math.min(1, Math.max(-1, (difficulty - 5.5) / 9));
    const memoryFactor = reps > 0 && settings.answerTimeMemoryWeight !== 0
        ? Math.max(0.3, 1 + spread * (settings.answerTimeMemoryWeight / 100))
        : 1;
    const memoryOnePass = (base + lengthSeconds) * memoryFactor;
    return {
        characters,
        lengthSeconds,
        onePass: memoryOnePass,
        passes,
        memoryOnePass,
        firstPass: memoryOnePass,
        historyFactor: 1,
        memoryFactor,
        seconds: Math.max(5, Math.round(memoryOnePass * passes)),
    };
}
