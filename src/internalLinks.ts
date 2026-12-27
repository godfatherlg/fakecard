import type { App } from 'obsidian';

const bound = new WeakSet<HTMLElement>();
const watchedForVirtualLinks = new WeakSet<HTMLElement>();

/**
 * FakeLink draws virtual links as real anchors with an href to the vault
 * file. Selecting and copying rendered text serialises that href (Chromium
 * rewrites it to app://obsidian.md/... and keeps the title), so pasting turns
 * a virtual term into a long ordinary link.
 *
 * A virtual link is decorative text, not a real link target: drop its href
 * after rendering. data-href, classes and the click handler stay, so clicking,
 * tooltips, context actions and hover preview keep working, while copying
 * yields just the displayed text. Real links keep their href and still copy
 * as links.
 *
 * FakeLink can add or rebuild its links after the markdown render promise
 * resolves (for example once its index cache is ready), so the rendered root
 * is watched until it leaves the document.
 */
export function stripVirtualLinkHrefs(root: HTMLElement): void {
    const clean = (node: Element): void => {
        if (node.matches('a.virtual-link-a') && node.hasAttribute('href')) {
            node.removeAttribute('href');
        }
        for (const link of Array.from(node.querySelectorAll<HTMLElement>('a.virtual-link-a'))) {
            if (link.hasAttribute('href')) link.removeAttribute('href');
        }
    };
    clean(root);
    if (watchedForVirtualLinks.has(root)) return;
    watchedForVirtualLinks.add(root);
    const observer = new MutationObserver((records) => {
        if (!root.isConnected) {
            observer.disconnect();
            watchedForVirtualLinks.delete(root);
            return;
        }
        for (const record of records) {
            if (record.type === 'attributes') {
                const target = record.target;
                if (target.instanceOf(Element)
                    && target.matches('a.virtual-link-a')
                    && target.hasAttribute('href')) {
                    target.removeAttribute('href');
                }
                continue;
            }
            for (const node of Array.from(record.addedNodes)) {
                if (node.instanceOf(Element)) clean(node);
            }
        }
    });
    observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['href'],
    });
}

/**
 * MarkdownRenderer gives us `.internal-link` anchors but does not wire their
 * clicks inside a custom ItemView. Without this, wiki links are dead while
 * external `obsidian://` links still work through the browser default.
 *
 * A link opens in a new tab so the review/editor pane survives the jump.
 * Ctrl/Cmd-click uses a split instead.
 */
export function bindInternalLinks(app: App, el: HTMLElement, sourcePath: string): void {
    if (bound.has(el)) return;
    bound.add(el);

    el.addEventListener('click', (event: MouseEvent) => {
        if (event.button !== 0) return;
        const target = event.target;
        if (!(target instanceof Element)) return;
        const link = target.closest<HTMLAnchorElement>('a.internal-link');
        if (!link || !el.contains(link)) return;

        const linktext = link.getAttribute('data-href') ?? link.getAttribute('href');
        if (!linktext) return;

        event.preventDefault();
        event.stopPropagation();
        const newLeaf = event.ctrlKey || event.metaKey ? 'split' : 'tab';
        void app.workspace.openLinkText(linktext, sourcePath, newLeaf);
    });
}
