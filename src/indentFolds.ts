/**
 * Add line-click folding to indentation blocks produced by
 * `preserveLineIndent` and to list items that contain nested content.
 *
 * There is no arrow or other gutter control: clicking anywhere on a foldable
 * line - its text, ordered number or bullet - folds it. A collapsed line gets
 * a soft accent wash/edge marker by CSS, while an expanded line looks exactly
 * like unindented Markdown. Only the line itself toggles, never nested content.
 */
export function attachIndentFolds(root: HTMLElement, options: { key?: string } = {}): void {
    const doc = root.ownerDocument;
    const blocks = Array.from(root.querySelectorAll<HTMLElement>('.fakecard-indent-block'));
    if (blocks.length === 0 && root.querySelector('li > ul, li > ol') === null) return;

    // Markdown puts a <br> before each indented line; the block itself starts
    // a new visual line, so removing it here eliminates the extra blank row
    // without a broad :has() selector.
    for (const block of blocks) {
        const br = block.previousElementSibling;
        if (br?.instanceOf(HTMLElement) && br.tagName === 'BR') br.remove();
    }
    const storage = options.key ? storageFor(root) : null;
    const state = storage && options.key ? readState(storage, options.key) : {};
    const actions = new WeakMap<HTMLElement, () => void>();

    // Hosts that can collapse content below them: any paragraph/heading that
    // contains indentation blocks, plus list items with nested lists/blocks.
    const hostSet = new Set<HTMLElement>();
    for (const block of blocks) {
        if (block.parentElement) hostSet.add(block.parentElement);
    }
    for (const li of Array.from(root.querySelectorAll<HTMLElement>('li'))) {
        for (const child of Array.from(li.children)) {
            if (child.matches('ul, ol, .fakecard-indent-block')) {
                hostSet.add(li);
                break;
            }
        }
    }
    const hosts = [...hostSet].sort((a, b) => {
        if (a === b) return 0;
        return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });

    let hostIndex = 0;
    for (const host of hosts) {
        const key = `p${hostIndex++}`;
        const closed = state[key] === true;
        host.classList.add('fakecard-fold-host');
        if (closed) host.classList.add('fakecard-indent-collapsed');
        if (host.tagName === 'LI') {
            // Used only to recognise clicks in the marker gutter; no control
            // is inserted into the line.
            host.style.setProperty('--fakecard-marker-overhang', markerOverhang(host, doc));
        }
        actions.set(host, () => {
            withStableScroll(host, () => {
                const collapsed = host.classList.toggle('fakecard-indent-collapsed');
                state[key] = collapsed;
                if (storage) writeState(storage, options.key!, state);
            });
        });
    }

    for (let blockIndex = 0; blockIndex < blocks.length; blockIndex++) {
        const block = blocks[blockIndex];
        const level = Number(block.dataset.level ?? '1');
        const hidden: HTMLElement[] = [];
        let sibling = block.nextElementSibling;
        while (sibling) {
            if (sibling.instanceOf(HTMLElement) && sibling.matches('.fakecard-indent-block')) {
                const siblingLevel = Number(sibling.dataset.level ?? '1');
                if (siblingLevel <= level) break;
                hidden.push(sibling);
            }
            sibling = sibling.nextElementSibling;
        }
        if (hidden.length === 0) continue;

        const key = `c${blockIndex}`;
        const closed = state[key] === true;
        block.classList.add('fakecard-fold-block');
        if (closed) applyChildClosed(block, hidden, true);
        actions.set(block, () => {
            withStableScroll(block, () => {
                const collapsed = !block.classList.contains('fakecard-fold-closed');
                applyChildClosed(block, hidden, collapsed);
                state[key] = collapsed;
                if (storage) writeState(storage, options.key!, state);
            });
        });
    }

    attachRowClicks(root, actions);
}

/**
 * Clicking a foldable line toggles it: the body text, an ordered marker, a
 * bullet or the line to the left of the text all hit the same line toggle.
 * Nested lines still own their own click; links, inputs, images, selections
 * and controls keep their normal behaviour.
 */
