import { App, Component, MarkdownRenderer } from 'obsidian';

import type { CardRecord } from './card';
import { clozeGroups, renderClozeHtml } from './cloze';
import { attachImageZoom, buildImageFigure, makeImageZoomable, type ImageZoomOptions } from './imageFigure';
import { attachIndentFolds } from './indentFolds';
import { bindInternalLinks, stripVirtualLinkHrefs } from './internalLinks';
import { renderMindmap, type MapViewState } from './mapView';
import { findQuestionNode, outlineGroups, parseOutline } from './outline';
import type FakeCardPlugin from '../main';

/**
 * The card body itself: Q&A/cloze text, a mind map, or an occlusion picture.
 *
 * Kept out of ReviewView so the view is about the session (queue, clock,
 * rating) and this file is about what a card looks like. The view passes its
 * own Component in because MarkdownRenderer unloads embeds with it.
 */
/**
 * Markdown treats leading spaces as continuation/code syntax and drops them
 * from the rendered paragraph. Cards made from an indented note must keep that
 * visual shape in review, so replace the leading run with non-breaking spaces
 * unless it is a nested list, a table row, a quote, or an indented code block.
 */
export function preserveLineIndent(text: string): string {
    let inFence = false;
    let previousBlank = true;
    // Active list marker indents. Inside a list item Obsidian's native list
    // nesting already supplies indentation and its guide lines, so continuation
    // lines are passed through untouched; adding our own indentation span there
    // painted a second guide next to the native one (and a flat list got a guide
    // Obsidian would never draw). Custom spans remain for plain indented text
    // outside lists, which Markdown would otherwise strip completely.
    const listStack: number[] = [];
    const columns = (value: string): number => {
        let col = 0;
        for (const ch of value) col += ch === '\t' ? 4 - (col % 4) : 1;
        return col;
    };

    return text.split('\n').map((line) => {
        const blank = line.trim().length === 0;
        const fence = /^[ \t]*(```|~~~)/.test(line);
        if (fence) {
            inFence = !inFence;
            previousBlank = false;
            listStack.length = 0;
            return line;
        }
        if (inFence) {
            previousBlank = false;
            return line;
        }
        if (blank) {
            previousBlank = true;
            return line;
        }

        const leadMatch = /^([ \t]*)/.exec(line);
        const lead = leadMatch ? leadMatch[1] : '';
        const indent = columns(lead);
        const content = line.slice(lead.length);

        const marker = /^(?:\d+[.)]|[-*+])(?:[ \t]+|$)/.exec(content);
        if (marker) {
            while (listStack.length > 0 && listStack[listStack.length - 1] > indent) {
                listStack.pop();
            }
            if (listStack.length === 0 || listStack[listStack.length - 1] < indent) {
                listStack.push(indent);
            }
            previousBlank = false;
            return line;
        }

        // A non-list line at column 0 ends the active list context. An indented
        // line is only inside a marker whose indent is strictly to its left.
        if (indent === 0) {
            listStack.length = 0;
            previousBlank = false;
            return line;
        }
        while (listStack.length > 0 && listStack[listStack.length - 1] >= indent) {
            listStack.pop();
        }
        if (listStack.length > 0) {
            previousBlank = false;
            return line;
        }

        const match = /^([ \t]+)(\S.*)$/.exec(line);
        if (match) {
            const body = match[2];
            const isStructural = /^(?:[-*+]|\d+[.)])\s+/.test(body)
                || body.startsWith('|') || body.startsWith('>');
            // Four spaces after a blank line is an indented code block; leave
            // it alone so code stays code.
            const isCode = previousBlank && indent >= 4;
            if (!isStructural && !isCode) {
                const level = Math.max(1, Math.ceil(indent / 4));
                previousBlank = false;
                // A block-level line, not just a leading gap: wrapped text
                // keeps the hanging indent instead of falling back to the left
                // edge after the first visual line. The border draws the same
                // indentation guide the source has.
                return `<span class="fakecard-indent-block" data-level="${level}" style="--fakecard-level:${level}">${body}</span>`;
            }
        }
        previousBlank = false;
        return line;
    }).join('\n');
}

/**
 * Give rendered bullets the same structure Obsidian's reading view uses:
 * `ul.has-list-bullet` plus a leading `.list-bullet` span. The app CSS then
 * draws the round bullets and the nested-list guide line; no custom indentation
 * spans are needed for plain nested lists.
 */
export function decorateObsidianLists(root: HTMLElement): void {
    for (const ul of Array.from(root.querySelectorAll('ul'))) {
        ul.classList.add('has-list-bullet');
        for (const child of Array.from(ul.children)) {
            if (!child.instanceOf(HTMLElement) || child.tagName !== 'LI') continue;
            if (child.querySelector(':scope > .list-bullet')) continue;
            child.createSpan({ cls: 'list-bullet', prepend: true });
        }
    }
}

export class ReviewCardRenderer {
    private pendingZoom: { cardId: string; zoom: number } | null = null;
    private zoomTimer: number | null = null;
    private pendingImageZoom: { cardId: string; key: string; zoom: number } | null = null;
    private imageZoomTimer: number | null = null;
    /** Last pan/zoom of the map card on screen, kept across reveal repaints. */
    private mapView: { cardId: string; view: MapViewState } | null = null;
    /** User-adjusted map layout waiting to be written to the card file. */
    private pendingMapView: { cardId: string; view: MapViewState | null } | null = null;
    private mapViewTimer: number | null = null;

    constructor(
        private app: App,
        private plugin: FakeCardPlugin,
        private component: Component,
    ) {}

    render(el: HTMLElement, card: CardRecord, revealed: boolean): Promise<void> {
        if (card.type === 'image' && card.image) {
            this.mapView = null;
            return this.renderImageBody(el, card, revealed);
        }
        if (card.type === 'map') {
            this.renderMapBody(el, card, revealed);
            return Promise.resolve();
        }
        this.mapView = null;
        // Same classes the reading view uses, so headings, lists, guides and
        // spacing look like the note the card came from.
        el.addClass('markdown-rendered');
        el.addClass('show-indentation-guide');
        return MarkdownRenderer.render(
            this.app,
            preserveLineIndent(revealed ? this.backText(card) : this.frontText(card)),
            el,
            card.source.path,
            this.component,
        ).then(() => {
            decorateObsidianLists(el);
            stripVirtualLinkHrefs(el);
            bindInternalLinks(this.app, el, card.source.path);
            attachIndentFolds(el, { key: `${card.id}:${revealed ? 'back' : 'front'}` });
            // A cloze or Q&A card can carry pictures too; they zoom the same
            // way an occlusion picture does and remember their size.
            attachImageZoom(
                el,
                el.closest<HTMLElement>('.fakecard-review-body') ?? el,
                this.imageZoomOptions(card),
            );
        });
    }

    /**
     * Render a path/differentiation note with the same Markdown pipeline as
     * the card itself. It lives inside a closed <details> on the answer side.
     */
    renderSupplementary(
        el: HTMLElement,
        card: CardRecord,
        text: string,
        foldKey = `${card.id}:notes`,
    ): void {
        el.addClass('markdown-rendered');
        el.addClass('show-indentation-guide');
        void MarkdownRenderer.render(
            this.app,
            preserveLineIndent(text),
            el,
            card.source.path,
            this.component,
        ).then(() => {
            decorateObsidianLists(el);
            stripVirtualLinkHrefs(el);
            bindInternalLinks(this.app, el, card.source.path);
            attachIndentFolds(el, { key: foldKey });
            // Pictures inside recall-path / differentiation notes zoom the same
            // way as pictures in the card body, including the saved zoom.
            attachImageZoom(
                el,
                el.closest<HTMLElement>('.fakecard-review-body') ?? el,
                this.imageZoomOptions(card),
            );
        });
    }

    /** Flush pending writes; a card can be closed before the debounce fires. */
    close(): void {
        this.mapView = null;
        if (this.zoomTimer !== null) {
            window.clearTimeout(this.zoomTimer);
            this.zoomTimer = null;
        }
        if (this.imageZoomTimer !== null) {
            window.clearTimeout(this.imageZoomTimer);
            this.imageZoomTimer = null;
        }
        if (this.mapViewTimer !== null) {
            window.clearTimeout(this.mapViewTimer);
            this.mapViewTimer = null;
        }
        this.flushPendingZooms();
        const pending = this.pendingMapView;
        this.pendingMapView = null;
        if (pending) void this.persistMapView(pending);
    }

    /**
     * A map card is a canvas, not a column of text: it pans and zooms, and it
     * opens centred on the cloze content it is asking about.
     */
    private renderMapBody(el: HTMLElement, card: CardRecord, revealed: boolean): void {
        const group = card.mapGroup ?? 1;
        const root = parseOutline(card.mapText ?? '');
        // Centred on the asked cloze content, on both sides: revealing the
        // answer keeps the same nodes visible and the view keeps the user's
        // zoom and pan.
        const focus = findQuestionNode(root, group);
        // Same rule as a cloze card: "mask all groups" hides every hole, with
        // the asked group in the accent colour and the rest neutral.
        const maskGroups = revealed
            ? new Set<number>()
            : this.plugin.settings.maskAllGroups
                ? new Set(outlineGroups(root))
                : new Set([group]);
        const restored = this.mapView?.cardId === card.id
            ? this.mapView.view
            : card.mapView;
        if (this.mapView && this.mapView.cardId !== card.id) this.mapView = null;
        void renderMindmap(el, root, {
            maskGroups,
            askedGroup: group,
            // Revealed: mark the words that were hidden, the way a cloze card
            // marks its answers.
            highlightGroups: revealed ? new Set([group]) : undefined,
            maskSubtree: this.plugin.settings.mapMaskSubtree,
            focusNodeId: focus?.id,
            // The first review of a card auto-centres; later reviews and the
            // reveal repaint restore the user's saved pan/zoom.
            restoreView: restored,
            onViewChange: (view) => {
                if (!el.isConnected) return;
                this.mapView = { cardId: card.id, view };
            },
            onUserViewChange: (view) => {
                if (!el.isConnected) return;
                this.rememberMapView(card, view);
            },
            app: this.app,
            sourcePath: card.source.path,
        });
        el.addClass('fakecard-map-host');
    }

    private renderImageBody(el: HTMLElement, card: CardRecord, revealed: boolean): Promise<void> {
        const wrap = buildImageFigure(this.app, card, revealed, this.plugin.settings.maskAllGroups);
        if (!wrap) return Promise.resolve();
        el.appendChild(wrap);
        wrap.addClass('is-zoomable');
        const scroller = el.closest<HTMLElement>('.fakecard-review-body') ?? el;
        const img = wrap.querySelector('img');
        if (!img) return Promise.resolve();
        // The size a card was last read at is the size it comes back at: the
        // zoom is saved on the card, so there is no separate width to set
        // anywhere - the gesture is the setting.
        return makeImageZoomable(img, scroller, wrap, card.image?.zoom ?? 1, (zoom) => {
            this.rememberZoom(card, zoom);
        });
    }

    /** Restore and save Ctrl+wheel zoom for embedded Markdown pictures. */
    private imageZoomOptions(card: CardRecord): ImageZoomOptions {
        return {
            initialZooms: card.imageZooms,
            onZoom: (key, zoom) => this.rememberImageZoom(card.id, key, zoom),
        };
    }

    /**
     * Persist the zoom after the gesture settles.
     *
     * A wheel flicks through a dozen values; writing each one would rewrite the
     * card a dozen times. Half a second of quiet is one write.
     */
    private rememberZoom(card: CardRecord, zoom: number): void {
        if (!card.image) return;
        this.pendingZoom = { cardId: card.id, zoom };
        if (this.zoomTimer !== null) window.clearTimeout(this.zoomTimer);
        this.zoomTimer = window.setTimeout(() => {
            this.zoomTimer = null;
            this.flushPendingZooms();
        }, 500);
    }

    /** Same debounce for pictures embedded in the card body or study notes. */
    private rememberImageZoom(cardId: string, key: string, zoom: number): void {
        this.pendingImageZoom = { cardId, key, zoom };
        if (this.imageZoomTimer !== null) window.clearTimeout(this.imageZoomTimer);
        this.imageZoomTimer = window.setTimeout(() => {
            this.imageZoomTimer = null;
            this.flushPendingZooms();
        }, 500);
    }

    /** Persist any zoom gesture still inside its debounce window. */
    flushPendingZooms(): void {
        const occlusion = this.pendingZoom;
        const embedded = this.pendingImageZoom;
        this.pendingZoom = null;
        this.pendingImageZoom = null;
        if (occlusion) void this.persistOcclusionZoom(occlusion);
        if (embedded) void this.persistEmbeddedZoom(embedded);
    }

    private async persistOcclusionZoom(pending: { cardId: string; zoom: number }): Promise<void> {
        const live = (await this.plugin.store.list()).find((entry) => entry.id === pending.cardId);
        if (!live?.image) return;
        // 1 is the default: store nothing rather than a no-op number.
        if (Math.abs(pending.zoom - 1) < 0.01) delete live.image.zoom;
        else live.image.zoom = Math.round(pending.zoom * 100) / 100;
        live.updated = new Date().toISOString();
        await this.plugin.store.save(live);
    }

    private async persistEmbeddedZoom(pending: { cardId: string; key: string; zoom: number }): Promise<void> {
        const live = (await this.plugin.store.list()).find((entry) => entry.id === pending.cardId);
        if (!live) return;
        const zooms = { ...(live.imageZooms ?? {}) };
        if (Math.abs(pending.zoom - 1) < 0.01) delete zooms[pending.key];
        else zooms[pending.key] = Math.round(pending.zoom * 100) / 100;
        if (Object.keys(zooms).length === 0) delete live.imageZooms;
        else live.imageZooms = zooms;
        live.updated = new Date().toISOString();
        await this.plugin.store.save(live);
    }

    /**
     * Persist a user-adjusted map layout after the gesture settles.
     *
     * Wheel zooming can fire a dozen times in a flick; the card file is only
     * rewritten after a short quiet period. A saved view belongs to one card,
     * so changing cards or closing the review flushes the pending write.
     */
    private rememberMapView(card: CardRecord, view: MapViewState | null): void {
        if (this.pendingMapView && this.pendingMapView.cardId !== card.id) {
            this.flushMapView();
        }
        if (view === null) {
            this.pendingMapView = { cardId: card.id, view: null };
        } else {
            const clean = this.cleanMapView(view);
            if (!clean) return;
            this.pendingMapView = { cardId: card.id, view: clean };
        }
        if (this.mapViewTimer !== null) window.clearTimeout(this.mapViewTimer);
        this.mapViewTimer = window.setTimeout(() => {
            this.flushMapView();
        }, 400);
    }

    private flushMapView(): void {
        if (this.mapViewTimer !== null) {
            window.clearTimeout(this.mapViewTimer);
            this.mapViewTimer = null;
        }
        const pending = this.pendingMapView;
        this.pendingMapView = null;
        if (pending) void this.persistMapView(pending);
    }

    private cleanMapView(view: MapViewState): MapViewState | null {
        if (![view.scale, view.tx, view.ty].every((value) => Number.isFinite(value))) return null;
        const clean: MapViewState = {
            scale: Math.round(view.scale * 1000) / 1000,
            tx: Math.round(view.tx * 10) / 10,
            ty: Math.round(view.ty * 10) / 10,
        };
        if (Number.isFinite(view.anchorX)) clean.anchorX = Math.round((view.anchorX as number) * 10) / 10;
        if (Number.isFinite(view.anchorY)) clean.anchorY = Math.round((view.anchorY as number) * 10) / 10;
        return clean;
    }

    private async persistMapView(
        pending: { cardId: string; view: MapViewState | null },
    ): Promise<void> {
        const live = (await this.plugin.store.list()).find((entry) => entry.id === pending.cardId);
        if (!live || live.type !== 'map') return;
        if (pending.view === null) {
            // Double-click on a card that never had a saved layout should not
            // rewrite its file or timestamp.
            if (live.mapView === undefined) return;
            delete live.mapView;
        } else {
            live.mapView = { ...pending.view };
        }
        live.updated = new Date().toISOString();
        await this.plugin.store.save(live);
    }

    private frontText(card: CardRecord): string {
        // A map has no text side; this is only what search and hover previews
        // read, and the holes are stripped there.
        if (card.type === 'map' && card.mapText) {
            return card.mapText.replace(/\{\{c\d+::([\s\S]*?)(?:::[^}]*?)?\}\}/g, '$1');
        }
        if (card.type === 'cloze' && card.clozeText) {
            // Each card asks exactly its own group; when "mask all groups" is
            // on every group is hidden on the front.
            if (card.clozeGroup !== undefined) {
                return renderClozeHtml(
                    card.clozeText,
                    this.plugin.settings.maskAllGroups ? 'all' : new Set([card.clozeGroup]),
                    card.clozeGroup,
                );
            }
            const groups = clozeGroups(card.clozeText);
            return renderClozeHtml(
                card.clozeText,
                groups.length > 0 ? new Set([groups[0]]) : 'all',
                groups[0],
            );
        }
        return card.front;
    }

    private backText(card: CardRecord): string {
        if (card.type === 'cloze' && card.clozeText) {
            return renderClozeHtml(card.clozeText, new Set<number>());
        }
        return card.back;
    }
}
