/**
 * Anki cloze syntax helpers.
 *
 *   {{c1::text}}          - a hole in group 1
 *   {{c1::text::hint}}    - a hole in group 1 with a hint
 *
 * The card body is stored as plain text in this format - the same text the
 * manual panel edits, AI generation writes, and the review renderer consumes.
 * Group numbers decide what is hidden together.
 */

export interface ClozeHole {
    group: number;
    /** Start/end of the whole {{cN::...}} token. */
    from: number;
    to: number;
    /** The hidden content. */
    text: string;
    hint?: string;
}

const CLOZE_RE = /\{\{c(\d+)::(.*?)(?:::(.*?))?\}\}/g;

export function parseCloze(text: string): ClozeHole[] {
    const holes: ClozeHole[] = [];
    CLOZE_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = CLOZE_RE.exec(text)) !== null) {
        holes.push({
            group: Number(match[1]),
            from: match.index,
            to: match.index + match[0].length,
            text: match[2],
            hint: match[3],
        });
    }
    return holes;
}

/** Sorted distinct group numbers present in the text. */
export function clozeGroups(text: string): number[] {
    const groups = new Set<number>();
    for (const hole of parseCloze(text)) groups.add(hole.group);
    return Array.from(groups).sort((a, b) => a - b);
}

export interface ClozeGroupMove {
    text: string;
    /** Caret after the move, in offsets. */
    caret: number;
    /** How many holes actually changed group. */
    changed: number;
    /** The target group did not exist before this move. */
    newGroup: boolean;
    /** Old groups whose last hole was moved away. */
    emptiedGroups: number[];
    /** Token replacements, for an editor that wants to preserve undo. */
    edits: Array<{ from: number; to: number; text: string }>;
}

/**
 * Move the hole(s) under the cursor/selection to another group.
 *
 * A cursor inside a hole selects that hole; a non-empty selection moves every
 * hole it overlaps. Group numbers are not renumbered - other cards may still
 * own them - but the caller is told which old groups became empty.
 */
export function moveHolesToGroup(
    text: string,
    from: number,
    to: number,
    group: number,
): ClozeGroupMove {
    const target = Math.max(1, Math.floor(group));
    const holes = parseCloze(text);
    const selected = from === to
        ? holes.filter((hole) => from >= hole.from && from <= hole.to).slice(0, 1)
        : holes.filter((hole) => hole.to > from && hole.from < to);
    if (selected.length === 0) {
        return {
            text,
            caret: to,
            changed: 0,
            newGroup: !clozeGroups(text).includes(target),
            emptiedGroups: [],
            edits: [],
        };
    }

    const before = new Map<number, number>();
    for (const hole of holes) before.set(hole.group, (before.get(hole.group) ?? 0) + 1);
    const selectedByGroup = new Map<number, number>();
    for (const hole of selected) {
        selectedByGroup.set(hole.group, (selectedByGroup.get(hole.group) ?? 0) + 1);
    }
    const emptiedGroups = Array.from(selectedByGroup.entries())
        .filter(([oldGroup, count]) => oldGroup !== target && before.get(oldGroup) === count)
        .map(([oldGroup]) => oldGroup);

    const edits: Array<{ from: number; to: number; text: string }> = [];
    let changed = 0;
    let caret = to;
    let next = text;
    for (const hole of [...selected].sort((a, b) => b.from - a.from)) {
        if (hole.group === target) continue;
        const token = text.slice(hole.from, hole.to);
        const replacement = token.replace(/^\{\{c\d+::/, `{{c${target}::`);
        edits.push({ from: hole.from, to: hole.to, text: replacement });
        next = next.slice(0, hole.from) + replacement + next.slice(hole.to);
        if (hole.from < to) caret += replacement.length - token.length;
        changed++;
    }
    edits.sort((a, b) => a.from - b.from);
    return {
        text: next,
        caret: Math.max(0, Math.min(next.length, caret)),
        changed,
        newGroup: !before.has(target),
        emptiedGroups,
        edits,
    };
}

/**
 * Ctrl+Alt+1..9 on a plain selection wraps it into that group; on an existing
 * hole it moves the hole. A selection that overlaps a hole is never wrapped again,
 * so repeatedly pressing a digit cannot nest `{{c1::{{c2::...}}}}`.
 */
export function wrapOrMoveSelectionToGroup(
    text: string,
    from: number,
    to: number,
    group: number,
): ClozeGroupMove {
    const target = Math.max(1, Math.floor(group));
    const holes = parseCloze(text);
    const overlapsHole = holes.some((hole) => (from === to
        ? from >= hole.from && from <= hole.to
        : hole.to > from && hole.from < to));
    if (overlapsHole) return moveHolesToGroup(text, from, to, target);

    const selected = text.slice(from, to);
    const newGroup = !clozeGroups(text).includes(target);
    if (from === to || selected.trim().length === 0) {
        return {
            text,
            caret: to,
            changed: 0,
            newGroup,
            emptiedGroups: [],
            edits: [],
        };
    }

    if (selected.includes('\n')) {
        const block = wrapBlockLines(text, from, to, target);
        const replacement = text.slice(block.from, block.to);
        if (block.text === replacement) {
            return {
                text,
                caret: to,
                changed: 0,
                newGroup,
                emptiedGroups: [],
                edits: [],
            };
        }
        return {
            text: block.text,
            caret: block.from + block.text.length,
            changed: 1,
            newGroup,
            emptiedGroups: [],
            edits: [{ from: block.from, to: block.to, text: block.text }],
        };
    }

    const wrapped = wrapSelection(text, from, to, target);
    return {
        text: wrapped.text,
        caret: wrapped.caret,
        changed: 1,
        newGroup,
        emptiedGroups: [],
        edits: [{ from, to, text: wrapped.text.slice(from, wrapped.caret) }],
    };
}

/**
 * Front side: holes in `hidden` become [___], every other hole shows its text
 * without the token. `'all'` hides every group.
 */
export function renderCloze(text: string, hidden: ReadonlySet<number> | 'all'): string {
    return text.replace(CLOZE_RE, (_m, groupStr: string, inner: string, hint?: string) => {
        const group = Number(groupStr);
        const isHidden = hidden === 'all' || hidden.has(group);
        if (!isHidden) return inner;
        // Anki hint: {{c1::answer::hint}} shows the hint while the hole is
        // hidden, so the question can carry a note without revealing the
        // answer.
        return hint ? `[${hint}]` : '[___]';
    });
}

/** Back side: every hole revealed, tokens removed. */
export function revealCloze(text: string): string {
    return renderCloze(text, new Set<number>());
}

/** {{c1::answer}} / {{c1::answer::hint}} -> ==answer== (keeps the note's highlight syntax). */
export function clozeToHighlight(text: string): string {
    return text.replace(/\{\{c\d+::([^}]+?)(?:::[^}]+)?\}\}/g, (_m, answer: string) => `==${answer}==`);
}