function attachRowClicks(root: HTMLElement, actions: WeakMap<HTMLElement, () => void>): void {
    const doc = root.ownerDocument;
    const scope = root.closest<HTMLElement>('.fakecard-review-body') ?? root;
    scope.addEventListener('click', (event: MouseEvent) => {
        if (!root.isConnected || event.defaultPrevented) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const selection = doc.defaultView?.getSelection?.();
        if (selection && !selection.isCollapsed && selection.toString().trim().length > 0) return;

        const raw = event.target as Node | null;
        const target = raw?.instanceOf(Element)
            ? raw
            : raw?.parentElement ?? null;
        if (!target) return;
        if (target.closest('a, img, input, textarea, select, summary, [contenteditable="true"], .internal-link, .external-link')) {
            return;
        }

        const rowTarget = root.contains(target) ? resolveRowToggle(root, target) : null;
        if (rowTarget) {
            actions.get(rowTarget)?.();
            return;
        }

        // List markers are drawn outside the li box; hit testing can land on
        // the surrounding ol/ul or on the review body padding instead of the
        // foldable li. Match that gutter by pointer position.
        const markerHost = markerHostAtPoint(root, event.clientX, event.clientY);
        if (!markerHost) return;
        actions.get(markerHost)?.();
    });
}

function resolveRowToggle(root: HTMLElement, target: Element): HTMLElement | null {
    // A foldable indented block line toggles its own deeper siblings.
    const block = target.closest<HTMLElement>('.fakecard-fold-block');
    if (block && root.contains(block)) return block;
    // A non-foldable indented line is below its host; clicking it should not
    // collapse the host line above.
    const indent = target.closest<HTMLElement>('.fakecard-indent-block');
    if (indent && root.contains(indent)) return null;

    const host = target.closest<HTMLElement>('.fakecard-fold-host');
    if (!host || !root.contains(host)) return null;
    // Do not fold a host from a click on its nested list or nested indented
    // content; nested foldable lines were already handled above.
    const nested = target.closest('ul, ol, .fakecard-indent-block');
    if (nested && host.contains(nested)) return null;
    return host;
}

/** Find a foldable list row whose marker gutter contains the pointer. */
function markerHostAtPoint(root: HTMLElement, clientX: number, clientY: number): HTMLElement | null {
    const walker = root.querySelectorAll<HTMLElement>('li.fakecard-fold-host');
    for (const host of Array.from(walker)) {
        if (!host.isConnected) continue;
        const box = firstLineBox(host);
        if (!box) continue;
        const style = host.ownerDocument.defaultView?.getComputedStyle(host);
        const fontSize = parseFloat(style?.fontSize ?? '16') || 16;
        const overhang = parseFloat(style?.getPropertyValue('--fakecard-marker-overhang') ?? '1') || 1;
        const left = box.left - overhang * fontSize - 3;
        const right = box.left + 3;
        if (clientX < left || clientX > right) continue;
        if (clientY < box.top - 2 || clientY > box.bottom + 2) continue;
        return host;
    }
    return null;
}

/** Vertical band and left edge of a foldable host's first text line. */
function firstLineBox(host: HTMLElement): { top: number; bottom: number; left: number } | null {
    let lineHost: HTMLElement = host;
    const firstP = host.querySelector<HTMLElement>(':scope > p');
    if (firstP) {
        const preceding = Array.from(host.childNodes).some((node) => {
            if (node === firstP) return false;
            if (node.instanceOf(Element)) {
                return !node.matches('.list-bullet');
            }
            return (node.textContent ?? '').trim().length > 0;
        });
        if (!preceding) lineHost = firstP;
    }
    const rect = lineHost.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return null;
    const style = lineHost.ownerDocument.defaultView?.getComputedStyle(lineHost);
    const lineHeight = parseFloat(style?.lineHeight ?? '') || (parseFloat(style?.fontSize ?? '16') || 16) * 1.5;
    return { top: rect.top, bottom: rect.top + lineHeight, left: rect.left };
}

const FOLD_SPACER = 'fakecard-fold-spacer';

/**
 * Collapsing content while the review body is scrolled to the bottom lowers
 * the maximum scrollTop. The browser clamps it and the whole card appears to
 * jump. Hold the old scrollTop with a temporary spacer; it is removed by the
 * next fold operation or when the card is re-rendered.
 */
