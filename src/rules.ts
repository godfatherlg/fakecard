import { clozeGroups, clozeToHighlight, highlightToCloze, renderCloze, selectionToClozeText } from './cloze';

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
 * Cloze - one LIST ITEM is one card:
 *   - 解表剂：==麻黄==、桂枝
 *   - 主治：==外感风寒==
 *
 *   Each item with a highlight becomes its own card, so one list entry is one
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

/** ==text== -> {{c1::text}} (one group for the whole block). */
function toAnkiHoles(text: string): string {
    return highlightToCloze(text, 1);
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
 * `==highlight==` and `{{cN::...}}` input are accepted; the normal per-item
 * splitter runs after normalising the latter back to highlights.
 */
export function extractIndependentClozeDrafts(text: string): CardDraft[] {
    return extractClozeLists(clozeToHighlight(text), undefined, 'items');
}

/**
 * Cloze drafts from highlighted list items and paragraphs.
 *
 * Each list item with at least one ==highlight== becomes its own card. Every
 * highlight inside that item goes into group 1 (a single group); the manual
 * panel is where that item gets split further if needed.
 *
 * A list item may continue on indented lines. Those lines are part of the item
 * and must be read too, otherwise a multiline highlight that opens on one line
 * and closes on the next looks like it has no closing `==`. A nested list
 * marker starts the next item/card instead of joining the parent.
 *
 * A highlighted paragraph that is not a list is accepted as well: "Generate
 * cloze cards from the whole note" should not silently ignore ordinary prose.
 */
export function extractClozeLists(
    markdown: string,
    range?: LineRange,
    mode: ClozeSplitMode = 'items',
): CardDraft[] {
    const lines = markdown.split('\n');
    const from = Math.max(0, range?.from ?? 0);
    const to = Math.min(lines.length - 1, range?.to ?? lines.length - 1);
    const drafts: CardDraft[] = [];
    const consumed = new Set<number>();

    const makeDraft = (block: string[], blockStart: number, originLabel: string): CardDraft | null => {
        const sourceText = block.join('\n');
        // Test the whole block, not each line: a highlight may span lines.
        if (!/==[^=]+==/.test(sourceText)) return null;
        const clozeText = toAnkiHoles(sourceText);
        const origin = block[0].trim().slice(0, 40);
        return {
            type: 'cloze',
            front: renderCloze(clozeText, new Set([1])),
            back: sourceText.replace(/==([^=]+)==/g, (_m, inner: string) => inner),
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
        if (!/==[^=]+==/.test(sourceText)) return [];
        const clozeText = selectionToClozeText(sourceText);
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
        if (inFence || !LIST_RE.test(line)) {
            i++;
            continue;
        }

        const blockStart = i;
        const block: string[] = [line];
        consumed.add(i);
        i++;
        while (i <= to) {
            const next = lines[i];
            if (mode === 'groups' && LIST_RE.test(next)) {
                // Grouped mode keeps the whole contiguous list in one text;
                // each item becomes a c-group later.
                block.push(next);
                consumed.add(i);
                i++;
                continue;
            }
            // Item mode: every bullet/number, including a nested one, starts
            // its own card.
            if (LIST_RE.test(next)) break;
            if (next.trim() === '' || /^[ \t]*(```|~~~)/.test(next)) break;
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
        if (inFence || consumed.has(i) || line.trim() === '' || LIST_RE.test(line) || HEADING_RE.test(line)) {
            i++;
            continue;
        }

        const blockStart = i;
        const block: string[] = [];
        while (i <= to) {
            const next = lines[i];
            if (consumed.has(i) || next.trim() === '' || LIST_RE.test(next) || HEADING_RE.test(next)) break;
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
