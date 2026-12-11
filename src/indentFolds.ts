import { tt } from './i18n';

/**
 * Add small fold controls to the indentation blocks produced by
 * `preserveLineIndent`.
 *
 * Markdown has already turned the source into one element per visual line, so
 * the fold relationship is between sibling indentation blocks: hiding a block
 * hides the following blocks with a deeper level until the next block at the
 * same or a shallower level.
 */
export function attachIndentFolds(root: HTMLElement, options: { key?: string } = {}): void {
    const blocks = Array.from(root.querySelectorAll<HTMLElement>('.fakecard-indent-block'));
    if (blocks.length === 0) return;
    // Markdown puts a <br> before each indented line; the block itself starts
    // a new visual line, so removing it here eliminates the extra blank row
    // without a broad :has() selector.
    for (const block of blocks) {
        const br = block.previousElementSibling;
        if (br?.instanceOf(HTMLElement) && br.tagName === 'BR') br.remove();
    }
    const storage = options.key ? storageFor(root) : null;
    const state = storage && options.key ? readState(storage, options.key) : {};

    const parents = new Set<HTMLElement>();
    for (const block of blocks) {
        if (block.parentElement) parents.add(block.parentElement);
    }

    let parentIndex = 0;
    for (const parent of parents) {
        const direct = Array.from(parent.children).filter(
            (child): child is HTMLElement => child.instanceOf(HTMLElement)
                && child.matches('.fakecard-indent-block'),
        );
        if (direct.length === 0) continue;
        const key = `p${parentIndex++}`;
        const closed = state[key] === true;
        parent.classList.add('fakecard-fold-host');
        if (closed) parent.classList.add('fakecard-indent-collapsed');
        const button = makeToggle(parent, !closed);
        button.classList.add('fakecard-fold-parent');
        button.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            withStableScroll(button, () => {
                const collapsed = parent.classList.toggle('fakecard-indent-collapsed');
                setExpanded(button, !collapsed);
                state[key] = collapsed;
                if (storage) writeState(storage, options.key!, state);
            });
        });
        parent.prepend(button);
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
        const button = makeToggle(block, !closed);
        button.classList.add('fakecard-fold-child');
        button.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            withStableScroll(button, () => {
                const collapsed = !block.classList.contains('fakecard-fold-closed');
                applyChildClosed(block, hidden, collapsed);
                setExpanded(button, !collapsed);
                state[key] = collapsed;
                if (storage) writeState(storage, options.key!, state);
            });
        });
        block.prepend(button);
    }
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

function makeToggle(host: HTMLElement, expanded: boolean): HTMLButtonElement {
    const button = host.createEl('button', {
        cls: 'fakecard-fold-toggle',
        attr: { type: 'button' },
    });
    button.setAttribute('aria-label', tt('Collapse indented content'));
    setExpanded(button, expanded);
    return button;
}

function setExpanded(button: HTMLButtonElement, expanded: boolean): void {
    button.setAttribute('aria-expanded', String(expanded));
    button.textContent = expanded ? '▾' : '▸';
    button.setAttribute('aria-label', expanded
        ? tt('Collapse indented content')
        : tt('Expand indented content'));
}
