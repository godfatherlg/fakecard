import type { CardRecord } from './card';
import { clozeToHighlight } from './cloze';

/**
 * Locate helpers shared by the reading-view badge and source jumps.
 * Pure functions: no plugin instance, no file writes, no DOM creation.
 */

/**
 * Below this similarity a fuzzy match is too weak to trust. Kept above the
 * score of a merely similar sibling line (e.g. "item one … one" vs
 * "item two … two"), so deleting a block does not silently jump elsewhere.
 */
export const SOURCE_MATCH_THRESHOLD = 0.7;

const BLOCK_PREFIX_RE = /^\s*(?:>\s*)*(?:#{1,6}\s+|(?:[-*+]|\d+[.)])\s+|\[[ xX]\]\s+)/;
/** Chinese ordinal prefixes AI answers often add, e.g. "二、" or "（三）". */
const CHINESE_ORDER_PREFIX_RE = /^[（(]?[一二三四五六七八九十百]+[)）.、]\s*/;

/**
 * Strip the markdown around the words: list bullets, heading hashes, blockquote
 * markers, cloze tokens, highlights, links, HTML and emphasis. What is left is
 * the text a reader actually sees in the note.
 */
function stripInlineMarkup(text: string): string {
    return text
        .replace(/\{\{c\d+::([\s\S]*?)(?:::[^}]*?)?\}\}/g, (_match, body: string) => body)
        .replace(/!\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_match, target: string, alias?: string) => (
            alias && /[^\d\s]/.test(alias) ? alias : target
        ))
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_match, target: string, alias?: string) => (
            alias || target
        ))
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/==([^=\n]+)==/g, '$1')
        .replace(/<[^>]*>/g, ' ')
        .replace(/[`*_~]/g, '');
}

export function normalizeSourceText(text: string): string {
    return stripInlineMarkup(text)
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[^\u3400-\u9fff\uf900-\ufaffa-z0-9]+/g, '');
}

/** Normalize one raw markdown line, dropping its block prefix first. */
export function normalizeSourceLine(line: string): string {
    let text = line;
    for (let pass = 0; pass < 4; pass++) {
        const before = text;
        text = text.replace(/^\s*(?:>\s*)+/, '');
        text = text.replace(BLOCK_PREFIX_RE, '');
        text = text.replace(CHINESE_ORDER_PREFIX_RE, '');
        if (text === before) break;
    }
    return normalizeSourceText(text);
}

export interface BigramProfile {
    counts: Map<string, number>;
    total: number;
}

export function bigramProfile(value: string): BigramProfile {
    const counts = new Map<string, number>();
    if (value.length === 0) return { counts, total: 0 };
    if (value.length === 1) {
        counts.set(value, 1);
        return { counts, total: 1 };
    }
    for (let index = 0; index < value.length - 1; index++) {
        const gram = value.slice(index, index + 2);
        counts.set(gram, (counts.get(gram) ?? 0) + 1);
    }
    return { counts, total: value.length - 1 };
}

export function diceProfiles(a: BigramProfile, b: BigramProfile): number {
    if (a.total === 0 || b.total === 0) return 0;
    let overlap = 0;
    // Walk the smaller map; each occurrence is used at most once.
    const [small, large] = a.counts.size <= b.counts.size ? [a, b] : [b, a];
    for (const [gram, count] of small.counts) {
        const other = large.counts.get(gram);
        if (other) overlap += Math.min(count, other);
    }
    return (2 * overlap) / (a.total + b.total);
}

/**
 * How strongly a normalized line and a normalized anchor match. Exact and
 * substring matches are strongest; otherwise compare character bigrams, also
 * against the line's prefix because an old snapshot is capped at ~80 chars.
 */
export function scoreNormalizedMatch(line: string, candidate: string): number {
    if (!line || !candidate) return 0;
    if (line === candidate) return 1;
    if (line.includes(candidate)) {
        // A short title inside a much longer paragraph is not the same block
        // ("教育发展" inside another sentence). Long truncated snapshots keep
        // the substring fast-path because their DOM line is simply longer.
        if (candidate.length >= 16 || line.length <= candidate.length + 4) return 0.95;
    }
    if (candidate.length < 4 || line.length < 4) return 0;

    const lineProfile = bigramProfile(line);
    const candidateProfile = bigramProfile(candidate);
    let best = diceProfiles(lineProfile, candidateProfile);
    if (line.length > candidate.length && (candidate.length >= 16 || line.length <= candidate.length + 4)) {
        const prefix = bigramProfile(line.slice(0, candidate.length));
        best = Math.max(best, diceProfiles(prefix, candidateProfile));
    }
    return best;
}

/** Add a raw block of markdown as normalized line candidates. */
function addNormalizedLines(out: string[], seen: Set<string>, text: string | undefined): void {
    if (!text) return;
    for (const line of text.split(/\r?\n/)) {
        const normalized = normalizeSourceLine(line);
        if (!normalized || seen.has(normalized)) continue;
        seen.add(normalized);
        out.push(normalized);
    }
}

/**
 * Normalized text anchors for a card. These deliberately include every field
 * that can carry source text: manual cards often have no snapshot, imported
 * cards get their snapshot from the answer, and cloze/map cards carry their
 * own text in addition to the source snapshot.
 */
export function sourceAnchorCandidates(card: CardRecord): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    if (card.source.heading) addNormalizedLines(out, seen, card.source.heading);
    if (card.source.snapshot) addNormalizedLines(out, seen, card.source.snapshot);

    if (card.type === 'image') {
        if (card.image?.path) addNormalizedLines(out, seen, card.image.path);
        return out;
    }

    if (card.type === 'cloze') {
        if (card.clozeText) addNormalizedLines(out, seen, card.clozeText);
        else {
            addNormalizedLines(out, seen, card.front);
            addNormalizedLines(out, seen, card.back);
        }
        // Imported/legacy cards may only have the rendered back text.
        if (card.back) addNormalizedLines(out, seen, card.back);
        return out;
    }

    if (card.type === 'map') {
        if (card.mapText) addNormalizedLines(out, seen, card.mapText);
        else addNormalizedLines(out, seen, card.front);
        return out;
    }

    // Q&A: the front is usually the heading/question, the back the note text.
    addNormalizedLines(out, seen, card.front);
    addNormalizedLines(out, seen, card.back);
    return out;
}

/** First non-empty line, trimmed; used as the single primary anchor. */
function firstMeaningfulLine(text: string | undefined): string | undefined {
    if (!text) return undefined;
    for (const line of text.split(/\r?\n/)) {
        if (line.trim()) return line;
    }
    return undefined;
}

/**
 * Anchors for the reading-view badge: at most one line per source field.
 * For a map that is its root/title line, for a cloze the first line of its
 * text. Only QA cards use source.heading as a strict heading anchor.
 */
export function sourceBadgeCandidates(card: CardRecord): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    const addFirst = (text: string | undefined): void => {
        const line = firstMeaningfulLine(text);
        if (line) addNormalizedLines(out, seen, line);
    };

    if (card.type === 'map') {
        addFirst(card.source.snapshot);
        addFirst(card.mapText);
        addFirst(card.front);
        return out;
    }

    if (card.source.heading) addFirst(card.source.heading);
    addFirst(card.source.snapshot);
    if (card.type === 'image') return out;
    if (card.type === 'cloze') {
        if (card.clozeText) addFirst(card.clozeText);
        else {
            addFirst(card.front);
            addFirst(card.back);
        }
        addFirst(card.back);
        return out;
    }
    addFirst(card.front);
    addFirst(card.back);
    return out;
}

/**
 * Continuation lines for map/cloze badges when the card's first line is a
 * title or root node that is not itself in the note (a mind map's root title
 * is often written by hand, and a cloze selection can start with its section
 * heading). Only the line right after the first is used, so an edited outline
 * still resolves to the start of its contiguous selection instead of jumping
 * to an arbitrary inner item later in the block.
 */
export function sourceBadgeContinuationCandidates(card: CardRecord): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    if (card.type !== 'map' && card.type !== 'cloze') return out;
    const addSecond = (text: string | undefined): void => {
        if (!text) return;
        const lines = text.split(/\r?\n/);
        let seenFirst = false;
        for (const line of lines) {
            const normalized = normalizeSourceLine(line);
            if (!normalized) continue;
            if (!seenFirst) {
                seenFirst = true;
                continue;
            }
            if (seen.has(normalized)) return;
            seen.add(normalized);
            out.push(normalized);
            return;
        }
    };

    if (card.type === 'map') {
        addSecond(card.mapText);
        addSecond(card.front);
        addSecond(card.source.snapshot);
        return out;
    }
    if (card.clozeText) addSecond(card.clozeText);
    addSecond(card.source.snapshot);
    addSecond(card.back);
    return out;
}

export interface SourceLineMatch {
    index: number;
    score: number;
}

/** How well the lines after `index` continue with the following anchors. */
function scoreFollowingLines(
    lines: readonly string[],
    index: number,
    following: readonly string[],
): number {
    let total = 0;
    let count = 0;
    for (let offset = 0; offset < following.length; offset++) {
        const at = index + 1 + offset;
        if (at >= lines.length) break;
        const normalized = normalizeSourceLine(lines[at]);
        if (!normalized) continue;
        total += scoreNormalizedMatch(normalized, following[offset]);
        count++;
    }
    return count > 0 ? total / count : 0;
}

function findBestLine(
    lines: readonly string[],
    candidates: readonly string[],
    accept?: (line: string) => boolean,
): SourceLineMatch | null {
    if (candidates.length === 0) return null;
    // Distinctive anchors first: a short line like "答案:D" repeats dozens of
    // times in a question bank and must not outrank the unique question line
    // that starts the card's block just because it appears earlier in the file.
    const ordered = [...candidates].sort((a, b) => b.length - a.length);
    let fallback: SourceLineMatch | null = null;

    for (let c = 0; c < ordered.length; c++) {
        const candidate = ordered[c];
        const following = ordered.slice(c + 1, c + 5);
        let best: SourceLineMatch | null = null;
        const exact: SourceLineMatch[] = [];
        for (let index = 0; index < lines.length; index++) {
            const line = lines[index];
            if (accept && !accept(line)) continue;
            const normalized = normalizeSourceLine(line);
            if (!normalized) continue;
            const score = scoreNormalizedMatch(normalized, candidate);
            if (score < SOURCE_MATCH_THRESHOLD) continue;
            if (score > (best?.score ?? 0)) best = { index, score };
            if (score >= 0.999) exact.push({ index, score });
        }
        if (!best) continue;
        if (!fallback || best.score > fallback.score) fallback = best;
        if (best.score < 0.95) continue;

        // When a strong anchor has several exact occurrences, prefer the one
        // whose following lines continue with the rest of the snapshot.
        const pool = exact.length > 0 ? exact : [best];
        let chosen = pool[0];
        let bestCoherence = -1;
        for (const match of pool) {
            const coherence = scoreFollowingLines(lines, match.index, following);
            if (coherence > bestCoherence) {
                bestCoherence = coherence;
                chosen = match;
            }
        }
        return chosen;
    }
    return fallback;
}

/**
 * Resolve a card to a line in the note's CURRENT markdown.
 *
 * 1. legacy %%fakecard:id%% marker
 * 2. for marked-heading Q&A cards, the heading line first (approximate)
 * 3. all text anchors, approximately: moved lines still match, slightly
 *    rewritten lines match by similarity, deleted blocks do not match.
 */
export function findSourceLineMatch(lines: readonly string[], card: CardRecord): SourceLineMatch | null {
    if (card.source.marker) {
        const index = lines.findIndex((line) => line.includes(card.source.marker!));
        if (index >= 0) return { index, score: 1 };
    }

    if (card.type === 'image' && card.image?.path) {
        const name = card.image.path.split('/').pop() ?? '';
        if (name) {
            let index = lines.findIndex((line) => line.includes(name));
            if (index < 0) {
                const normalizedName = normalizeSourceLine(name);
                if (normalizedName) {
                    index = lines.findIndex((line) => normalizeSourceLine(line).includes(normalizedName));
                }
            }
            if (index >= 0) return { index, score: 1 };
        }
    }

    if (card.type === 'qa' && card.source.heading) {
        const heading = normalizeSourceLine(card.source.heading);
        if (heading) {
            const match = findBestLine(lines, [heading], (line) => /^\s{0,3}#{1,6}\s/.test(line));
            if (match) return match;
        }
    }

    return findBestLine(lines, sourceAnchorCandidates(card));
}

function collectTextBlocks(container: HTMLElement): HTMLElement[] {
    const selector = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, td, th, pre, figcaption';
    const blocks: HTMLElement[] = [];
    if (container.matches?.(selector)) blocks.push(container);
    for (const node of Array.from(container.querySelectorAll<HTMLElement>(selector))) {
        if (node.closest('.fakecard-review-body, .fakecard-card-view, .fakecard-field-preview-body, .fakecard-card-viewer')) continue;
        blocks.push(node);
    }
    return blocks;
}

function normalizedBlockText(block: HTMLElement): string {
    if (!block.querySelector('.fakecard-source-badge')) return normalizeSourceText(block.textContent ?? '');
    const clone = block.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.fakecard-source-badge').forEach((badge) => badge.remove());
    return normalizeSourceText(clone.textContent ?? '');
}

const IMAGE_PARENT_SELECTOR = 'p, li, td, th, h1, h2, h3, h4, h5, h6, blockquote, figcaption';

function findImageTarget(container: HTMLElement, imagePath: string): HTMLElement | null {
    const fileName = imagePath.split('/').pop() ?? '';
    if (!fileName) return null;
    const encodedName = encodeURIComponent(fileName);
    for (const img of Array.from(container.querySelectorAll<HTMLImageElement>('img'))) {
        const src = img.getAttribute('src') ?? '';
        if (src.includes(fileName) || src.includes(encodedName)) {
            // Put the badge on the image's block, not inside Obsidian's
            // image-embed wrapper, so it sits on the line like other badges.
            return img.closest<HTMLElement>(IMAGE_PARENT_SELECTOR) ?? img.parentElement ?? img;
        }
    }
    return null;
}

function blockDepth(block: HTMLElement): number {
    let depth = 0;
    let node: HTMLElement | null = block;
    while (node) {
        depth++;
        node = node.parentElement;
    }
    return depth;
}

interface BlockMatch {
    target: HTMLElement;
    score: number;
}

interface BlockMatchOptions {
    /** Allow a short candidate inside a longer line (default true). */
    allowSubstring?: boolean;
}

function scoreBlock(normalized: string, candidate: string, allowSubstring: boolean): number {
    if (normalized === candidate) return 1;
    if (allowSubstring) return scoreNormalizedMatch(normalized, candidate);
    if (normalized.length < 4 || candidate.length < 4) return 0;
    return diceProfiles(bigramProfile(normalized), bigramProfile(candidate));
}

function bestBlockMatch(
    blocks: HTMLElement[],
    candidates: readonly string[],
    options: BlockMatchOptions = {},
): BlockMatch | null {
    if (candidates.length === 0) return null;
    const allowSubstring = options.allowSubstring ?? true;
    let bestTarget: HTMLElement | null = null;
    let bestScore = 0;
    let bestDepth = -1;
    for (const block of blocks) {
        const normalized = normalizedBlockText(block);
        if (!normalized) continue;
        let score = 0;
        for (const candidate of candidates) {
            score = Math.max(score, scoreBlock(normalized, candidate, allowSubstring));
            if (score >= 0.999) break;
        }
        if (score < SOURCE_MATCH_THRESHOLD) continue;
        const depth = blockDepth(block);
        if (score > bestScore + 1e-6 || (Math.abs(score - bestScore) <= 1e-6 && depth > bestDepth)) {
            bestScore = score;
            bestTarget = block;
            bestDepth = depth;
        }
    }
    return bestTarget ? { target: bestTarget, score: bestScore } : null;
}

const DOCUMENT_POSITION_FOLLOWING = 4;

function isBefore(a: HTMLElement, b: HTMLElement): boolean {
    return (a.compareDocumentPosition(b) & DOCUMENT_POSITION_FOLLOWING) !== 0;
}

/**
 * If `target` is the first content right under a heading, return that heading
 * so the badge sits after the title line. The heading must directly precede
 * the target: any other block of text in between means the selection was not
 * heading + content together.
 */
function findContiguousHeadingAbove(blocks: HTMLElement[], target: HTMLElement): HTMLElement | null {
    const headings = blocks.filter((block) => /^H[1-6]$/.test(block.tagName));
    for (let index = headings.length - 1; index >= 0; index--) {
        const heading = headings[index];
        if (!isBefore(heading, target)) continue;
        const hasIntervening = blocks.some((block) => {
            if (block === heading || block === target) return false;
            if (!isBefore(heading, block) || !isBefore(block, target)) return false;
            // A list item/parent wrapping the target is part of the same block,
            // not content sitting between the heading and the target.
            if (heading.contains(block) || block.contains(target) || target.contains(block)) return false;
            return normalizedBlockText(block).length > 0;
        });
        return hasIntervening ? null : heading;
    }
    return null;
}

function findTargetIn(
    container: HTMLElement,
    blocks: HTMLElement[],
    card: CardRecord,
): HTMLElement | null {
    if (card.type === 'image' && card.image?.path) return findImageTarget(container, card.image.path);

    // Only a Q&A card created from a marked heading is anchored to the
    // heading; do not also mark its answer paragraph if the heading is gone.
    if (card.type === 'qa' && card.source.heading) {
        const heading = normalizeSourceLine(card.source.heading);
        if (heading) {
            const headings = blocks.filter((block) => /^H[1-6]$/.test(block.tagName));
            return bestBlockMatch(headings, [heading])?.target ?? null;
        }
    }

    const candidates = sourceBadgeCandidates(card);
    const primary = candidates.length > 0 ? bestBlockMatch(blocks, candidates) : null;
    if (primary) return primary.target;

    // Maps and cloze cards are made from a contiguous selection, so if their
    // first line is a hand-written root/title or an edited heading, locate the
    // section by the content directly below it. When a heading sits right
    // above that content, mark the heading line; otherwise mark the content.
    if (card.type === 'map' || card.type === 'cloze') {
        const continuation = bestBlockMatch(blocks, sourceBadgeContinuationCandidates(card));
        if (continuation) {
            return findContiguousHeadingAbove(blocks, continuation.target) ?? continuation.target;
        }
    }

    // Imported/AI Q&A cards can carry a multi-line source excerpt whose first
    // line is a short title while the rewritten question/answer matches
    // nothing in the note. Fall back to the remaining excerpt lines so the
    // source block still gets its badge.
    if (card.type === 'qa' && !card.source.heading && card.source.snapshot) {
        const extraLines = card.source.snapshot
            .split(/\r?\n/)
            .map((line) => normalizeSourceLine(line))
            .filter((line) => line.length >= 8)
            .slice(1, 8);
        if (extraLines.length > 0) {
            const continuation = bestBlockMatch(blocks, extraLines);
            if (continuation) {
                return findContiguousHeadingAbove(blocks, continuation.target) ?? continuation.target;
            }
        }
    }

    return null;
}

export interface SourceTargetGroup {
    target: HTMLElement;
    cards: CardRecord[];
}

/**
 * Group cards by the rendered block they came from. One block gets one badge,
 * even when several cloze groups share the same list item.
 */
export function findSourceTargets(container: HTMLElement, cards: readonly CardRecord[]): SourceTargetGroup[] {
    if (cards.length === 0) return [];
    const blocks = collectTextBlocks(container);
    const groups = new Map<HTMLElement, CardRecord[]>();
    for (const card of cards) {
        const target = findTargetIn(container, blocks, card);
        if (!target) continue;
        const group = groups.get(target);
        if (group) group.push(card);
        else groups.set(target, [card]);
    }
    return Array.from(groups, ([target, group]) => ({ target, cards: group }));
}

/** Find the rendered block a single card came from. */
export function findSourceTarget(container: HTMLElement, card: CardRecord): HTMLElement | null {
    return findSourceTargets(container, [card])[0]?.target ?? null;
}

/**
 * Best-effort source snippet for imported cards: AI-written questions may not
 * exist in the note, but the answer / cloze text usually does. The snippet is
 * only used to place the reading-view badge - no file is modified.
 */
export function findSourceSnapshot(content: string, card: CardRecord): string | undefined {
    if (!content) return undefined;
    let normalizedContent: string | null = null;
    const normalized = (): string => {
        if (normalizedContent === null) normalizedContent = normalizeSourceText(content);
        return normalizedContent;
    };
    const matches = (line: string): boolean => {
        const trimmed = line.trim();
        if (!trimmed) return false;
        if (content.includes(trimmed)) return true;
        // AI tools often change punctuation, emphasis or whitespace while
        // keeping the original words: compare normalized lines as a fallback.
        const normalizedLine = normalizeSourceLine(line);
        return normalizedLine.length >= 8 && normalized().includes(normalizedLine);
    };

    if (card.type === 'read') {
        for (const line of (card.front ?? '').split('\n')) {
            if (matches(line)) return line;
        }
    }

    if (card.type === 'cloze' && card.clozeText) {
        for (const line of clozeToHighlight(card.clozeText).split('\n')) {
            if (matches(line)) return line;
        }
    }

    if (card.type === 'qa') {
        // The answer usually comes from the note; the question may be AI-written.
        for (const candidate of [card.back, card.front]) {
            for (const line of (candidate ?? '').split('\n')) {
                const trimmed = line.trim();
                if (!trimmed) continue;
                if (matches(trimmed)) return trimmed;
            }
        }
    }

    return undefined;
}
