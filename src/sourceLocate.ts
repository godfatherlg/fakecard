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
        if (text === before) break;
    }
    return normalizeSourceText(text);
}

interface BigramProfile {
    counts: Map<string, number>;
    total: number;
}

function bigramProfile(value: string): BigramProfile {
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

function diceProfiles(a: BigramProfile, b: BigramProfile): number {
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
 * Anchors for the reading-view badge: at most one line per source field, plus
 * the map's root/title line only. A map's outline repeats many child lines;
 * matching all of them would place the badge on an arbitrary inner item (or
 * on another block that happens to contain one of those lines).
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

export interface SourceLineMatch {
    index: number;
    score: number;
}

function findBestLine(
    lines: readonly string[],
    candidates: readonly string[],
    accept?: (line: string) => boolean,
): SourceLineMatch | null {
    if (candidates.length === 0) return null;
    let best: SourceLineMatch | null = null;
    for (let index = 0; index < lines.length; index++) {
        const line = lines[index];
        if (accept && !accept(line)) continue;
        const normalized = normalizeSourceLine(line);
        if (!normalized) continue;
        let score = 0;
        for (const candidate of candidates) {
            score = Math.max(score, scoreNormalizedMatch(normalized, candidate));
            if (score >= 0.999) break;
        }
        if (score > (best?.score ?? 0)) best = { index, score };
    }
    return best && best.score >= SOURCE_MATCH_THRESHOLD ? best : null;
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

function findTargetIn(
    container: HTMLElement,
    blocks: HTMLElement[],
    card: CardRecord,
): HTMLElement | null {
    if (card.type === 'image' && card.image?.path) return findImageTarget(container, card.image.path);

    // A Q&A card created from a marked heading is anchored to the heading;
    // do not also mark its answer paragraph if the heading is gone.
    if (card.type === 'qa' && card.source.heading) {
        const heading = normalizeSourceLine(card.source.heading);
        if (heading) {
            const headings = blocks.filter((block) => /^H[1-6]$/.test(block.tagName));
            return bestBlockMatch(headings, [heading])?.target ?? null;
        }
    }

    const candidates = sourceBadgeCandidates(card);
    if (candidates.length === 0) return null;

    if (card.type === 'map') {
        // The map lives on its root/title line (usually the section heading).
        // Prefer a heading; otherwise require a whole-block match, never an
        // arbitrary inner list item that just shares a line with the outline.
        const headings = blocks.filter((block) => /^H[1-6]$/.test(block.tagName));
        const headingMatch = bestBlockMatch(headings, candidates);
        if (headingMatch) return headingMatch.target;
        return bestBlockMatch(blocks, candidates, { allowSubstring: false })?.target ?? null;
    }

    return bestBlockMatch(blocks, candidates)?.target ?? null;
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

    if (card.type === 'cloze' && card.clozeText) {
        for (const line of clozeToHighlight(card.clozeText).split('\n')) {
            const trimmed = line.trim();
            if (trimmed && content.includes(trimmed)) return line;
        }
    }

    if (card.type === 'qa') {
        // The answer usually comes from the note; the question may be AI-written.
        for (const candidate of [card.back, card.front]) {
            const firstLine = (candidate ?? '').split('\n')[0].trim();
            if (!firstLine) continue;
            const needle = firstLine.slice(0, 30);
            if (needle && content.includes(needle)) return firstLine;
        }
    }

    return undefined;
}
