import type { CardRecord, ImageMask } from './card';
import { parseCloze } from './cloze';
import { ocrHighlightedText } from './ocr';

/**
 * Suggested recall time, ported from the True Recall PR.
 *
 * Three inputs, all already known while the card is on screen:
 * - answer length: reading a long answer back costs time, up to +75% at the
 *   extremes of the usual range;
 * - how many passes count as "known": going over it three times costs three
 *   passes, so the per-pass budget is multiplied. The first pass also gets an
 *   extra base for sorting the thoughts out - on top of a whole pass, not
 *   instead of it - and the reading time grows with length, so a long answer
 *   gets longer to organise as well. It is added once, because only the first
 *   pass builds the structure the later ones follow;
 * - difficulty: FSRS's learned summary of the Again/Hard/Good/Easy history
 *   (1 = trivial, 10 = hard), with two separate weights:
 *   - `historyWeight` moves ONE PASS: the answering speed. Negative (the
 *     default) flags a hard card earlier, countering overthinking.
 *   - `memoryWeight` moves the first pass: the one that builds the memory.
 *     Positive (the default) gives a hard card more time, because it needs it.
 *
 * Combined as `onePass * (passes - 1) + firstPass`, where the first pass is a
 * whole pass plus the organising time and already counts as one of the passes.
 * There is no upper bound: a long answer gone over three times honestly takes
 * twenty minutes, and a ceiling only hid the real number. The floor stays at 5
 * seconds.
 */
const CHARS_PER_CHUNK = 40;

/** FSRS difficulty is 1..10; 5.5 is the neutral middle. */
const NEUTRAL_DIFFICULTY = 5.5;
const DIFFICULTY_SPAN = 9;
/** The history factor never collapses the budget below this share. */
const MIN_HISTORY_FACTOR = 0.3;

const MIN_SECONDS = 5;

export const DEFAULT_ANSWER_SECONDS = 10;
export const DEFAULT_SECONDS_PER_CHUNK = 10;
/**
 * Answering speed: a harder card gets LESS time, so overthinking is flagged
 * early instead of being rewarded. The True Recall default.
 */
export const DEFAULT_HISTORY_WEIGHT = -20;
/** Recalling: a harder card gets MORE time - it is the one that needs it. */
export const DEFAULT_MEMORY_WEIGHT = 20;
/** How many full recalls count as knowing the card. */
export const DEFAULT_RECALL_PASSES = 3;
/**
 * Base seconds for the first pass, before reading time is added: sorting the
 * structure out costs more than a plain recall of a short answer.
 */
export const DEFAULT_FIRST_PASS_SECONDS = 20;
/** Extra multiples of the budget that count as one slow step. */
export const DEFAULT_SLOW_STEP = 0.5;
/** Hard points a slow step adds (and 0 turns the scoring off). */
export const DEFAULT_SLOW_POINTS = 0.5;
/** Characters a completely masked picture is worth, for an occlusion card. */
export const DEFAULT_IMAGE_CHARS = 200;

export interface AnswerTimeWeights {
    /** Extra seconds per 40 characters of answer. 0 ignores length. */
    secondsPerChunk?: number;
    /**
     * How strongly difficulty moves one pass, in percent. This is the answering
     * speed: negative flags a hard card earlier (counters overthinking), which
     * is the default; positive gives it more room; 0 ignores history.
     */
    historyWeight?: number;
    /**
     * How strongly difficulty moves the whole memory budget, in percent. This
     * is the recall side: positive (the default) gives hard cards more time,
     * because they are the ones that need it.
     */
    memoryWeight?: number;
    /** Characters an entirely masked picture counts as (occlusion cards). */
    imageChars?: number;
    /** Full recalls that count as knowing the card (1..5). */
    passes?: number;
    /** Base seconds for the first pass; its reading time is added on top. */
    firstPassSeconds?: number;
}

