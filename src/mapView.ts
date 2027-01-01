import { App, Component, MarkdownRenderer } from 'obsidian';

import { renderInlineMd } from './inlineMd';
import { bindInternalLinks } from './internalLinks';
import type { OutlineNode } from './outline';
import { splitNodeText } from './outline';

/**
 * A mind map drawn from an outline.
 *
 * Right-growing tree: depth runs left to right, each level starts after the
 * widest node of the level before it, and siblings are packed vertically by
 * subtree height so branches never overlap. Everything is absolutely placed DOM
 * inside one transformed canvas, which makes panning and zooming a single
 * transform rather than a re-layout.
 *
 * Node text is plain: the masking holes are drawn as boxes, but Markdown inside
 * a node is not rendered. That is deliberate for now - emphasis and links would
 * change how wide a node is measured, and width is what the layout is built on.
 */
/** A saved pan/zoom state, optionally anchored to the question on screen. */
export interface MapViewState {
    scale: number;
    tx: number;
    ty: number;
    /** Question centre relative to the host centre, in screen pixels. */
    anchorX?: number;
    anchorY?: number;
}

export interface MapRenderOptions {
    /** Groups to hide. Empty means the answer side: everything is shown. */
    maskGroups: ReadonlySet<number>;
    /**
     * The group this card asks, when every group is masked: its holes keep the
     * blue accent, the others are drawn neutral, the way a cloze card does it.
     */
    askedGroup?: number;
    /** Groups to mark as answers once revealed: the words that were hidden. */
    highlightGroups?: ReadonlySet<number>;
    /** A fully masked node also hides its children. */
    maskSubtree: boolean;
    /**
     * Ignore the saved view for this render: centre on the question even when
     * the host already carries a position from the previous one.
     */
    forceCenter?: boolean;
    /**
     * A view captured from an earlier render of the same card. Restores the
     * user's pan/zoom instead of re-fitting, anchoring the question content at
     * its previous screen offset when the node changes width on reveal.
     */
    restoreView?: MapViewState;
    /** Called whenever pan, zoom or centring changes the visible view. */
    onViewChange?: (view: MapViewState) => void;
    /**
     * Called after an explicit user adjustment (wheel zoom/pan, drag pan, or
     * double-click recenter). `null` on recenter asks to forget a saved layout.
     * Automatic centering and restoring a saved view do not fire this.
     */
    onUserViewChange?: (view: MapViewState | null) => void;
    /** When given, a node can be clicked - the panel uses it to toggle a mask. */
    onNodeClick?: (node: OutlineNode) => void;
    /** Called when a node is pressed, so the panel knows where a selection is. */
    onNodeFocus?: (node: OutlineNode, el: HTMLElement) => void;
    /** Click on a mask: the panel opens its note editor. */
    onMaskClick?: (node: OutlineNode, hole: HTMLElement) => void;
    /** Double-click: the node's text is being edited, raw, in place. */
    onNodeEdit?: (node: OutlineNode, text: string) => void;
    /**
     * Centre on the question after a repaint. Review wants that; a panel being
     * edited does not - there the view belongs to the user's hand, and jumping
     * on every keystroke is worse than an off-screen node.
     */
    autoCenter?: boolean;
    /**
     * Node containing the asked cloze content, by id. The hole span's centre
     * is used when available (falling back to the node's centre), so the
     * answer side stays anchored to the same place as the question side.
     */
    focusNodeId?: string;
    /** When given, node text is rendered by Obsidian instead of the fallback. */
    app?: App;
    /** Vault path used to resolve links and embeds inside a node. */
    sourcePath?: string;
}

export interface MapHandle {
    /** Centre the asked cloze content, or fit the map when nothing is asked. */
    centerOnQuestion(): void;
    fit(): void;
    zoomBy(factor: number): void;
}

/** Does any node below this one carry a hole of its own? */
function subtreeHasHoles(node: OutlineNode): boolean {
    return node.children.some((child) => child.holes.length > 0 || subtreeHasHoles(child));
}

const GAP_X = 56;
const GAP_Y = 24;
/** Above this many direct children, branches become a framed 3-per-column block. */
const FRAME_THRESHOLD = 5;
const FRAME_ITEMS_PER_COLUMN = 3;
const FRAME_PAD = 18;
const FRAME_COL_GAP = 36;
const FRAME_ROW_GAP = 16;
/** Horizontal step between a frame and the sub-blocks of its items. */
const SUB_GAP_X = 56;
const MIN_SCALE = 0.3;
const MAX_SCALE = 2;

/**
 * Rendered node text, keyed by source path and raw markdown.
 *
 * A map repaint creates new spans but rarely changes more than one line; this
 * keeps MarkdownRenderer off that path. Bounded because a panel can be open for
 * a long editing session.
 */
const RENDERED_TEXT_LIMIT = 500;
const renderedText = new Map<string, Node[]>();

/**
 * Measured node sizes, keyed by depth, visible mask groups and raw text.
 *
 * A repaint usually changes one line; the other boxes would be measured again,
 * and every read forces a synchronous layout. The width comes from
 * `max-content` capped at a fixed 420px, so it does not depend on the canvas or
 * the zoom, only on what is drawn inside the box.
 */
const MEASURED_LIMIT = 2000;
const measuredSize = new Map<string, { w: number; h: number }>();

function measuredKey(node: OutlineNode, el: HTMLElement): string {
    // The drawn box decides the size, not the source text: the same line is
    // shorter while masked and longer once the answer is shown.
    return `${node.depth}\u0000${el.className.replace(' is-selected', '')}\u0000${el.textContent ?? ''}`;
}

