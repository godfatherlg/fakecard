import type { App } from 'obsidian';
import type { CardRecord, ImageMask } from './card';

/** Class list for one overlay box; revealed masks are tinted, not opaque. */
export function imageMaskClass(
    isAsked: boolean,
    shape: ImageMask['shape'],
    revealed: boolean,
): string {
    const classes = ['fakecard-image-mask'];
    if (revealed) classes.push('is-revealed');
    if (isAsked) classes.push('is-current');
    if (shape === 'ellipse') classes.push('is-ellipse');
    return classes.join(' ');
}

/**
 * An occlusion card's picture with its masks on top.
 *
 * Shared by the review view, the browse preview and the zoom dialog, so a mask
 * can never be drawn one way in one place and another way somewhere else.
 * Before reveal masks are opaque; after reveal they become translucent answer
 * tints (asked group) and neutral shadows (other groups), keeping the picture
 * readable while showing what was hidden.
 */
export function buildImageFigure(
    app: App,
    card: CardRecord,
    revealed: boolean,
    maskAll: boolean,
): HTMLElement | null {
    const image = card.image;
    if (!image) return null;

    const wrap = createDiv({ cls: 'fakecard-image-wrap' });
    const img = wrap.createEl('img', { cls: 'fakecard-image' });
    img.src = app.vault.adapter.getResourcePath(image.path);

    if (image.groups.length === 0) return wrap;

    const firstId = image.groups[0].id;
    const overlay = wrap.createDiv({ cls: 'fakecard-image-overlay is-static' });
    for (const group of image.groups) {
        const isAsked = group.id === firstId;
        // The asked group is always shown; other groups are shown too unless
        // "mask all groups" is switched off. On reveal they switch from opaque
        // hiding masks to transparent answer/shadow tints.
        if (!isAsked && !maskAll) continue;
        for (const mask of group.masks) {
            const maskEl = overlay.createDiv({
                cls: imageMaskClass(isAsked, mask.shape, revealed),
            });
            maskEl.style.left = `${mask.x * 100}%`;
            maskEl.style.top = `${mask.y * 100}%`;
            maskEl.style.width = `${mask.w * 100}%`;
            maskEl.style.height = `${mask.h * 100}%`;
        }
    }
    return wrap;
}

/**
 * Ctrl+wheel zooms a picture in place; double-click puts it back.
 *
 * Shared by every picture a card can show - an occlusion picture, or one
 * embedded in a cloze or Q&A card - because the gesture should not depend on
 * how the picture got there. Zooming widens the image past its box and lets the
 * scroller (`scroller`) take over; `host` is the element that owns the size cap
 * (the figure wrapper for an occlusion picture, the embed span otherwise).
 */