/** The parts of a budget, so the tooltip can show how it was built. */
export interface AnswerTimeBreakdown {
    characters: number;
    lengthSeconds: number;
    /** Base plus reading time, under the answering weight: the question clock. */
    onePass: number;
    passes: number;
    /** The same pass under the memory weight: one memory pass. */
    memoryOnePass: number;
    /** The first memory pass: a whole pass plus the organising base. */
    firstPass: number;
    /** Factor applied to the answering pass. */
    historyFactor: number;
    /** Factor applied to every memory pass, first one included. */
    memoryFactor: number;
    /** The budget. No upper bound: going over a long answer three times is
     *  meant to be minutes, and a ceiling only hid the real number. */
    seconds: number;
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

/**
 * Characters the reader actually has to recall.
 *
 * Dropped: HTML tags, spacing, and every kind of link. A link's label is not
 * something to read back - "pdf", "视频", or "《note》· block 29" at the end of
 * an imported card were all being counted as answer text, which inflated the
 * budget of nearly every card the importer produced.
 */
export function visibleAnswerLength(text: string): number {
    return text
        .replace(/<[^>]*>/g, ' ')
        // Cloze markers first, so a hole's own text still counts.
        .replace(/\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/g, '$1')
        .replace(/!?\[\[[^\]]*\]\]/g, ' ')
        .replace(/!?\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/https?:\/\/\S+/g, ' ')
        // Emphasis markers are formatting, not words: `**` and `==` were
        // inflating every highlighted answer by a few percent per pair.
        .replace(/(\*\*|__|~~|==)/g, '')
        .replace(/\s+/g, ' ')
        .trim().length;
}

/** Grid resolution used to union mask areas: 5% cells, 400 of them. */
const AREA_GRID = 20;

/**
 * Finer grid for calibrated timing, where a mask covering one character can be
 * much smaller than a 5% cell. Rectangles use exact union area below; this
 * backs up the ellipse path.
 */
const CALIBRATED_AREA_GRID = 256;

/** Extra characters charged per box: switching between boxes costs a moment. */
const CHARS_PER_MASK = 3;