function withStableScroll(button: HTMLElement, action: () => void): void {
    const container = button.closest<HTMLElement>('.fakecard-review-body');
    if (!container) {
        action();
        return;
    }
    const oldTop = container.scrollTop;
    container.querySelector(':scope > .fakecard-fold-spacer')?.remove();
    action();
    const max = Math.max(0, container.scrollHeight - container.clientHeight);
    if (oldTop <= max) {
        container.scrollTop = oldTop;
        return;
    }
    const spacer = container.createDiv({
        cls: FOLD_SPACER,
        attr: { 'aria-hidden': 'true' },
    });
    spacer.style.height = `${oldTop - max}px`;
    container.scrollTop = oldTop;
}

function applyChildClosed(block: HTMLElement, hidden: HTMLElement[], collapsed: boolean): void {
    block.classList.toggle('fakecard-fold-closed', collapsed);
    for (const child of hidden) {
        child.classList.toggle('fakecard-folded', collapsed);
        const br = child.previousElementSibling;
        if (br?.instanceOf(HTMLElement) && br.tagName === 'BR') {
            br.classList.toggle('fakecard-folded-break', collapsed);
        }
    }
}

const STORAGE_PREFIX = 'fakecard:indent-folds:v1:';

type FoldState = Record<string, boolean>;

function storageFor(root: HTMLElement): Storage | null {
    try {
        return root.ownerDocument.defaultView?.localStorage ?? null;
    } catch {
        return null;
    }
}

function readState(storage: Storage, key: string): FoldState {
    try {
        const raw = storage.getItem(`${STORAGE_PREFIX}${key}`);
        if (!raw) return {};
        const parsed: unknown = JSON.parse(raw);
        return parsed !== null && typeof parsed === 'object' ? parsed as FoldState : {};
    } catch {
        return {};
    }
}

function writeState(storage: Storage, key: string, state: FoldState): void {
    try {
        storage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(state));
    } catch {
        // Storage can be unavailable in a private/embedded window; folding
        // still works for the current render, it just will not persist.
    }
}

/**
 * Width of the marker gutter to the left of a list item's text. It is used
 * only to recognise clicks on an ordered number or bullet, which live outside
 * the li box.
 */
function markerOverhang(li: HTMLElement, doc: Document): string {
    const parent = li.parentElement;
    if (!parent) return '1em';
    const style = doc.defaultView?.getComputedStyle(li);
    if (!style) return '1em';
    const fontSize = parseFloat(style.fontSize) || 16;

    if (parent.tagName === 'UL') {
        const bullet = Array.from(li.children).find((child): child is HTMLElement =>
            child.tagName === 'SPAN' && child.classList.contains('list-bullet'));
        if (!bullet) return '1.15em';
        const bulletStyle = doc.defaultView?.getComputedStyle(bullet);
        const dot = doc.defaultView?.getComputedStyle(bullet, '::after');
        const marginLeft = parseFloat(bulletStyle?.marginLeft ?? '0') || 0;
        const dotLeft = parseFloat(dot?.left ?? '0') || 0;
        const extent = Math.max(0, -(Math.min(0, marginLeft) + Math.min(0, dotLeft)));
        return extent > 0 ? `${(extent / fontSize + 0.1).toFixed(2)}em` : '1.15em';
    }

    if (parent.tagName === 'OL') {
        const items = Array.from(parent.children).filter((child): child is HTMLElement =>
            child.tagName === 'LI');
        let value = Number(parent.getAttribute('start')) || 1;
        let marker = '';
        for (const item of items) {
            const explicit = Number(item.getAttribute('value'));
            const current = Number.isFinite(explicit) && explicit > 0 ? explicit : value;
            if (item === li) {
                marker = `${current}.`;
                break;
            }
            value = current + 1;
        }
        if (!marker) marker = '1.';
        let widthPx = marker.length * fontSize * 0.6;
        const canvas = doc.body?.createEl('canvas');
        if (canvas) {
            canvas.remove();
            try {
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
                    widthPx = ctx.measureText(marker).width;
                }
            } catch {
                // Keep the character-width estimate when canvas is unavailable.
            }
        }
        return `${(widthPx / fontSize + 0.3).toFixed(2)}em`;
    }
    return '1em';
}