export function makeImageZoomable(
    img: HTMLImageElement,
    scroller: HTMLElement,
    host?: HTMLElement | null,
    /** Size to start at, as a multiple of "fits the pane" (a saved zoom). */
    initialZoom = 1,
    /** Called whenever the gesture changes the zoom, for saving it. */
    onChange?: (zoom: number) => void,
): Promise<void> {
    if (img.dataset.fcZoom === 'on') return Promise.resolve();
    img.dataset.fcZoom = 'on';
    img.addClass('is-zoomable');

    const shell = host ?? (img.parentElement?.instanceOf(HTMLElement) ? img.parentElement : null);
    let zoom = initialZoom;
    let baseWidth = 0;
    const apply = (): void => {
        shell?.toggleClass('is-zoomed', zoom !== 1);
        shell?.toggleClass('is-zoom-wide', zoom !== 1);
        if (zoom === 1) {
            img.removeClass('fakecard-zoom-image');
            scroller.removeClass('has-zoomed-image');
            return;
        }
        if (baseWidth === 0) baseWidth = img.getBoundingClientRect().width;
        img.addClass('fakecard-zoom-image');
        img.setCssProps({
            '--fakecard-zoom-width': `${Math.round(baseWidth * zoom)}px`,
        });
        scroller.addClass('has-zoomed-image');
    };

    let resolveReady: (() => void) | null = null;
    const ready = new Promise<void>((resolve) => { resolveReady = resolve; });
    let finished = false;
    const finish = (): void => {
        if (finished) return;
        finished = true;
        window.requestAnimationFrame(() => resolveReady?.());
    };

    img.addEventListener('wheel', (event) => {
        // Plain wheel keeps scrolling the card; zoom needs the modifier, the
        // same way Obsidian's own canvas zooms.
        if (!(event.ctrlKey || event.metaKey)) return;
        event.preventDefault();
        // Below 100% is allowed too: a picture can still be too big for the
        // text around it, and shrinking it is the polite way out.
            zoom = Math.min(4, Math.max(0.5, zoom + (event.deltaY < 0 ? 0.15 : -0.15)));
            apply();
            onChange?.(zoom);
        }, { passive: false });

        img.addEventListener('dblclick', (event) => {
            event.preventDefault();
            event.stopPropagation();
            zoom = 1;
            apply();
            onChange?.(1);
        });

    // A saved zoom multiplies a width that is not known until the picture has
    // been laid out once, so it is applied as soon as there is something to
    // multiply.
    if (zoom !== 1) {
        const applySaved = (): boolean => {
            if (img.getBoundingClientRect().width === 0) return false;
            apply();
            finish();
            return true;
        };
        if (img.complete) window.setTimeout(applySaved, 0);
        else {
            img.addEventListener('load', () => window.setTimeout(applySaved, 0), { once: true });
            img.addEventListener('error', () => finish(), { once: true });
        }
        window.setTimeout(applySaved, 60);
        window.setTimeout(applySaved, 260);
    } else if (img.complete) {
        const settle = (attempt = 0): void => {
            if (img.getBoundingClientRect().width > 0 || attempt >= 12) {
                finish();
                return;
            }
            window.requestAnimationFrame(() => settle(attempt + 1));
        };
        settle();
    } else {
        img.addEventListener('load', () => finish(), { once: true });
        img.addEventListener('error', () => finish(), { once: true });
    }
    return ready;
}

/** Stable identity for a markdown picture, shared across renders and sessions. */
export function imageZoomKey(img: HTMLImageElement): string {
    const holder = img.parentElement?.instanceOf(HTMLElement)
        && img.parentElement.hasClass('internal-embed')
        ? img.parentElement
        : null;
    const raw = holder?.getAttribute('src')
        || img.getAttribute('alt')
        || img.getAttribute('data-src')
        || img.getAttribute('src')
        || '';
    return raw.replace(/^app:\/\/[^/]+\//, '').toLowerCase();
}

export interface ImageZoomOptions {
    /** Saved zoom per image key; only used to restore, never written here. */
    initialZooms?: Record<string, number>;
    /** Called after a gesture settles, with the image key and new zoom. */
    onZoom?: (key: string, zoom: number) => void;
}

/**
 * Make every picture inside rendered markdown zoomable, including the ones
 * Obsidian resolves after the render promise settles (embeds load late).
 */
export function attachImageZoom(
    container: HTMLElement,
    scroller: HTMLElement,
    options: ImageZoomOptions = {},
): void {
    const wire = (img: HTMLImageElement): void => {
        const key = imageZoomKey(img);
        const initial = options.initialZooms?.[key] ?? 1;
        void makeImageZoomable(
            img,
            scroller,
            undefined,
            initial,
            options.onZoom ? (zoom) => options.onZoom!(key, zoom) : undefined,
        );
    };
    container.querySelectorAll('img').forEach((img) => wire(img));
    container.addEventListener('load', (event) => {
        const target = event.target as Node | null;
        if (target?.instanceOf(HTMLImageElement)) wire(target);
    }, true);
}