interface RectBounds {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

function rectBounds(mask: ImageMask): RectBounds | null {
    const x = Number(mask.x);
    const y = Number(mask.y);
    const w = Number(mask.w);
    const h = Number(mask.h);
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
    const left = Math.min(1, Math.max(0, x));
    const right = Math.min(1, Math.max(0, x + w));
    const top = Math.min(1, Math.max(0, y));
    const bottom = Math.min(1, Math.max(0, y + h));
    if (right <= left || bottom <= top) return null;
    return { left, right, top, bottom };
}

/** Exact normalized area of one mask, clipped to the picture. */
function maskArea(mask: ImageMask): number {
    const bounds = rectBounds(mask);
    if (!bounds) return 0;
    const area = (bounds.right - bounds.left) * (bounds.bottom - bounds.top);
    return mask.shape === 'ellipse' ? area * Math.PI / 4 : area;
}

/** Exact union area of normalized rectangles, without grid rounding. */
function rectUnionArea(masks: readonly ImageMask[]): number {
    const rects = masks
        .map((entry) => rectBounds(entry))
        .filter((entry): entry is RectBounds => entry !== null);
    if (rects.length === 0) return 0;
    const xs = [...new Set(rects.flatMap((entry) => [entry.left, entry.right]))].sort((a, b) => a - b);
    let area = 0;
    for (let index = 0; index < xs.length - 1; index++) {
        const left = xs[index];
        const right = xs[index + 1];
        if (right <= left) continue;
        const middle = (left + right) / 2;
        const intervals = rects
            .filter((entry) => entry.left < middle && entry.right > middle)
            .map((entry) => [entry.top, entry.bottom] as const)
            .sort((a, b) => a[0] - b[0]);
        let covered = 0;
        let start: number | null = null;
        let end = 0;
        for (const [top, bottom] of intervals) {
            if (start === null) {
                start = top;
                end = bottom;
            } else if (top > end) {
                covered += end - start;
                start = top;
                end = bottom;
            } else if (bottom > end) {
                end = bottom;
            }
        }
        if (start !== null) covered += end - start;
        area += covered * (right - left);
    }
    return area;
}

/**
 * Area of the masked region, as a share of the whole picture (0..1).
 *
 * Union, not sum: overlapping boxes must not be counted twice. A coarse grid is
 * enough for a time estimate and handles ellipses without any geometry code -
 * for each cell, ask whether its centre falls inside any of the boxes. `grid`
 * overrides the resolution for calibrated estimates.
 */
export function maskedArea(
    masks: ReadonlyArray<{ x: number; y: number; w: number; h: number; shape?: string }>,
    grid = AREA_GRID,
): number {
    if (masks.length === 0) return 0;
    const resolution = Math.max(1, Math.min(1000, Math.round(grid)));
    const cell = 1 / resolution;
    let hit = 0;
    for (let row = 0; row < resolution; row++) {
        const y = (row + 0.5) * cell;
        for (let column = 0; column < resolution; column++) {
            const x = (column + 0.5) * cell;
            for (const mask of masks) {
                if (mask.shape === 'ellipse') {
                    const cx = mask.x + mask.w / 2;
                    const cy = mask.y + mask.h / 2;
                    const dx = (x - cx) / (mask.w / 2 || 1);
                    const dy = (y - cy) / (mask.h / 2 || 1);
                    if (dx * dx + dy * dy <= 1) {
                        hit++;
                        break;
                    }
                } else if (x >= mask.x && x <= mask.x + mask.w && y >= mask.y && y <= mask.y + mask.h) {
                    hit++;
                    break;
                }
            }
        }
    }
    return hit / (resolution * resolution);
}

/**
 * How many characters a masked region is worth.
 *
 * Default: the whole picture is worth `fullImageChars` characters (200 by
 * default - a figure, not a page), and the covered share of it is what has to
 * be recalled. Each box adds a small fixed cost, because finding the next one
 * is work too.
 *
 * Calibrated: when the card has a framed reference character, that frame's
 * area stands for one character instead. The covered area divided by the
 * framed area is the character count, without using the default whole-picture
 * count; the per-box fixed cost still applies.
 */
export function imageGroupCharacters(
    masks: readonly ImageMask[],
    referenceChar?: ImageMask,
    fullImageChars = DEFAULT_IMAGE_CHARS,
): number {
    if (masks.length === 0) return 0;
    const charArea = referenceChar ? maskArea(referenceChar) : 0;
    if (charArea > 0) {
        const area = masks.every((mask) => mask.shape !== 'ellipse')
            ? rectUnionArea(masks)
            : maskedArea(masks, CALIBRATED_AREA_GRID);
        if (area <= 0) return 0;
        return Math.max(1, Math.round(area / charArea)) + CHARS_PER_MASK * masks.length;
    }
    const area = maskedArea(masks);
    if (area <= 0) return 0;
    return Math.round(area * Math.max(20, fullImageChars)) + CHARS_PER_MASK * masks.length;
}

/**
 * How many characters an occlusion card's hidden region is worth.
 *
 * Only the group this card asks is hidden on its own front, so only that
 * group's boxes are what the answer consists of.
 */
export function imageAnswerCharacters(
    card: CardRecord,
    fullImageChars = DEFAULT_IMAGE_CHARS,
): number {
    const masks = card.image?.groups[0]?.masks ?? [];
    return imageGroupCharacters(masks, card.image?.charBox, fullImageChars);
}

/** The text the user has to read back: the back side, or the hidden holes. */
function answerText(card: CardRecord): string {
    if (card.type === 'read') return card.front ?? '';
    // A map card is a cloze card wearing a tree: its holes are the same
    // `{{cN::...}}` markers, so it is measured the same way - the words this
    // card hides, not the outline around them.
    const source = card.type === 'cloze'
        ? card.clozeText
        : card.type === 'map'
            ? card.mapText
            : undefined;
    if (source) {
        const holes = parseCloze(source);
        const group = card.type === 'cloze'
            ? (card.clozeGroup ?? holes[0]?.group)
            : (card.mapGroup ?? holes[0]?.group);
        const asked = holes.filter((hole) => hole.group === group);
        if (asked.length > 0) return asked.map((hole) => hole.text).join(' ');
        return source;
    }
    return card.back ?? card.front ?? '';
}

export function answerTimeBreakdown(
    card: CardRecord,
    baseSeconds = DEFAULT_ANSWER_SECONDS,
    weights: AnswerTimeWeights = {},
    ocrText = '',
): AnswerTimeBreakdown {
    const base = Math.max(MIN_SECONDS, Math.round(baseSeconds));
    const secondsPerChunk = Math.max(
        0,
        weights.secondsPerChunk ?? DEFAULT_SECONDS_PER_CHUNK,
    );
    // Two knobs on purpose: answering speed (negative: a hard card is flagged
    // earlier) and recall (positive: a hard card gets more room). One factor
    // moves a single pass, the other the whole memory budget.
    const answerWeight = (weights.historyWeight ?? DEFAULT_HISTORY_WEIGHT) / 100;
    const memoryWeight = (weights.memoryWeight ?? DEFAULT_MEMORY_WEIGHT) / 100;

    // The base time covers a short answer; every 40 characters of answer adds
    // its own reading time on top, so the budget grows linearly with length.
    // An occlusion card has no text: its boxes are measured as an area and read
    // as an equivalent number of characters - unless it has OCR text, in which
    // case the highlighted (cloze-hole) words are the answer to read back.
    const imageChars = weights.imageChars ?? DEFAULT_IMAGE_CHARS;
    const ocr = ocrText.trim();
    const characters = card.type === 'image' && ocr
        ? visibleAnswerLength(ocrHighlightedText(ocr))
        : card.type === 'image'
            ? imageAnswerCharacters(card, imageChars)
            : visibleAnswerLength(answerText(card));
    const lengthSeconds = (characters / CHARS_PER_CHUNK) * secondsPerChunk;

    const reps = card.fsrs?.reps ?? 0;
    const difficulty = card.fsrs?.difficulty ?? 0;
    // Difficulty is normalised to -1..+1 around the neutral middle, then scaled
    // by the weight. New cards have no history, so the weight never fires before
    // the first review.
    const spread = clamp((difficulty - NEUTRAL_DIFFICULTY) / DIFFICULTY_SPAN, -1, 1);
    const factor = (weight: number): number =>
        reps > 0 && weight !== 0
            ? Math.max(MIN_HISTORY_FACTOR, 1 + spread * weight)
            : 1;
    const historyFactor = factor(answerWeight);
    const memoryFactor = factor(memoryWeight);

    // Two separate measurements share the same base numbers:
    // - answering (question side) uses the answering weight, one pass;
    // - memorising (answer side) uses the memory weight on EVERY pass, and the
    //   first pass also carries the organising base. The first pass is one of
    //   the passes, so only `passes - 1` more are added on top.
    const passes = clamp(Math.round(weights.passes ?? DEFAULT_RECALL_PASSES), 1, 5);
    const firstPassBase = Math.max(0, weights.firstPassSeconds ?? DEFAULT_FIRST_PASS_SECONDS);
    const onePass = (base + lengthSeconds) * historyFactor;
    const memoryOnePass = (base + lengthSeconds) * memoryFactor;
    const firstPass = (base + firstPassBase + lengthSeconds) * memoryFactor;

    const total = memoryOnePass * (passes - 1) + firstPass;
    return {
        characters,
        lengthSeconds,
        onePass,
        passes,
        memoryOnePass,
        firstPass,
        historyFactor,
        memoryFactor,
        seconds: Math.max(MIN_SECONDS, Math.round(total)),
    };
}

export function suggestedAnswerSeconds(
    card: CardRecord,
    baseSeconds = DEFAULT_ANSWER_SECONDS,
    weights: AnswerTimeWeights = {},
): number {
    return answerTimeBreakdown(card, baseSeconds, weights).seconds;
}