interface Box {
    node: OutlineNode;
    el: HTMLElement;
    w: number;
    h: number;
    x: number;
    y: number;
}

interface NodeEntry {
    el: HTMLElement;
    /** Everything the element was drawn from: rebuild when any of it changes. */
    key: string;
    /** The node this element's listeners call back with - the latest render wins. */
    node: OutlineNode;
    /** The mask in the node that centring targets, if it has one. */
    masked: HTMLElement | null;
    /** Whether the asynchronous Markdown pass has run for this element. */
    settled: boolean;
}

/** The view controls of the render that is on screen right now. */
interface HostView {
    focusOn(el: HTMLElement): void;
    centerOnQuestion(attempt?: number): void;
}

/**
 * One host's rendered nodes, kept between repaints.
 *
 * Listeners are bound once, when a node is drawn, so everything they read has
 * to stay current here: the node (the outline is parsed again on every render),
 * the callbacks, and the canvas the editor must be created in.
 */
interface HostState {
    entries: Map<string, NodeEntry>;
    /** The drawing rules the entries were made under; a different set rebuilds. */
    affinity: string;
    /** The root elements are drawn into - a new one on every render. */
    canvas: HTMLElement | null;
    /** Latest render options; reused listeners look their callbacks up here. */
    options: MapRenderOptions;
    /** Latest view controls; a reused node must move the map that is on screen. */
    view: HostView | null;
    /** Host-level listeners of the previous render, dropped by the next one. */
    abort: AbortController | null;
}

const mapHosts = new WeakMap<HTMLElement, HostState>();

/**
 * Everything besides the source line that decides how a node is drawn.
 *
 * The mask classes, the split of the text into pieces and the listeners all
 * come from these options, so a render with a different set cannot reuse the
 * previous elements even when their text is unchanged.
 */
function maskAffinity(options: MapRenderOptions): string {
    return [
        [...options.maskGroups].sort((a, b) => a - b).join(','),
        options.askedGroup ?? '',
        [...(options.highlightGroups ?? [])].sort((a, b) => a - b).join(','),
        options.maskSubtree ? '1' : '0',
        options.onMaskClick ? '1' : '0',
        options.onNodeClick || options.onNodeFocus || options.onNodeEdit ? '1' : '0',
        // Rendered Markdown and the plain fallback differ in both width and
        // text, so they are not interchangeable.
        options.app && options.sourcePath ? options.sourcePath : '',
    ].join('\u0000');
}

