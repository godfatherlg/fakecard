import type { App } from 'obsidian';

const bound = new WeakSet<HTMLElement>();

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
