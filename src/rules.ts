import { clozeGroups, clozeToHighlight, hasHighlight, highlightToCloze, renderCloze, selectionToClozeText, splitMultilineHighlights } from './cloze';

/**
 * Card generation rules.
 *
 * Q&A - a MARKED HEADING is one card. The marker is configurable (settings,
 * default "*"); a heading CONTAINING it counts:
 *   ## 小青龙汤 *
 *   组成：麻黄、桂枝…
 *
 *   Front = the heading without the marker.
 *   Back  = the heading + everything until the next heading of the same or a
 *           higher level.
 *
 * Cloze - one FIRST-LEVEL LIST ITEM is one card:
 *   - 解表剂：==麻黄==、桂枝
 *   - 主治：==外感风寒==
 *
 *   Each first-level item with a highlight becomes its own card (including
 *   any nested list items under it), so one top-level list entry is one
 *   question. Holes inside that item share GROUP 1; grouping a single item
 *   further happens later in the manual panel.
 */

/**
 * Split a selection for a Q&A card.
 *
 * If the selection contains a heading, the heading becomes the question and
 * the text after it becomes the answer; without a heading the whole selection
 * is the answer (the question is typed by hand).
 */
export function splitHeadingSelection(selection: string): { front: string; back: string } {
    const lines = selection.split('\n');
    const index = lines.findIndex((line) => /^#{1,6}\s+/.test(line));
    if (index === -1) {
        return { front: '', back: selection.trim() };
    }
    const front = lines[index].replace(/^#{1,6}\s+/, '').trim();
    const back = lines.slice(index + 1).join('\n').trim();
    return { front, back };
}

export interface CardDraft {
    type: 'qa' | 'cloze';
    front: string;
    back: string;
    /** Anki-format cloze body ({{c1::...}}), only for cloze drafts. */
    clozeText?: string;
    /** Grouped mode: the group this draft represents. */
    clozeGroup?: number;
    /** Grouped mode: shared by every group cut from the same text. */
    clozeGroupId?: string;
    /** Heading the draft came from, when generated from a marked heading. */
    heading?: string;
    /** Original source text (for "sync back to the note"). */
    sourceText?: string;
    /** Human-readable origin, used in the preview list. */
    origin: string;
}

/**
 * Item mode makes each list item independent; grouped mode keeps one cloze
 * text and produces one draft (one review card) per c-group.
 */
export type ClozeSplitMode = 'items' | 'groups';

/** Inclusive line range, for "generate from selection". */
export interface LineRange {
    from: number;
    to: number;
}

const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const LIST_RE = /^\s*(?:[-*+]|\d+\.)\s+/;
const HOLE_RE = /==(?:(?!==)[\s\S])+?==|\{\{c\d+::/;

/** ==text== -> {{c1::text}} (one group for the whole block). */
function toAnkiHoles(text: string): string {
    return highlightToCloze(text, 1);
}

function hasClozeHole(text: string): boolean {
    return HOLE_RE.test(text);
}

function indentWidth(line: string): number {
    const match = /^[ \t]*/.exec(line);
    return match ? match[0].replace(/\t/g, '    ').length : 0;
}

function fencedLineMask(lines: string[]): boolean[] {
    const fenced = new Array<boolean>(lines.length).fill(false);
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
        if (/^\s*(```|~~~)/.test(lines[i])) {
            fenced[i] = true;
            inFence = !inFence;
            continue;
        }
        fenced[i] = inFence;
    }
    return fenced;
}

interface ScopedBlock {
    line: number;
    endLine: number;
    text: string;
}

/**
 * The smallest useful block for each highlighted area of a whole note.
 *
 * Lists take precedence: a highlight inside a list belongs to its top-level
 * list item (including nested children), with no heading prefix. A highlight
 * outside lists belongs to the section of the lowest heading above it.
 * File-level "new card" uses these scopes before opening temporary Markdown.
 */
function extractClozeScopeBlocks(markdown: string): ScopedBlock[] {
    const lines = markdown.split('\n');
    const fenced = fencedLineMask(lines);
    const consumed = new Set<number>();
    const scopes: ScopedBlock[] = [];

    // Lists: one scope per top-level list item, including nested children and
    // indented continuations. Flat sibling items stay separate cards.
    let i = 0;
    while (i < lines.length) {
        if (fenced[i] || !LIST_RE.test(lines[i])) {
            i++;
            continue;
        }
        const baseIndent = indentWidth(lines[i]);
        const start = i;
        const block: string[] = [lines[i]];
        consumed.add(i);
        i++;
        while (i < lines.length) {
            const line = lines[i];
            if (fenced[i]) break;
            if (line.trim() === '') {
                let next = i + 1;
                while (next < lines.length && lines[next].trim() === '') next++;
                if (next < lines.length && !fenced[next] && indentWidth(lines[next]) > baseIndent) {
                    block.push(line);
                    consumed.add(i);
                    i++;
                    continue;
                }
                break;
            }
            if (LIST_RE.test(line)) {
                if (indentWidth(line) <= baseIndent) break;
                block.push(line);
                consumed.add(i);
                i++;
                continue;
            }
            if (indentWidth(line) > baseIndent) {
                block.push(line);
                consumed.add(i);
                i++;
                continue;
            }
            break;
        }
        const text = block.join('\n').trimEnd();
        if (hasClozeHole(text)) {
            scopes.push({ line: start, endLine: start + block.length - 1, text });
        }
    }

    // Non-list blocks: group them under their nearest heading. Blocks under no
    // heading stay standalone highlighted paragraphs.
    const headingBlocks = new Map<number, { blocks: string[]; hole: boolean; lastLine: number }>();
    let headingIndex: number | null = null;
    i = 0;
    while (i < lines.length) {
        if (fenced[i]) {
            i++;
            continue;
        }
        const heading = HEADING_RE.exec(lines[i]);
        if (heading) {
            headingIndex = i;
            headingBlocks.set(i, { blocks: [], hole: hasClozeHole(lines[i]), lastLine: i });
            i++;
            continue;
        }
        if (consumed.has(i) || lines[i].trim() === '' || LIST_RE.test(lines[i])) {
            i++;
            continue;
        }
        const start = i;
        const block: string[] = [];
        while (i < lines.length) {
            const line = lines[i];
            if (fenced[i] || consumed.has(i) || line.trim() === ''
                || LIST_RE.test(line) || HEADING_RE.test(line)) {
                break;
            }
            block.push(line);
            i++;
        }
        if (block.length === 0) {
            i++;
            continue;
        }
        const text = block.join('\n').trim();
        if (headingIndex !== null) {
            const entry = headingBlocks.get(headingIndex);
            if (entry) {
                entry.blocks.push(text);
                entry.lastLine = i - 1;
            }
        } else if (hasClozeHole(text)) {
            scopes.push({ line: start, endLine: i - 1, text });
        }
    }

    for (const [lineIndex, entry] of headingBlocks) {
        if (!entry.hole && !entry.blocks.some((block) => hasClozeHole(block))) continue;
        const text = [lines[lineIndex], ...entry.blocks].filter((part) => part.trim() !== '').join('\n\n');
        if (hasClozeHole(text)) {
            scopes.push({ line: lineIndex, endLine: entry.lastLine, text });
        }
    }

    return scopes.sort((a, b) => a.line - b.line);
}

export function extractClozeScopes(markdown: string): string[] {
    return extractClozeScopeBlocks(markdown).map((scope) => scope.text);
}

export interface ClozeScopeRange {
    from: number;
    to: number;
}

/** Character ranges of the file-level scopes in the current text. */
export function extractClozeScopeRanges(markdown: string): ClozeScopeRange[] {
    const lines = markdown.split('\n');
    const starts: number[] = [];
    let offset = 0;
    for (const line of lines) {
        starts.push(offset);
        offset += line.length + 1;
    }
    return extractClozeScopeBlocks(markdown).map((scope) => ({
        from: starts[scope.line] ?? 0,
        to: (starts[scope.endLine] ?? 0) + (lines[scope.endLine]?.length ?? 0),
    }));
}

/**
 * Convert highlights to cloze tokens with each first-level list item as one
 * group.
 *
 * All highlights inside that item (nested child list items and indented
 * continuations included) share the same cN group; the next first-level item
 * with highlights gets the next group. Non-list lines keep the per-line
 * grouping of `selectionToClozeText`.
 */
export function selectionToGroupedClozeText(selection: string): string {
    const lines = splitMultilineHighlights(selection).split('\n');
    const fenced = fencedLineMask(lines);
    const out: string[] = [];
    let nextGroup = 1;
    let i = 0;
    const convertLine = (line: string, group: number): string =>
        selectionToClozeText(line).replace(/\{\{c\d+::/g, `{{c${group}::`);

    while (i < lines.length) {
        const line = lines[i];
        if (fenced[i] || !LIST_RE.test(line)) {
            if (hasHighlight(line)) out.push(convertLine(line, nextGroup++));
            else out.push(line);
            i++;
            continue;
        }

        const baseIndent = indentWidth(line);
        const start = i;
        i++;
        while (i < lines.length) {
            const next = lines[i];
            if (fenced[i]) break;
            if (LIST_RE.test(next)) {
                if (indentWidth(next) <= baseIndent) break;
                i++;
                continue;
            }
            if (/^[ \t]*(```|~~~)/.test(next)) break;
            if (next.trim() === '') {
                let peek = i + 1;
                while (peek < lines.length && lines[peek].trim() === '') peek++;
                if (peek < lines.length
                    && !fenced[peek]
                    && !/^[ \t]*(```|~~~)/.test(lines[peek])
                    && indentWidth(lines[peek]) > baseIndent) {
                    i++;
                    continue;
                }
                break;
            }
            if (/^[ \t]+\S/.test(next)) {
                i++;
                continue;
            }
            break;
        }

        const block = lines.slice(start, i);
        if (!block.some((entry) => hasHighlight(entry))) {
            out.push(...block);
            continue;
        }
        const group = nextGroup++;
        for (const entry of block) {
            if (hasHighlight(entry)) out.push(convertLine(entry, group));
            else out.push(entry);
        }
    }
    return out.join('\n');
}

function ensureClozeTokens(text: string): string {
    if (!hasHighlight(text)) return text;
    if (!/\{\{c\d+::/.test(text)) return selectionToGroupedClozeText(text);
    let next = Math.max(0, ...clozeGroups(text)) + 1;
    return text.split('\n').map((line) => {
        if (!hasHighlight(line)) return line;
        const group = next++;
        return line.replace(/==((?:(?!==)[\s\S])+?)==/g, (_match, inner: string) => `{{c${group}::${inner}}}`);
    }).join('\n');
}

/**
 * Card drafts for a whole file, one scope at a time. Independent mode makes
 * one card per scope; grouped mode makes one card per c-group inside each
 * scope. Neither ever pulls unrelated sections into the card.
 */
export function extractClozeScopeDrafts(
    markdown: string,
    mode: ClozeSplitMode = 'items',
): CardDraft[] {
    const drafts: CardDraft[] = [];
    for (const scope of extractClozeScopes(markdown)) {
        const origin = scope.split('\n')[0].trim().slice(0, 40);
        if (mode === 'items') {
            const clozeText = highlightToCloze(clozeToHighlight(scope), 1);
            if (clozeGroups(clozeText).length === 0) continue;
            drafts.push({
                type: 'cloze',
                front: renderCloze(clozeText, new Set([1])),
                back: renderCloze(clozeText, new Set<number>()),
                clozeText,
                sourceText: scope,
                origin,
            });
            continue;
        }
        const clozeText = ensureClozeTokens(scope);
        const groups = clozeGroups(clozeText);
        if (groups.length === 0) continue;
        const groupId = `g_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        for (const group of groups) {
            drafts.push({
                type: 'cloze',
                front: renderCloze(clozeText, new Set([group])),
                back: renderCloze(clozeText, new Set<number>()),
                clozeText,
                clozeGroup: group,
                clozeGroupId: groupId,
                sourceText: scope,
                origin,
            });
        }
    }
    return drafts;
}

/**
 * Q&A drafts from marked headings.
 *
 * `range` limits which headings are picked up (selection-based generation);
 * the answer still runs to the next heading of the same or a higher level,
 * even if that is outside the selection.
 */
export function extractMarkedHeadings(
    markdown: string,
    markerSymbol: string,
    range?: LineRange,
): CardDraft[] {
    const lines = markdown.split('\n');
    const from = Math.max(0, range?.from ?? 0);
    const to = Math.min(lines.length - 1, range?.to ?? lines.length - 1);
    const marker = markerSymbol && markerSymbol.length > 0 ? markerSymbol : '*';
    const drafts: CardDraft[] = [];

    for (let i = from; i <= to; i++) {
        const match = HEADING_RE.exec(lines[i]);
        if (!match) continue;
        const level = match[1].length;
        const rawTitle = match[2];
        if (!rawTitle.includes(marker)) continue;

        // Remove every occurrence of the marker from the question.
        const title = rawTitle.split(marker).join('').trim();
        if (!title) continue;

        const body: string[] = [];
        for (let j = i + 1; j < lines.length; j++) {
            const next = HEADING_RE.exec(lines[j]);
            if (next && next[1].length <= level) break;
            body.push(lines[j]);
        }
        const content = body.join('\n').trim();

        drafts.push({
            type: 'qa',
            front: title,
            // Requirement: the answer side shows the heading AND its content.
            back: content ? `${title}\n\n${content}` : title,
            heading: title,
            origin: `${'#'.repeat(level)} ${title}`,
        });
    }

    return drafts;
}

/**
 * Independent list cards from text that was edited in Markdown. Both
 * `==highlight==` and `{{cN::...}}` input are accepted; the first-level item
 * splitter runs after normalising the latter back to highlights.
 */
export function extractIndependentClozeDrafts(text: string): CardDraft[] {
    return extractClozeLists(clozeToHighlight(text), undefined, 'items');
}

/**
 * Marked heading sections for file-level Q&A creation. Each scope is the
 * heading and its body up to the next heading of the same or a higher level.
 */
export function extractMarkedHeadingScopes(markdown: string, markerSymbol: string): string[] {
    const lines = markdown.split('\n');
    const marker = markerSymbol && markerSymbol.length > 0 ? markerSymbol : '*';
    const scopes: string[] = [];
    for (let i = 0; i < lines.length; i++) {
        const match = HEADING_RE.exec(lines[i]);
        if (!match || !match[2].includes(marker)) continue;
        const level = match[1].length;
        const section = [lines[i]];
        for (let j = i + 1; j < lines.length; j++) {
            const next = HEADING_RE.exec(lines[j]);
            if (next && next[1].length <= level) break;
            section.push(lines[j]);
        }
        scopes.push(section.join('\n').trimEnd());
    }
    return scopes;
}

/**
 * Line ranges owned by marked-heading Q&A sections: the heading plus its body
 * up to the next heading of the same or higher level. Used to keep highlights
 * inside those sections from also becoming cloze cards.
 */
export function markedHeadingRanges(markdown: string, markerSymbol: string): LineRange[] {
    const lines = markdown.split('\n');
    const marker = markerSymbol && markerSymbol.length > 0 ? markerSymbol : '*';
    const ranges: LineRange[] = [];
    for (let i = 0; i < lines.length; i++) {
        const match = HEADING_RE.exec(lines[i]);
        if (!match || !match[2].includes(marker)) continue;
        const level = match[1].length;
        let end = i;
        for (let j = i + 1; j < lines.length; j++) {
            const next = HEADING_RE.exec(lines[j]);
            if (next && next[1].length <= level) break;
            end = j;
        }
        ranges.push({ from: i, to: end });
    }
    return ranges;
}

/**
 * Cloze drafts from highlighted list items and paragraphs.
 *
 * Each first-level list item with at least one ==highlight== becomes its own
 * card. Every highlight inside that item (including nested list items) goes
 * into group 1 (a single group); the manual panel is where that item gets
 * split further if needed.
 *
 * A list item may continue on indented lines. Those lines are part of the item
 * and must be read too, otherwise a multiline highlight that opens on one line
 * and closes on the next looks like it has no closing `==`. Only a list marker
 * at the same first-level indentation starts the next card; deeper nested
 * lists stay inside their parent item.
 *
 * A highlighted paragraph that is not a list is accepted as well: "Generate
 * cloze cards from the whole note" should not silently ignore ordinary prose.
 */
export function extractClozeLists(
    markdown: string,
    range?: LineRange,
    mode: ClozeSplitMode = 'items',
    excludeRanges: readonly LineRange[] = [],
): CardDraft[] {
    const lines = markdown.split('\n');
    const from = Math.max(0, range?.from ?? 0);
    const to = Math.min(lines.length - 1, range?.to ?? lines.length - 1);
    const drafts: CardDraft[] = [];
    const consumed = new Set<number>();
    const excluded = (line: number): boolean => excludeRanges.some(
        (entry) => line >= entry.from && line <= entry.to,
    );

    const makeDraft = (block: string[], blockStart: number, originLabel: string): CardDraft | null => {
        const sourceText = block.join('\n');
        // Test the whole block, not each line: a highlight may span lines.
        if (!hasHighlight(sourceText)) return null;
        const clozeText = toAnkiHoles(sourceText);
        const origin = block[0].trim().slice(0, 40);
        return {
            type: 'cloze',
            front: renderCloze(clozeText, new Set([1])),
            back: sourceText.replace(/==((?:(?!==)[\s\S])+?)==/g, (_m, inner: string) => inner),
            clozeText,
            sourceText,
            origin: `${originLabel} at line ${blockStart + 1}: ${origin}${origin.length >= 40 ? '…' : ''}`,
        };
    };

    const makeGroupedDrafts = (
        block: string[],
        blockStart: number,
        originLabel: string,
    ): CardDraft[] => {
        const sourceText = block.join('\n');
        if (!hasHighlight(sourceText)) return [];
        const clozeText = selectionToGroupedClozeText(sourceText);
        const groups = clozeGroups(clozeText);
        if (groups.length === 0) return [];
        const groupId = `g_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const origin = block[0].trim().slice(0, 40);
        return groups.map((group) => ({
            type: 'cloze' as const,
            front: renderCloze(clozeText, new Set([group])),
            back: renderCloze(clozeText, new Set<number>()),
            clozeText,
            clozeGroup: group,
            clozeGroupId: groupId,
            sourceText,
            origin: `${originLabel} at line ${blockStart + 1}: ${origin}${origin.length >= 40 ? '…' : ''}`,
        }));
    };

    let inFence = false;
    let i = from;
    while (i <= to) {
        const line = lines[i];
        if (/^\s*(```|~~~)/.test(line)) {
            inFence = !inFence;
            i++;
            continue;
        }
        if (inFence || excluded(i) || !LIST_RE.test(line)) {
            i++;
            continue;
        }

        const blockStart = i;
        const baseIndent = indentWidth(line);
        const block: string[] = [line];
        consumed.add(i);
        i++;
        while (i <= to) {
            if (excluded(i)) break;
            const next = lines[i];
            if (mode === 'groups' && LIST_RE.test(next)) {
                // Grouped mode keeps the whole contiguous list in one text;
                // each item becomes a c-group later.
                block.push(next);
                consumed.add(i);
                i++;
                continue;
            }
            if (LIST_RE.test(next)) {
                // Item mode: only another first-level item starts a new card.
                // Nested list items stay part of their parent's card.
                if (indentWidth(next) <= baseIndent) break;
                block.push(next);
                consumed.add(i);
                i++;
                continue;
            }
            if (/^[ \t]*(```|~~~)/.test(next)) break;
            if (next.trim() === '') {
                if (mode === 'groups') break;
                // A loose list item can have a blank line before its nested
                // children or continuation; keep it only when indentation says
                // the next line still belongs to this item.
                let peek = i + 1;
                while (peek <= to && lines[peek].trim() === '') peek++;
                if (peek <= to
                    && !/^[ \t]*(```|~~~)/.test(lines[peek])
                    && indentWidth(lines[peek]) > baseIndent) {
                    block.push(next);
                    consumed.add(i);
                    i++;
                    continue;
                }
                break;
            }
            // Indented continuation of this list item, including a multiline
            // highlight or its closing `==`.
            if (/^[ \t]+\S/.test(next)) {
                block.push(next);
                consumed.add(i);
                i++;
                continue;
            }
            break;
        }

        if (mode === 'groups') {
            drafts.push(...makeGroupedDrafts(block, blockStart, 'List'));
        } else {
            const draft = makeDraft(block, blockStart, 'List');
            if (draft) drafts.push(draft);
        }
    }

    // Non-list paragraphs with highlights. The list pass already owns list
    // blocks; skip those lines so a list item cannot become two cards.
    inFence = false;
    i = from;
    while (i <= to) {
        const line = lines[i];
        if (/^\s*(```|~~~)/.test(line)) {
            inFence = !inFence;
            i++;
            continue;
        }
        if (inFence || excluded(i) || consumed.has(i) || line.trim() === '' || LIST_RE.test(line) || HEADING_RE.test(line)) {
            i++;
            continue;
        }

        const blockStart = i;
        const block: string[] = [];
        while (i <= to) {
            const next = lines[i];
            if (consumed.has(i) || excluded(i) || next.trim() === '' || LIST_RE.test(next) || HEADING_RE.test(next)) break;
            if (/^\s*(```|~~~)/.test(next)) break;
            block.push(next);
            i++;
        }

        if (mode === 'groups') {
            drafts.push(...makeGroupedDrafts(block, blockStart, 'Paragraph'));
        } else {
            const draft = makeDraft(block, blockStart, 'Paragraph');
            if (draft) drafts.push(draft);
        }
    }

    return drafts;
}
