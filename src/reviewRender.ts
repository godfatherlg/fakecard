import { App, Component, MarkdownRenderer } from 'obsidian';

import type { CardRecord } from './card';
import { clozeGroups, renderClozeHtml } from './cloze';
import { attachImageZoom, buildImageFigure, makeImageZoomable } from './imageFigure';
import { attachIndentFolds } from './indentFolds';
import { bindInternalLinks } from './internalLinks';
import { renderMindmap } from './mapView';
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
    // Ordered markers such as "100. " use more columns than the usual 4-space
    // indent step. Track active list markers so their extra width is not
    // mistaken for another indentation level (which drew a second guide line).
    const listStack: Array<{ indent: number; extra: number }> = [];
    const columns = (value: string): number => value.replace(/\t/g, '    ').length;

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

        const marker = /^(\d+[.)]|[-*+])([ \t]+)\S/.exec(content);
        if (marker) {
            const markerWidth = columns(marker[1] + marker[2]);
            const extra = /^\d/.test(marker[1]) ? Math.max(0, markerWidth - 4) : 0;
            while (listStack.length > 0 && listStack[listStack.length - 1].indent > indent) {
                listStack.pop();
            }
            if (listStack.length > 0 && listStack[listStack.length - 1].indent === indent) {
                listStack[listStack.length - 1] = { indent, extra };
            } else {
                listStack.push({ indent, extra });
            }
            previousBlank = false;
            return line;
        }

        // A non-list line at column 0 ends the active list context. An indented
        // line is only inside markers that start strictly to its left.
        if (indent === 0) {
            listStack.length = 0;
        } else {
            while (listStack.length > 0 && listStack[listStack.length - 1].indent >= indent) {
                listStack.pop();
            }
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
                const inherited = listStack.reduce((sum, entry) => sum + entry.extra, 0);
                const effective = Math.max(1, indent - inherited);
                const level = Math.max(1, Math.ceil(effective / 4));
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
            const bullet = root.ownerDocument.createElement('span');
            bullet.className = 'list-bullet';
            child.prepend(bullet);
        }
    }
}

export class ReviewCardRenderer {
    private pendingZoom: { cardId: string; zoom: number } | null = null;
    private zoomTimer: number | null = null;

    constructor(
        private app: App,
        private plugin: FakeCardPlugin,
        private component: Component,
    ) {}

    render(el: HTMLElement, card: CardRecord, revealed: boolean): void {
        if (card.type === 'image' && card.image) {
            this.renderImageBody(el, card, revealed);
            return;
        }
        if (card.type === 'map') {
            this.renderMapBody(el, card, revealed);
            return;
        }
        // Same classes the reading view uses, so headings, lists, guides and
        // spacing look like the note the card came from.
        el.addClass('markdown-rendered');
        el.addClass('show-indentation-guide');
        void MarkdownRenderer.render(
            this.app,
            preserveLineIndent(revealed ? this.backText(card) : this.frontText(card)),
            el,
            card.source.path,
            this.component,
        ).then(() => {
            decorateObsidianLists(el);
            bindInternalLinks(this.app, el, card.source.path);
            attachIndentFolds(el, { key: `${card.id}:${revealed ? 'back' : 'front'}` });
            // A cloze or Q&A card can carry pictures too; they zoom the same
            // way an occlusion picture does.
            attachImageZoom(el, el.closest<HTMLElement>('.fakecard-review-body') ?? el);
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
            bindInternalLinks(this.app, el, card.source.path);
            attachIndentFolds(el, { key: foldKey });
        });
    }

    /** Stop the pending zoom write; the value is not flushed on close. */
    close(): void {
        if (this.zoomTimer === null) return;
        window.clearTimeout(this.zoomTimer);
        this.zoomTimer = null;
    }

    /**
     * A map card is a canvas, not a column of text: it pans and zooms, and it
     * opens centred on the node it is asking about.
     */
    private renderMapBody(el: HTMLElement, card: CardRecord, revealed: boolean): void {
        const group = card.mapGroup ?? 1;
        const root = parseOutline(card.mapText ?? '');
        // Centred on the node this card asks about, on both sides: revealing the
        // answer should not scroll the map away from the question.
        const focus = findQuestionNode(root, group);
        // Same rule as a cloze card: "mask all groups" hides every hole, with
        // the asked group in the accent colour and the rest neutral.
        const maskGroups = revealed
            ? new Set<number>()
            : this.plugin.settings.maskAllGroups
                ? new Set(outlineGroups(root))
                : new Set([group]);
        void renderMindmap(el, root, {
            maskGroups,
            askedGroup: group,
            // Revealed: mark the words that were hidden, the way a cloze card
            // marks its answers.
            highlightGroups: revealed ? new Set([group]) : undefined,
            maskSubtree: this.plugin.settings.mapMaskSubtree,
            focusNodeId: focus?.id,
            app: this.app,
            sourcePath: card.source.path,
        });
        el.addClass('fakecard-map-host');
    }

    private renderImageBody(el: HTMLElement, card: CardRecord, revealed: boolean): void {
        const wrap = buildImageFigure(this.app, card, revealed, this.plugin.settings.maskAllGroups);
        if (!wrap) return;
        el.appendChild(wrap);
        wrap.addClass('is-zoomable');
        const scroller = el.closest<HTMLElement>('.fakecard-review-body') ?? el;
        const img = wrap.querySelector('img');
        if (!img) return;
        // The size a card was last read at is the size it comes back at: the
        // zoom is saved on the card, so there is no separate width to set
        // anywhere - the gesture is the setting.
        makeImageZoomable(img, scroller, wrap, card.image?.zoom ?? 1, (zoom) => {
            this.rememberZoom(card, zoom);
        });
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
            const pending = this.pendingZoom;
            this.pendingZoom = null;
            if (!pending) return;
            void (async () => {
                const live = (await this.plugin.store.list()).find((entry) => entry.id === pending.cardId);
                if (!live?.image) return;
                // 1 is the default: store nothing rather than a no-op number.
                if (Math.abs(pending.zoom - 1) < 0.01) delete live.image.zoom;
                else live.image.zoom = Math.round(pending.zoom * 100) / 100;
                live.updated = new Date().toISOString();
                await this.plugin.store.save(live);
            })();
        }, 500);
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