function escapeHtml(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Same as renderCloze, but wrapped in spans so CSS can colour the two sides:
 *
 *   hidden hole -> <span class="fakecard-cloze-mask">[hint]</span>
 *   revealed    -> <span class="fakecard-cloze-answer">text</span>
 *
 * Only used for on-screen rendering (Review / Browse / Preview). The stored
 * front/back stay plain text, so search and the card list are unaffected.
 */
export function renderClozeHtml(
    text: string,
    hidden: ReadonlySet<number> | 'all',
    askedGroup?: number,
): string {
    // A hole at the start of a source line is a real line boundary, not a
    // continuation of the previous one: "wrap selection" puts one hole on each
    // selected line. Replacing that newline with a space collapsed the whole
    // selection into one paragraph, so keep an explicit break and preserve the
    // line's leading indent (Markdown drops it after inline HTML otherwise).
    //
    // Inside a list, however, Obsidian's native list layout already supplies
    // the indentation and its guide line. Adding non-breaking spaces there
    // pushed continuation lines further right than the reading view, so they
    // are left without extra indent.
    const columns = (value: string): number => {
        let col = 0;
        for (const ch of value) col += ch === '\t' ? 4 - (col % 4) : 1;
        return col;
    };
    const listStack: number[] = [];
    const lines = text.split('\n');
    let flow = '';
    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const blank = line.trim().length === 0;
        const lead = /^[ \t]*/.exec(line)?.[0] ?? '';
        const indent = columns(lead);
        const content = line.slice(lead.length);
        const marker = /^(?:\d+[.)]|[-*+])(?:[ \t]+|$)/.exec(content);
        if (marker) {
            while (listStack.length > 0 && listStack[listStack.length - 1] > indent) listStack.pop();
            if (listStack.length === 0 || listStack[listStack.length - 1] < indent) listStack.push(indent);
        } else if (!blank) {
            if (indent === 0) listStack.length = 0;
            else while (listStack.length > 0 && listStack[listStack.length - 1] >= indent) listStack.pop();
        }
        const startsHole = /^\{\{c\d+::/.test(content);
        if (i > 0 && startsHole && lines[i - 1].length > 0) {
            const gap = listStack.length > 0
                ? ''
                : lead.replace(/\t/g, '    ').replace(/ /g, '&nbsp;');
            flow += `<br>${gap}${content}`;
        } else {
            if (i > 0) flow += '\n';
            flow += line;
        }
    }
    return flow.replace(CLOZE_RE, (match, groupStr: string, inner: string, hint: string | undefined, offset: number) => {
        const group = Number(groupStr);
        const isHidden = hidden === 'all' || hidden.has(group);
        // The offsets let an editor map a click back to the source and remove
        // exactly this hole.
        const span = `data-cloze-group="${group}" data-from="${offset}" data-to="${offset + match.length}"`;
        if (isHidden) {
            const label = hint ? escapeHtml(hint) : '___';
            // Only the group being asked gets the accent colour. Other groups
            // are hidden too but stay neutral, so it is obvious what to answer.
            const cls = askedGroup === undefined || group === askedGroup
                ? 'fakecard-cloze-mask'
                : 'fakecard-cloze-other';
            return `<span class="${cls}" ${span}>[${label}]</span>`;
        }
        return `<span class="fakecard-cloze-answer" ${span}>${escapeHtml(inner)}</span>`;
    });
}

/** The note written after the second `::` of a hole token, if any. */
export function holeHint(token: string): string | undefined {
    const match = /^\{\{c\d+::[\s\S]*?(?:::(.*?))?\}\}$/.exec(token);
    return match?.[1]?.trim() || undefined;
}

/** The words a hole hides, without the markers or the note. */
export function holeAnswer(token: string): string {
    const match = /^\{\{c\d+::([\s\S]*?)(?:::(.*?))?\}\}$/.exec(token);
    return match?.[1] ?? token;
}

/** The same hole token with its note replaced; an empty note removes it. */
export function withHoleHint(token: string, hint: string): string {
    const match = /^\{\{c(\d+)::([\s\S]*?)(?:::(.*?))?\}\}$/.exec(token);
    if (!match) return token;
    const [, group, answer] = match;
    return hint ? `{{c${group}::${answer}::${hint}}}` : `{{c${group}::${answer}}}`;
}

/**
 * Wrap the selection in {{cN::...}}. The whole current selection becomes one
 * hole; if it already is a token, the token is re-grouped instead.
 */
export function wrapSelection(
    text: string,
    from: number,
    to: number,
    group: number,
): { text: string; caret: number } {
    const inner = text.slice(from, to);
    const wrapped = `{{c${group}::${inner}}}`;
    return {
        text: text.slice(0, from) + wrapped + text.slice(to),
        caret: from + wrapped.length,
    };
}

/** A replacement covering whole lines, for `wrapBlockLines`. */
export interface BlockWrap {
    text: string;
    from: number;
    to: number;
}

/** Markdown markers that must stay outside a hole for the block to keep its shape. */
const BLOCK_PREFIX = /^[ \t]*(?:[-*+] |\d+[.)] |> ?|#{1,6} )/;

/** Keep indentation/list markers outside a per-line highlight. */
function highlightLinePrefix(line: string): string {
    return BLOCK_PREFIX.exec(line)?.[0] ?? /^[ \t]*/.exec(line)?.[0] ?? '';
}

/**
 * Matches one Markdown highlight `==...==`.
 *
 * Highlight content may contain single `=` characters (URLs such as
 * `#page=4`, formulas, etc.) and may span several lines; only a pair of
 * consecutive equals opens or closes the highlight. Exported for the inline
 * renderer so map nodes use the same rule.
 */
export const HIGHLIGHT_SOURCE = '==((?:(?!==)[\\s\\S])+?)==';

/** True when `text` contains a complete Markdown highlight pair. */
export function hasHighlight(text: string): boolean {
    return /==((?:(?!==)[\s\S])+?)==/.test(text);
}

function replaceHighlights(text: string, replacer: (inner: string, match: string) => string): string {
    return text.replace(/==((?:(?!==)[\s\S])+?)==/g, (match, inner: string) => replacer(inner, match));
}

/**
 * A single `==...==` can span several lines. Markdown highlights do, but a
 * single cloze token around a list would swallow the list markers. Split the
 * highlight at line boundaries, leaving each line's indentation and list
 * marker outside its own hole.
 */
export function highlightToCloze(text: string, group = 1): string {
    return replaceHighlights(text, (inner) => {
        if (!inner.includes('\n')) return `{{c${group}::${inner}}}`;
        return inner.split('\n').map((line) => {
            if (line.trim().length === 0) return line;
            const prefix = highlightLinePrefix(line);
            return `${prefix}{{c${group}::${line.slice(prefix.length)}}}`;
        }).join('\n');
    });
}

/** Split a multiline highlight into one highlight per line, for the manual converter. */
export function splitMultilineHighlights(text: string): string {
    return replaceHighlights(text, (inner, match) => {
        if (!inner.includes('\n')) return match;
        return inner.split('\n').map((line) => {
            if (line.trim().length === 0) return line;
            const prefix = highlightLinePrefix(line);
            return `${prefix}==${line.slice(prefix.length)}==`;
        }).join('\n');
    });
}

/**
 * Wrap a selection that spans several lines, one line at a time.
 *
 * A single hole around a list is not a hole: `{{c1::1. a\n2. b}}` puts the list
 * markers inside the braces, so the list stops being a list and nothing renders
 * as a hole either. Wrapping each line *after* its own list, quote or heading
 * marker keeps every block intact, and all the pieces still ask in one group.
 *
 * Lines that are already a hole, table rows (braces inside a table break the
 * table), and blank lines are left as they are.
 */
export function wrapBlockLines(
    text: string,
    from: number,
    to: number,
    group: number,
): BlockWrap {
    const lineFrom = text.lastIndexOf('\n', Math.max(0, from - 1)) + 1;
    const newline = text.indexOf('\n', to);
    const lineTo = newline < 0 ? text.length : newline;

    const wrapped = text.slice(lineFrom, lineTo).split('\n').map((line) => {
        if (line.trim().length === 0) return line;
        if (parseCloze(line).length > 0) return line;
        if (/^[ \t]*\|/.test(line)) return line;
        const prefix = BLOCK_PREFIX.exec(line)?.[0] ?? /^[ \t]*/.exec(line)?.[0] ?? '';
        return `${prefix}{{c${group}::${line.slice(prefix.length)}}}`;
    }).join('\n');

    return { text: wrapped, from: lineFrom, to: lineTo };
}

/**
 * Remove the token(s) that overlap the selection, leaving the plain text.
 * Used by the "remove cloze" button after the user selects around a hole.
 */
export function unwrapSelection(
    text: string,
    from: number,
    to: number,
): { text: string; caret: number } {
    const holes = parseCloze(text).filter((hole) => hole.to > from && hole.from < to);
    if (holes.length === 0) return { text, caret: to };

    let next = text;
    let delta = 0;
    let caret = to;
    for (const hole of holes) {
        next = next.slice(0, hole.from + delta) + hole.text + next.slice(hole.to + delta);
        delta -= hole.to - hole.from - hole.text.length;
        caret += delta;
    }
    return { text: next, caret };
}

/**
 * Turn a text selection into Anki cloze text.
 *
 * - ==highlight== becomes a hole.
 * - A %%note%% right after a highlight becomes its ::hint, so
 *   "==麻黄== %%药名%%" -> "{{c1::麻黄::药名}}".
 * - Every LINE with highlights is its own group, so each list item is asked
 *   separately (c1, c2, ...).
 * - Lines without highlights are kept as-is.
 */
export function selectionToClozeText(selection: string): string {
    // A single highlight can wrap several lines; expand it first, otherwise
    // neither line matches the per-line highlight rule below.
    const lines = splitMultilineHighlights(selection).split('\n');
    const out: string[] = [];
    let group = 1;

    for (const line of lines) {
        if (!hasHighlight(line)) {
            out.push(line);
            continue;
        }

        // Collect the highlights in this line...
        const holes: Array<{ from: number; to: number; text: string }> = [];
        const holeRe = /==((?:(?!==)[\s\S])+?)==/g;
        let match: RegExpExecArray | null;
        while ((match = holeRe.exec(line)) !== null) {
            holes.push({ from: match.index, to: match.index + match[0].length, text: match[1].trim() });
        }

        // ...and attach every %%note%% to the closest highlight BEFORE it,
        // even when other text sits in between ("==麻黄==、桂枝 %%md%%").
        const hints: string[] = holes.map(() => '');
        const removals: Array<{ from: number; to: number }> = [];
        const noteRe = /%%([^%]+)%%/g;
        while ((match = noteRe.exec(line)) !== null) {
            const noteFrom = match.index;
            let holeIndex = -1;
            for (let i = 0; i < holes.length; i++) {
                if (holes[i].to <= noteFrom) holeIndex = i;
                else break;
            }
            // A note with no highlight before it stays untouched.
            if (holeIndex === -1) continue;
            const note = match[1].trim();
            hints[holeIndex] = hints[holeIndex] ? `${hints[holeIndex]} ${note}` : note;
            removals.push({ from: noteFrom, to: noteFrom + match[0].length });
        }

        // Apply edits from the end so earlier offsets stay valid.
        const edits: Array<{ from: number; to: number; text: string }> = [
            ...removals.map((removal) => ({ ...removal, text: '' })),
            ...holes.map((hole, index) => ({
                from: hole.from,
                to: hole.to,
                text: `{{c${group}::${hole.text}${hints[index] ? `::${hints[index]}` : ''}}}`,
            })),
        ].sort((a, b) => b.from - a.from);

        let converted = line;
        for (const edit of edits) {
            converted = converted.slice(0, edit.from) + edit.text + converted.slice(edit.to);
        }

        out.push(converted);
        group++;
    }

    return out.join('\n');
}

/** Simple front/back preview for the manual panel. */
export function previewCloze(text: string): { front: string; back: string } {
    return {
        front: renderCloze(text, new Set([1])),
        back: revealCloze(text),
    };
}