export async function renderMindmap(
    host: HTMLElement,
    root: OutlineNode,
    options: MapRenderOptions,
): Promise<MapHandle> {
    const state: HostState = mapHosts.get(host) ?? {
        entries: new Map(),
        affinity: '',
        canvas: null,
        options,
        view: null,
        abort: null,
    };
    mapHosts.set(host, state);
    state.options = options;
    const affinity = maskAffinity(options);
    // A mask toggle, a different callback or a different set of mask groups
    // changes what a node holds: those renders build the elements again.
    const reuse = state.affinity === affinity;
    state.affinity = affinity;
    // The previous render's pan and zoom listeners still hold its view; a new
    // render replaces them instead of stacking another set on the same host.
    state.abort?.abort();
    const abort = new AbortController();
    state.abort = abort;

    host.empty();
    host.addClass('fakecard-map');

    const canvas = host.createDiv({ cls: 'fakecard-map-canvas' });
    state.canvas = canvas;
    // Nodes are measured in place, before they are positioned. Their width comes
    // from `width: max-content` in the stylesheet (capped by `max-width`), not
    // from the canvas - an absolutely positioned canvas has no width of its own,
    // and depending on it collapsed every node to one character per line.
    const linkLayer = canvas.createSvg('svg', { cls: 'fakecard-map-links' });

    const boxes = new Map<OutlineNode, Box>();
    const drawn: NodeEntry[] = [];
    const nextEntries = new Map<string, NodeEntry>();
    const pendingMarkdown: NodeEntry[] = [];
    let firstMasked: HTMLElement | null = null;

    /**
     * Draw a node from scratch. Reused elements skip this entirely: their spans,
     * classes and listeners are the ones the previous render made.
     *
     * A node wrapped whole in a hole is just one piece of masked text: it draws
     * the same bracketed cloze mask as a partial hole, with no separate
     * question-mark card.
     */
    const drawNode = (entry: NodeEntry, node: OutlineNode): void => {
        const el = entry.el;
        if (node.depth === 0) el.addClass('is-root');
        for (const piece of splitNodeText(node.text, options.maskGroups)) {
            // One span per raw piece, carrying its offsets: that is what
            // turns a selection in the rendered node back into text.
            const span = el.createSpan();
            span.dataset.from = String(piece.from);
            span.dataset.to = String(piece.to);
            if (piece.group !== undefined) span.dataset.clozeGroup = String(piece.group);
            if (piece.masked) {
                // The answer must not be readable through the mask, and
                // the hole must occupy the same kind of line box as the
                // words it replaces. A fixed `[___]` reflowed the node,
                // and an inline-block of a set height made the line
                // taller (blank space above and below); plain spaces
                // keep the exact metrics of the surrounding text.
                span.addClass('fakecard-map-hole');
                if (options.askedGroup !== undefined && piece.group !== options.askedGroup) {
                    span.addClass('is-other');
                }
                // Text inside the hole, not an empty box: a box with
                // padding and no content has no reliable metrics, and
                // this also matches what a cloze mask looks like.
                if (piece.hint) span.addClass('has-hint');
                span.setText(piece.hint ? `[${piece.hint}]` : '[___]');
                if (options.onMaskClick) {
                    span.addClass('is-editable');
                    // The entry, not this node: a repaint parses the
                    // outline again and the mask must open the line as
                    // it reads now.
                    span.addEventListener('click', (event) => {
                        event.stopPropagation();
                        state.options.onMaskClick?.(entry.node, span);
                    });
                }
                entry.masked ??= span;
                continue;
            }
            // The words that were hidden are marked as the answer once
            // revealed - the same green a cloze card gives its holes.
            if (piece.group !== undefined && options.highlightGroups?.has(piece.group)) {
                span.addClass('fakecard-map-answer');
            }
            // Fallback drawing first, so the node is never blank while
            // Obsidian's renderer is still working on it.
            span.dataset.raw = piece.text;
            renderInlineMd(span, piece.text);
        }
        if (options.onNodeClick || options.onNodeFocus || options.onNodeEdit) {
            el.addClass('is-clickable');
            el.addEventListener('mousedown', (event) => {
                event.stopPropagation();
                // One node at a time reads as selected; the panel uses it to
                // know which node a toolbar action applies to.
                const selected = state.canvas?.querySelectorAll('.is-selected') ?? [];
                for (let index = 0; index < selected.length; index++) {
                    (selected[index] as HTMLElement).removeClass('is-selected');
                }
                el.addClass('is-selected');
                state.options.onNodeFocus?.(entry.node, el);
            });
            el.addEventListener('click', (event) => {
                event.stopPropagation();
                state.options.onNodeClick?.(entry.node);
            });
        }
        if (options.onNodeEdit) {
            el.addEventListener('dblclick', (event) => {
                event.preventDefault();
                event.stopPropagation();
                // Editing is a focus mode: bring the node to the middle at
                // 100% first, so the box is readable whatever the zoom was.
                // The view is looked up live: this listener outlives the render.
                state.view?.focusOn(el);
                const layer = state.canvas;
                if (!layer) return;
                const input = layer.createEl('textarea', { cls: 'fakecard-map-editor' });
                input.value = entry.node.text;
                input.setCssStyles({
                    left: `${Number.parseFloat(el.style.left || '0')}px`,
                    top: `${Number.parseFloat(el.style.top || '0') - 2}px`,
                    width: `${Math.max(260, el.offsetWidth + 80)}px`,
                });
                const grow = (): void => {
                    // Measure with the class that resets the height, then
                    // give the measured height back as a real value.
                    input.addClass('is-measuring');
                    const height = input.scrollHeight;
                    input.removeClass('is-measuring');
                    input.setCssProps({ height: `${Math.min(360, height + 2)}px` });
                };
                input.addEventListener('input', grow);
                grow();
                input.focus();
                input.setSelectionRange(input.value.length, input.value.length);

                let closed = false;
                // Clicking anywhere else has to end the edit. A blur handler
                // is not enough: the map's mousedown calls preventDefault to
                // start a drag, which keeps focus where it was.
                const onDocumentDown = (down: MouseEvent): void => {
                    const target = down.target as Node | null;
                    if (target?.instanceOf(Node) && input.contains(target)) return;
                    finish(true);
                };
                const finish = (save: boolean): void => {
                    if (closed) return;
                    closed = true;
                    activeDocument.removeEventListener('mousedown', onDocumentDown, true);
                    const next = input.value.trim();
                    input.remove();
                    if (save && next && next !== entry.node.text) state.options.onNodeEdit?.(entry.node, next);
                };
                activeDocument.addEventListener('mousedown', onDocumentDown, true);
                input.addEventListener('keydown', (key) => {
                    // Enter must not reach the modal: its primary button would
                    // take it as "save and close".
                    key.stopPropagation();
                    if (key.key === 'Escape') {
                        key.preventDefault();
                        finish(false);
                    } else if (key.key === 'Enter' && !key.shiftKey) {
                        key.preventDefault();
                        finish(true);
                    }
                });
                input.addEventListener('click', (event) => event.stopPropagation());
                input.addEventListener('blur', () => finish(true));
            });
        }
    };

    const build = (node: OutlineNode): void => {
        const whole = node.wholeHole !== undefined && options.maskGroups.has(node.wholeHole);
        // Hiding the branch only makes sense when nothing below it is asked: if
        // a child carries its own hole, that child is another card's question and
        // must stay on screen.
        const hideChildren = whole && options.maskSubtree && !subtreeHasHoles(node);
        if (node.text.trim()) {
            // The source line, not the drawn box: the drawn box follows from the
            // line and the affinity checked above.
            const key = `${node.depth}\u0000${node.wholeHole ?? ''}\u0000${node.text}`;
            const prev = reuse ? state.entries.get(node.id) : undefined;
            let entry: NodeEntry;
            if (prev && prev.key === key) {
                entry = prev;
                // The outline is parsed again on every render: the listeners
                // keep the entry so they always see the line as it reads now.
                entry.node = node;
                if (entry.el.parentElement !== canvas) canvas.appendChild(entry.el);
            } else {
                entry = {
                    el: canvas.createDiv({ cls: 'fakecard-map-node' }),
                    key,
                    node,
                    masked: null,
                    settled: false,
                };
                drawNode(entry, node);
            }
            nextEntries.set(node.id, entry);
            if (options.app && options.sourcePath && !entry.settled) pendingMarkdown.push(entry);
            firstMasked ??= entry.masked;
            drawn.push(entry);
        }
        // The branch is the answer: nothing below it is drawn on the question
        // side - unless a child is asked by another card.
        if (hideChildren) return;
        for (const child of node.children) build(child);
    };
    build(root);
    // Whatever was not built this time is off screen: it stays behind in the
    // detached canvas and is collected with it.
    state.entries = nextEntries;

    // Node text is rendered by Obsidian itself when a vault path is available,
    // so a node can hold anything a note can. It is async, which is why the map
    // measures only after every node has settled.
    //
    // A repaint usually changes one line; the rendered HTML for a piece of text
    // is reused, so only the edited line pays for MarkdownRenderer. Reused nodes
    // are skipped outright - their spans already hold what was rendered for the
    // same line. The cache is bounded because the panel is not.
    if (options.app && options.sourcePath) {
        // The canvas has no `.markdown-rendered` class, so Obsidian's own link
        // click handler does not reach rendered node links; bind the same
        // delegated handler the card body and study notes use. Hover preview
        // already works through Obsidian's global hover-linkifier.
        bindInternalLinks(options.app, host, options.sourcePath);
        const component = new Component();
        await Promise.all(pendingMarkdown.map(async (entry) => {
            const spans = entry.el.querySelectorAll<HTMLElement>('[data-raw]');
            for (let index = 0; index < spans.length; index++) {
                const span = spans[index];
                const raw = span.dataset.raw ?? '';
                if (!raw) continue;
                const key = `${options.sourcePath}\u0000${raw}`;
                const cached = renderedText.get(key);
                if (cached !== undefined) {
                    // The span already holds the synchronous fallback; the
                    // cached children replace it, not append to it.
                    span.empty();
                    for (const child of cached) span.appendChild(child.cloneNode(true));
                    continue;
                }
                span.empty();
                await MarkdownRenderer.render(options.app!, raw, span, options.sourcePath!, component);
                // The renderer puts a single paragraph inside a <p>, which turns
                // every text run into a block: the hole between two runs then
                // sits alone on its line. One paragraph means one line of text
                // here, so its contents are lifted into the span itself.
                const paragraph = span.firstElementChild;
                if (span.children.length === 1 && paragraph?.tagName === 'P') {
                    while (paragraph.firstChild) span.insertBefore(paragraph.firstChild, paragraph);
                    paragraph.remove();
                }
                if (renderedText.size >= RENDERED_TEXT_LIMIT) {
                    for (const oldest of renderedText.keys()) {
                        renderedText.delete(oldest);
                        break;
                    }
                }
                renderedText.set(key, Array.from(span.childNodes, (child) => child.cloneNode(true)));
            }
            entry.settled = true;
        }));
        // The renderer's children are done; releasing them here keeps embedded
        // notes from holding listeners for the life of the view.
        component.unload();
    }

    // Sizes are known only now. A box whose text and visible masks did not
    // change keeps its last size: reading a rect after the DOM was written is
    // what forces a synchronous layout, and a repaint usually touches one node.
    const misses: Array<{ entry: NodeEntry; key: string }> = [];
    for (const entry of drawn) {
        const key = measuredKey(entry.node, entry.el);
        const cached = measuredSize.get(key);
        if (cached) {
            boxes.set(entry.node, { node: entry.node, el: entry.el, w: cached.w, h: cached.h, x: 0, y: 0 });
        } else {
            misses.push({ entry, key });
        }
    }
    // One batch of reads, so the browser lays out once instead of per box. The
    // canvas is new and carries no transform yet, so these are natural sizes.
    for (const miss of misses) {
        const rect = miss.entry.el.getBoundingClientRect();
        const { node, el } = miss.entry;
        boxes.set(node, { node, el, w: rect.width, h: rect.height, x: 0, y: 0 });
        measuredSize.set(miss.key, { w: rect.width, h: rect.height });
    }
    if (measuredSize.size > MEASURED_LIMIT) {
        for (const oldest of measuredSize.keys()) {
            measuredSize.delete(oldest);
            if (measuredSize.size <= MEASURED_LIMIT) break;
        }
    }

    interface FrameRect {
        x: number;
        y: number;
        w: number;
        h: number;
        hue?: number;
    }
    interface Placed {
        width: number;
        height: number;
        apply: (ox: number, oy: number, hue?: number) => void;
    }
    interface FrameLink {
        x1: number;
        y1: number;
        x2: number;
        y2: number;
        hue?: number;
    }
    interface NodeLink {
        parent: OutlineNode;
        child: OutlineNode;
        hue?: number;
    }
    /** Six well-separated, translucent hues to pair frame items with sub-blocks. */
    const TONES = [210, 25, 145, 285, 48, 335];
    const toneBg = (hue: number): string => `hsla(${hue}, 75%, 48%, 0.14)`;
    const toneFrameBg = (hue: number): string => `hsla(${hue}, 75%, 48%, 0.07)`;
    const toneBorder = (hue: number): string => `hsla(${hue}, 70%, 42%, 0.55)`;
    const toneStroke = (hue: number): string => `hsla(${hue}, 70%, 42%, 0.72)`;

    const frames: FrameRect[] = [];
    const frameLinks: FrameLink[] = [];
    const links: NodeLink[] = [];
    const sumHeight = (items: Placed[]): number =>
        items.reduce((total, item) => total + item.height, 0) + GAP_Y * Math.max(0, items.length - 1);
    const maxWidth = (items: Placed[]): number =>
        items.reduce((widest, item) => Math.max(widest, item.width), 0);
    const placeBox = (box: Box | undefined, x: number, y: number, hue?: number): void => {
        if (!box) return;
        box.x = x;
        box.y = y;
        const style: Record<string, string> = { left: `${x}px`, top: `${y}px` };
        if (hue !== undefined) {
            style.backgroundColor = toneBg(hue);
            style.borderColor = toneBorder(hue);
        }
        box.el.setCssStyles(style);
    };
    const visibleChildren = (node: OutlineNode): Box[] =>
        node.children
            .map((child) => boxes.get(child))
            .filter((entry): entry is Box => entry !== undefined);

    // One level = one block. <=5 children grow as a normal right tree; >5
    // children become a compact frame of 3 items per column. A framed item's
    // own sub-block sits to the RIGHT of the frame and is paired with it by a
    // pale translucent tone; NO links are ever drawn inside a frame.
    const measureNode = (node: OutlineNode, hue?: number): Placed => {
        const box = boxes.get(node);
        const kids = visibleChildren(node);
        const ownW = box?.w ?? 0;
        const ownH = box?.h ?? 0;
        const childX = ownW + GAP_X;
        const block = measureChildren(kids, node, hue);
        const totalH = Math.max(ownH, block.height);
        return {
            width: childX + block.width,
            height: totalH,
            apply: (ox, oy, outerHue) => {
                placeBox(box, ox, oy + (totalH - ownH) / 2, hue);
                block.apply(ox + childX, oy, outerHue);
            },
        };
    };

    /** Layout of `children`, connected to `owner`'s box only when outside a frame. */
    function measureChildren(children: Box[], owner?: OutlineNode, hue?: number): Placed {
        if (children.length === 0) return { width: 0, height: 0, apply: () => undefined };
        if (children.length <= FRAME_THRESHOLD) {
            const items = children.map((entry) => measureNode(entry.node, hue));
            const stackH = sumHeight(items);
            return {
                width: maxWidth(items),
                height: stackH,
                apply: (ox, oy, outerHue) => {
                    if (owner) for (const child of children) links.push({ parent: owner, child: child.node, hue });
                    let y = oy;
                    for (const item of items) {
                        item.apply(ox, y, outerHue);
                        y += item.height + GAP_Y;
                    }
                },
            };
        }

        // Frame grid: 3 items per column, column-major outline order.
        const colCount = Math.ceil(children.length / FRAME_ITEMS_PER_COLUMN);
        const rowCount = Math.min(FRAME_ITEMS_PER_COLUMN, children.length);
        const colWidths = Array.from({ length: colCount }, (_, col) =>
            Math.max(...children.slice(col * FRAME_ITEMS_PER_COLUMN, (col + 1) * FRAME_ITEMS_PER_COLUMN)
                .map((entry) => entry.w)));
        const rowHeights = Array.from({ length: rowCount }, (_, row) =>
            Math.max(...children.filter((_, i) => i % FRAME_ITEMS_PER_COLUMN === row)
                .map((entry) => entry.h)));
        const frameW = colWidths.reduce((sum, w) => sum + w, 0)
            + FRAME_COL_GAP * (colCount - 1) + FRAME_PAD * 2;
        const frameH = rowHeights.reduce((sum, h) => sum + h, 0)
            + FRAME_ROW_GAP * (rowCount - 1) + FRAME_PAD * 2;

        // A framed item with children gets its own tone and a separate block to
        // the right of the frame; the link starts at the FRAME's edge, so the
        // frame interior stays free of lines.
        const subBlocks = children
            .map((entry) => ({ child: entry, kids: visibleChildren(entry.node) }))
            .filter((entry) => entry.kids.length > 0)
            .map((entry, i) => ({
                ...entry,
                subHue: TONES[i % TONES.length],
                block: measureChildren(entry.kids, undefined, TONES[i % TONES.length]),
            }));
        const subX = frameW + SUB_GAP_X;
        const subW = maxWidth(subBlocks.map((entry) => entry.block));
        const subH = sumHeight(subBlocks.map((entry) => entry.block));
        const totalH = Math.max(frameH, subH);
        return {
            width: Math.max(frameW, subX + subW),
            height: totalH,
            apply: (ox, oy) => {
                // Centre the frame on its own sub-blocks instead of pinning it
                // to the top; the parent's entry line then lands level with it.
                const frameY = oy + (totalH - frameH) / 2;
                frames.push({ x: ox, y: frameY, w: frameW, h: frameH, hue });
                if (owner) {
                    const ownerBox = boxes.get(owner);
                    if (ownerBox) frameLinks.push({
                        x1: ownerBox.x + ownerBox.w,
                        y1: ownerBox.y + ownerBox.h / 2,
                        x2: ox,
                        y2: frameY + frameH / 2,
                        hue,
                    });
                }
                const toned = new Map(subBlocks.map((entry) => [entry.child, entry.subHue]));
                children.forEach((child, i) => {
                    const col = Math.floor(i / FRAME_ITEMS_PER_COLUMN);
                    const row = i % FRAME_ITEMS_PER_COLUMN;
                    const colX = ox + FRAME_PAD + colWidths.slice(0, col).reduce((s, w) => s + w, 0)
                        + FRAME_COL_GAP * col;
                    const rowY = frameY + FRAME_PAD + rowHeights.slice(0, row).reduce((s, h) => s + h, 0)
                        + FRAME_ROW_GAP * row;
                    placeBox(child, colX + (colWidths[col] - child.w) / 2, rowY, toned.get(child));
                });
                let y = oy;
                const gap = subBlocks.length > 1
                    ? (totalH - subH) / (subBlocks.length - 1)
                    : 0;
                for (const entry of subBlocks) {
                    const frameBefore = frames.length;
                    if (entry.block.width > 0) entry.block.apply(ox + subX, y, entry.subHue);
                    const subFrame = frames.length > frameBefore ? frames[frameBefore] : undefined;
                    const firstBox = boxes.get(entry.kids[0].node);
                    const targetX = subFrame ? subFrame.x : firstBox?.x ?? ox + subX;
                    const targetY = subFrame
                        ? subFrame.y + subFrame.h / 2
                        : (firstBox?.y ?? y) + (firstBox?.h ?? 0) / 2;
                    // Start on the frame's actual right border, clamped inside
                    // its height, then curve to the matching sub-block.
                    const y1 = Math.min(frameY + frameH - 12, Math.max(frameY + 12, targetY));
                    frameLinks.push({
                        x1: ox + frameW,
                        y1,
                        x2: targetX,
                        y2: targetY,
                        hue: entry.subHue,
                    });
                    y += entry.block.height + gap;
                }
            },
        };
    }
    const rootPlaced = measureNode(root);
    rootPlaced.apply(0, 0);

    // Outward fans can reach above the root's band; bring everything into
    // positive coordinates before drawing frames, links and the canvas size.
    const minY = Math.min(0, ...[...boxes.values()].map((box) => box.y), ...frames.map((frame) => frame.y));
    if (minY < 0) {
        const shift = -minY;
        for (const box of boxes.values()) {
            box.y += shift;
            box.el.setCssStyles({ left: `${box.x}px`, top: `${box.y}px` });
        }
        for (const frame of frames) frame.y += shift;
        for (const link of frameLinks) { link.y1 += shift; link.y2 += shift; }
    }

    // Frames sit behind the links and nodes so lines leaving a node's own box
    // stay visible as they cross the frame border.
    const frameLayer = canvas.createDiv({ cls: 'fakecard-map-groups' });
    linkLayer.before(frameLayer);
    for (const frame of frames) {
        const style: Record<string, string> = {
            left: `${frame.x}px`,
            top: `${frame.y}px`,
            width: `${frame.w}px`,
            height: `${frame.h}px`,
        };
        if (frame.hue !== undefined) {
            style.backgroundColor = toneFrameBg(frame.hue);
            style.borderColor = toneBorder(frame.hue);
        }
        frameLayer.createDiv({ cls: 'fakecard-map-group' }).setCssStyles(style);
    }
    for (const link of frameLinks) {
        const frameLink = linkLayer.createSvg('path', { cls: 'fakecard-map-link' });
        frameLink.addClass('fakecard-map-frame-link');
        // Line colour follows the tinted source node/frame on the left; an
        // untinted source (such as the root node) keeps the default dark line.
        if (link.hue !== undefined) frameLink.setCssStyles({ stroke: toneStroke(link.hue) });
        const mid = (link.x1 + link.x2) / 2;
        frameLink.setAttribute('d', link.y1 === link.y2
            ? `M ${link.x1} ${link.y1} L ${link.x2} ${link.y2}`
            : `M ${link.x1} ${link.y1} C ${mid} ${link.y1}, ${mid} ${link.y2}, ${link.x2} ${link.y2}`);
    }
    for (const { parent, child, hue } of links) {
        const from = boxes.get(parent);
        const target = boxes.get(child);
        if (!from || !target) continue;
        const x1 = from.x + from.w;
        const y1 = from.y + from.h / 2;
        const x2 = target.x;
        const y2 = target.y + target.h / 2;
        const mid = (x1 + x2) / 2;
        const path = linkLayer.createSvg('path', { cls: 'fakecard-map-link' });
        if (hue !== undefined) path.setCssStyles({ stroke: toneStroke(hue) });
        path.setAttribute('d', `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`);
    }

    const maxX = Math.max(rootPlaced.width,
        ...[...boxes.values()].map((box) => box.x + box.w),
        ...frames.map((frame) => frame.x + frame.w));
    const maxY = Math.max(rootPlaced.height,
        ...[...boxes.values()].map((box) => box.y + box.h),
        ...frames.map((frame) => frame.y + frame.h));
    linkLayer.setAttribute('width', String(maxX + 80));
    linkLayer.setAttribute('height', String(maxY + 80));
    // Now that the tree is placed, the canvas can take its real size.
    canvas.setCssStyles({ width: `${maxX + 80}px`, height: `${maxY + 80}px` });

    // The node and exact hole text the view centres on. The hole's measured
    // box is resolved lazily because its inline geometry is only readable
    // once the map is in the document.
    const targetBox = (options.focusNodeId
        ? [...boxes.entries()].find(([node]) => node.id === options.focusNodeId)?.[1]
        : undefined)
        ?? [...boxes.values()].find((box) =>
            box.el === firstMasked?.closest<HTMLElement>('.fakecard-map-node'))
        ?? boxes.get(root);
    let focusPoint: { x: number; y: number } | null = null;
    let focusPointResolved = false;
    const getFocusPoint = (): { x: number; y: number } | null => {
        if (focusPointResolved) return focusPoint;
        if (!targetBox) return null;
        const hostRect = host.getBoundingClientRect();
        const nodeRect = targetBox.el.getBoundingClientRect();
        if (hostRect.width === 0 || (nodeRect.width === 0 && nodeRect.height === 0)) return null;

        let center: { x: number; y: number } | null = null;
        if (options.askedGroup !== undefined) {
            const spans = Array.from(targetBox.el.querySelectorAll<HTMLElement>(
                `[data-cloze-group="${options.askedGroup}"]`,
            )).filter((span) => span.classList.contains('fakecard-map-hole')
                || span.classList.contains('fakecard-map-answer'));
            const scaleNow = targetBox.w > 0 && nodeRect.width > 0
                ? nodeRect.width / targetBox.w
                : 1;
            let left = Infinity;
            let top = Infinity;
            let right = -Infinity;
            let bottom = -Infinity;
            for (const span of spans) {
                const rect = span.getBoundingClientRect();
                if (rect.width === 0 && rect.height === 0) continue;
                left = Math.min(left, targetBox.x + (rect.left - nodeRect.left) / scaleNow);
                right = Math.max(right, targetBox.x + (rect.right - nodeRect.left) / scaleNow);
                top = Math.min(top, targetBox.y + (rect.top - nodeRect.top) / scaleNow);
                bottom = Math.max(bottom, targetBox.y + (rect.bottom - nodeRect.top) / scaleNow);
            }
            if (Number.isFinite(left) && Number.isFinite(top)) {
                center = { x: (left + right) / 2, y: (top + bottom) / 2 };
            }
        }
        focusPoint = center ?? {
            x: targetBox.x + targetBox.w / 2,
            y: targetBox.y + targetBox.h / 2,
        };
        focusPointResolved = true;
        return focusPoint;
    };

    let scale = 1;
    let tx = 0;
    let ty = 0;
    const currentView = (): MapViewState => {
        const view: MapViewState = { scale, tx, ty };
        const point = getFocusPoint();
        if (point) {
            const width = host.clientWidth;
            const height = host.clientHeight;
            view.anchorX = point.x * scale + tx - width / 2;
            view.anchorY = point.y * scale + ty - height / 2;
        }
        return view;
    };
    const apply = (): void => {
        canvas.setCssStyles({ transform: `translate(${tx}px, ${ty}px) scale(${scale})` });
        // Kept on the element, which survives a repaint: the panel restores it so
        // editing a word does not throw the map back to its default position.
        host.dataset.view = `${scale},${tx},${ty}`;
        options.onViewChange?.(currentView());
    };

    // A repaint replaces every node, but the previous render's settle timers
    // are still pending. They must not touch this render's view: that is how a
    // correct centre got overwritten by a measurement taken before layout.
    const renderId = String((Number(host.dataset.renderId) || 0) + 1);
    host.dataset.renderId = renderId;
    const alive = (): boolean => host.dataset.renderId === renderId;

    const fit = (): void => {
        const rect = host.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        if (maxX === 0 && maxY === 0) return;
        const next = Math.min((rect.width - 40) / (maxX || 1), (rect.height - 40) / (maxY || 1), 1);
        scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
        tx = (rect.width - maxX * scale) / 2;
        ty = (rect.height - maxY * scale) / 2;
        apply();
    };

    /**
     * Centre one node at the given scale - the only centring code there is.
     *
     * The node can still have no width when the first settle runs (markdown is
     * rendered asynchronously), and a measurement of zero parks the map half a
     * pane to the right. Retry on the next frames until it has a size; a later
     * render cancels the retry through `alive`.
     */
    const centerOn = (el: HTMLElement, nextScale: number, attempt = 0): void => {
        if (!alive()) return;
        const rect = host.getBoundingClientRect();
        if ((rect.width === 0 || el.offsetWidth === 0) && attempt < 20) {
            window.setTimeout(() => centerOn(el, nextScale, attempt + 1), 50);
            return;
        }
        // A node from a render that has already been replaced must not apply.
        if (!el.isConnected) return;
        const left = Number.parseFloat(el.style.left || '0');
        const top = Number.parseFloat(el.style.top || '0');
        scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScale));
        tx = rect.width / 2 - (left + el.offsetWidth / 2) * scale;
        ty = rect.height / 2 - (top + el.offsetHeight / 2) * scale;
        apply();
    };

    /** The scale at which the whole map fits, never above 100%. */
    const fitScale = (): number => {
        const rect = host.getBoundingClientRect();
        const next = Math.min((rect.width - 40) / (maxX || 1), (rect.height - 40) / (maxY || 1), 1);
        return Math.max(MIN_SCALE, next);
    };

    /** Editing wants the node at 100%: the view a text box needs. */
    const focusOn = (el: HTMLElement): void => centerOn(el, 1);

    const centerOnQuestion = (attempt = 0): void => {
        if (!alive()) return;
        const rect = host.getBoundingClientRect();
        const point = getFocusPoint();
        // Wait for layout when the host or target node has no size yet. A
        // measurement of zero would park the map half a pane to the right.
        if (rect.width === 0 || !point || !targetBox || targetBox.el.offsetWidth === 0) {
            if (attempt < 20) {
                window.setTimeout(() => centerOnQuestion(attempt + 1), 50);
                return;
            }
            if (!point) {
                fit();
                return;
            }
        }
        scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, fitScale()));
        tx = rect.width / 2 - point.x * scale;
        ty = rect.height / 2 - point.y * scale;
        apply();
    };

    // Node listeners outlive the render that bound them; they must reach the
    // view of the canvas that is on screen now.
    state.view = { focusOn, centerOnQuestion };

    let dragging = false;
    let dragMoved = false;
    let lastX = 0;
    let lastY = 0;
    host.addEventListener('mousedown', (event) => {
        if (event.button !== 0) return;
        // Typing into the inline editor is not a drag: preventDefault here would
        // stop the caret from being placed at the click.
        const target = event.target;
        if (target instanceof HTMLElement && target.closest('.fakecard-map-editor')) return;
        // A press on a node is a press on text: let the browser start a text
        // selection there instead of panning. The bare canvas still pans.
        if (target instanceof HTMLElement && target.closest('.fakecard-map-node')) return;
        dragging = true;
        dragMoved = false;
        lastX = event.clientX;
        lastY = event.clientY;
        host.addClass('is-panning');
        event.preventDefault();
    }, { signal: abort.signal });
    host.addEventListener('mousemove', (event) => {
        if (!dragging) return;
        const dx = event.clientX - lastX;
        const dy = event.clientY - lastY;
        if (dx === 0 && dy === 0) return;
        dragMoved = true;
        tx += dx;
        ty += dy;
        lastX = event.clientX;
        lastY = event.clientY;
        apply();
    }, { signal: abort.signal });
    const endDrag = (): void => {
        if (!dragging) return;
        dragging = false;
        host.removeClass('is-panning');
        if (dragMoved) {
            dragMoved = false;
            options.onUserViewChange?.(currentView());
        }
    };
    host.addEventListener('mouseup', endDrag, { signal: abort.signal });
    host.addEventListener('mouseleave', endDrag, { signal: abort.signal });

    host.addEventListener('wheel', (event) => {
        if (event.ctrlKey || event.metaKey) {
            event.preventDefault();
            const factor = event.deltaY < 0 ? 1.1 : 0.9;
            const rect = host.getBoundingClientRect();
            const px = event.clientX - rect.left;
            const py = event.clientY - rect.top;
            const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * factor));
            tx = px - ((px - tx) / scale) * next;
            ty = py - ((py - ty) / scale) * next;
            scale = next;
            apply();
            options.onUserViewChange?.(currentView());
            return;
        }
        // A map is bigger than the frame: the wheel moves it, like the canvas of
        // any map editor. At the edge of the map the wheel is left alone, so the
        // panel around it scrolls instead - otherwise the bottom of the dialog
        // (deck, tags, the save button) could never be reached from the map.
        const rect = host.getBoundingClientRect();
        const shift = event.shiftKey;
        const panX = shift ? event.deltaY : event.deltaX;
        const panY = shift ? 0 : event.deltaY;
        const canPanY = panY !== 0
            && (panY > 0
                ? ty + maxY * scale > rect.height + 1
                : ty < -1);
        const canPanX = panX !== 0
            && (panX > 0
                ? tx + maxX * scale > rect.width + 1
                : tx < -1);
        if (!canPanX && !canPanY) return;
        event.preventDefault();
        if (canPanY) ty -= panY;
        if (canPanX) tx -= panX;
        apply();
        options.onUserViewChange?.(currentView());
    }, { passive: false, signal: abort.signal });

    host.addEventListener('dblclick', (event) => {
        event.preventDefault();
        // Double-click is the explicit "reset to default": forget the saved
        // layout so later reviews auto-centre again instead of resurrecting
        // the old zoom.
        options.onUserViewChange?.(null);
        centerOnQuestion();
    }, { signal: abort.signal });

    const parseSavedView = (raw: string | undefined): MapViewState | null => {
        if (!raw) return null;
        const [nextScale, nextX, nextY] = raw.split(',').map(Number);
        if (![nextScale, nextX, nextY].every((value) => Number.isFinite(value))) return null;
        return { scale: nextScale, tx: nextX, ty: nextY };
    };
    // First paint: review centres the question; subsequent renders of the
    // same card restore the user's pan/zoom (or a panel's saved view). A
    // repaint must never throw away a zoom the user just chose.
    let restoredFromOption = false;
    const settle = (): void => {
        if (!alive()) return;
        const rect = host.getBoundingClientRect();
        if (rect.width === 0) return;
        let saved: MapViewState | null = null;
        if (!options.forceCenter) {
            if (options.restoreView && !restoredFromOption) {
                saved = options.restoreView;
                restoredFromOption = true;
            } else if (options.autoCenter === false) {
                saved = parseSavedView(host.dataset.view);
            } else if (host.dataset.view) {
                // A later settle must keep whatever scale/pan the first pass
                // (or a user gesture during that frame) established.
                saved = parseSavedView(host.dataset.view);
            }
        }
        if (saved) {
            const rawScale = Number(saved.scale);
            if (Number.isFinite(rawScale)) {
                const nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, rawScale));
                let nextX = Number(saved.tx);
                let nextY = Number(saved.ty);
                if (Number.isFinite(saved.anchorX) && Number.isFinite(saved.anchorY)) {
                    const point = getFocusPoint();
                    if (point) {
                        nextX = (saved.anchorX as number) + rect.width / 2 - point.x * nextScale;
                        nextY = (saved.anchorY as number) + rect.height / 2 - point.y * nextScale;
                    }
                }
                if (Number.isFinite(nextX) && Number.isFinite(nextY)) {
                    scale = nextScale;
                    tx = nextX;
                    ty = nextY;
                    apply();
                    return;
                }
            }
        }
        // First paint of a panel is still centred: the map has to start
        // somewhere sensible before the user takes over.
        centerOnQuestion();
    };
    // Settle synchronously before the browser paints this frame: the nodes are
    // already placed, and waiting for a zero-delay timer let the un-centred
    // canvas flash for one frame when a card was revealed or a map repainted.
    settle();
    window.setTimeout(settle, 60);

    return {
        centerOnQuestion,
        fit,
        zoomBy: (factor: number) => {
            scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * factor));
            apply();
            options.onUserViewChange?.(currentView());
        },
    };
}
