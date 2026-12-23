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

    // Markdown puts a <br> before each indented line; the block itself starts
    // a new visual line, so removing it here eliminates the extra blank row
    // without a broad :has() selector.
    for (const block of blocks) {
        const br = block.previousElementSibling;
        if (br?.instanceOf(HTMLElement) && br.tagName === 'BR') br.remove();
    }

    // A list item can hold continuation lines as inline text/<br> nodes,
    // images, nested lists, paragraphs or tables. Wrap/mark everything after
    // its first visual line so collapsing hides all of it, not just nested
    // lists.
    const listHosts = new Set<HTMLElement>();
    for (const li of Array.from(root.querySelectorAll<HTMLElement>('li'))) {
        if (markListFoldContent(li)) listHosts.add(li);
    }
    if (blocks.length === 0 && listHosts.size === 0
        && root.querySelector('li > ul, li > ol') === null) return;

    const storage = options.key ? storageFor(root) : null;
    const state = storage && options.key ? readState(storage, options.key) : {};
    const actions = new WeakMap<HTMLElement, () => void>();

    // Hosts that can collapse content below them: any paragraph/heading that
    // contains indentation blocks, plus list items with foldable content.
    const hostSet = new Set<HTMLElement>();
    for (const block of blocks) {
        if (block.parentElement) hostSet.add(block.parentElement);
    }
    for (const li of listHosts) hostSet.add(li);
    for (const li of Array.from(root.querySelectorAll<HTMLElement>('li'))) {
        if (hostSet.has(li)) continue;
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

    // Measure each list item's continuous guide before applying saved closed
    // states: hidden fold content would otherwise report a zero-height rect.
    for (const host of hosts) {
        if (host.tagName !== 'LI') continue;
        const top = listBodyTop(host);
        if (top === null) continue;
        host.classList.add('fakecard-list-guide');
        host.style.setProperty('--fakecard-list-guide-top', `${top}px`);
    }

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

        const rowTarget = root.contains(target)
            ? resolveRowToggle(root, target, event.clientY)
            : null;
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

function resolveRowToggle(root: HTMLElement, target: Element, clientY: number): HTMLElement | null {
    // A foldable indented block line toggles its own deeper siblings.
    const block = target.closest<HTMLElement>('.fakecard-fold-block');
    if (block && root.contains(block)) return block;
    // A non-foldable indented line is below its host; clicking it should not
    // collapse the host line above.
    const indent = target.closest<HTMLElement>('.fakecard-indent-block');
    if (indent && root.contains(indent)) return null;

    const host = target.closest<HTMLElement>('.fakecard-fold-host');
    if (!host || !root.contains(host)) return null;
    // Only the host's first visual line toggles it. Everything below that line
    // is marked as fold-content; clicking the indented body (continuation
    // text, nested lists, images, tables) must keep its normal behaviour and
    // not collapse the line above. A nested host's own first line is handled
    // by `host` being that nested host, not an ancestor's fold-content.
    const content = target.closest<HTMLElement>('.fakecard-fold-content');
    if (content && host.contains(content)) return null;
    // Do not fold a host from a click on its nested list, table or nested
    // indented content; nested foldable lines were already handled above.
    const nested = target.closest('ul, ol, table, .fakecard-indent-block');
    if (nested && host.contains(nested)) return null;
    // The line text is wrapped in fold-content, but blank space beside a later
    // line (and an empty part of an outer <li>) resolves directly to the host
    // element. Reject those by pointer position: a host only folds from its
    // own first visual line, never from a later line's empty area.
    const firstLine = firstLineBox(host);
    if (!firstLine || clientY < firstLine.top - 2 || clientY > firstLine.bottom + 2) {
        return null;
    }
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

/** Top of a list item's foldable body relative to the item's own box. */
function listBodyTop(li: HTMLElement): number | null {
    const itemRect = li.getBoundingClientRect();
    for (const el of Array.from(li.querySelectorAll<HTMLElement>('.fakecard-fold-content'))) {
        if (el.tagName === 'BR') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        return Math.max(0, rect.top - itemRect.top);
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

/** Block-level elements that end a list item's first visual line. */
const LIST_BLOCK_TAGS = new Set([
    'P', 'DIV', 'UL', 'OL', 'TABLE', 'BLOCKQUOTE', 'PRE', 'HR', 'FIGURE',
    'FIGCAPTION', 'DETAILS', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'SECTION',
    'ARTICLE', 'ASIDE', 'HEADER', 'FOOTER',
]);

function isBlockElement(el: Element): boolean {
    return LIST_BLOCK_TAGS.has(el.tagName) || el.classList.contains('fakecard-indent-block');
}

function hasMeaningfulContent(nodes: Node[]): boolean {
    return nodes.some((node) => {
        if (node.instanceOf(HTMLElement)) {
            if (node.classList.contains('list-bullet') || node.tagName === 'BR') return false;
            return true;
        }
        return node.nodeType === 3 && (node.textContent ?? '').trim().length > 0;
    });
}

/**
 * Mark list-item nodes after the first line as foldable.
 *
 * Block elements and inline elements (including <br> and <img>) get the class
 * directly so their DOM parent relationships stay untouched; bare text nodes
 * are wrapped in a span so CSS can hide them too.
 */
function markFoldNodes(nodes: Node[]): void {
    for (const node of nodes) {
        if (node.instanceOf(HTMLElement)) {
            if (!node.classList.contains('list-bullet')) {
                node.classList.add('fakecard-fold-content');
            }
            continue;
        }
        if (node.nodeType !== 3) continue;
        const parent = node.parentNode;
        if (!parent?.instanceOf(HTMLElement)) continue;
        const span = parent.createSpan({ cls: 'fakecard-fold-content' });
        parent.insertBefore(span, node);
        span.appendChild(node);
    }
}

/**
 * Find what lies below a list item's first line and mark it for collapsing.
 *
 * Obsidian renders tight list continuations as inline nodes separated by
 * <br>, and loose list content as direct <p>/<table>/<ul> blocks. Both shapes
 * must fold everything after the first visual line.
 */
function markListFoldContent(li: HTMLElement): boolean {
    const nodes = Array.from(li.childNodes);
    let start = 0;
    while (start < nodes.length) {
        const node = nodes[start];
        if (node.instanceOf(HTMLElement) && node.classList.contains('list-bullet')) {
            start++;
            continue;
        }
        if (node.nodeType === 3 && (node.textContent ?? '').trim().length === 0) {
            start++;
            continue;
        }
        break;
    }
    if (start >= nodes.length) return false;
    const first = nodes[start];
    const firstEl = first.instanceOf(HTMLElement) ? first : null;

    // Loose/blank-line list item: first line is the first paragraph (or its
    // portion before an inline <br>), later paragraphs/tables/lists fold.
    if (firstEl && firstEl.tagName === 'P') {
        const p = firstEl;
        const pNodes = Array.from(p.childNodes);
        const brIndex = pNodes.findIndex((node) =>
            node.instanceOf(HTMLElement) && node.tagName === 'BR');
        const afterP = nodes.slice(start + 1);
        let folded = false;
        if (brIndex >= 0 && hasMeaningfulContent(pNodes.slice(brIndex + 1))) {
            markFoldNodes(pNodes.slice(brIndex));
            folded = true;
        }
        if (hasMeaningfulContent(afterP)) {
            markFoldNodes(afterP);
            folded = true;
        }
        return folded;
    }

    // An empty marker followed only by blocks (nested list/table/etc.).
    if (firstEl && isBlockElement(firstEl)) {
        markFoldNodes(nodes.slice(start));
        return true;
    }

    // Inline first line: everything from the first <br> or block element on
    // belongs to the collapsed body.
    for (let i = start; i < nodes.length; i++) {
        const node = nodes[i];
        const el = node.instanceOf(HTMLElement) ? node : null;
        if (el && el.tagName === 'BR') {
            if (!hasMeaningfulContent(nodes.slice(i + 1))) return false;
            markFoldNodes(nodes.slice(i));
            return true;
        }
        if (el && isBlockElement(el)) {
            markFoldNodes(nodes.slice(i));
            return true;
        }
    }
    return false;
}

const STORAGE_PREFIX = 'fakecard:indent-folds:v2:';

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
