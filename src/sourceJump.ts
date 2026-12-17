import { App, MarkdownView, Notice, TFile } from 'obsidian';
import type { CardRecord } from './card';
import { tt } from './i18n';
import { findSourceLineMatch } from './sourceLocate';

/**
 * Jump from a card back to the block it came from - without writing anything
 * into the note.
 *
 * The line is resolved at click time from the note's CURRENT content, so an
 * edited note still lands correctly when the block moved or was slightly
 * rewritten. If the note or block was deleted, the user gets a clear notice.
 */
export interface JumpTarget {
    path: string;
    /** 0-based line. */
    line: number;
}

export async function findCardLine(app: App, card: CardRecord): Promise<JumpTarget | null> {
    const file = app.vault.getAbstractFileByPath(card.source.path);
    if (!(file instanceof TFile)) return null;

    const content = await app.vault.cachedRead(file);
    const lines = content.split(/\r?\n/);
    const match = findSourceLineMatch(lines, card);
    if (!match) return null;
    return { path: file.path, line: match.index };
}

/** Open the card's source note and put the cursor on the resolved line. */
export async function jumpToCardSource(app: App, card: CardRecord): Promise<boolean> {
    const file = app.vault.getAbstractFileByPath(card.source.path);
    if (!(file instanceof TFile)) {
        new Notice(tt('Source note not found - it may have been deleted.'));
        return false;
    }

    const target = await findCardLine(app, card);
    if (!target) {
        new Notice(tt('Source block not found - the note may have been edited or deleted.'));
        return false;
    }

    // Open the note, then explicitly move the cursor and scroll to the line:
    // some Obsidian versions ignore the view-state line on a new tab.
    const leaf = app.workspace.getLeaf('tab');
    await leaf.setViewState({
        type: 'markdown',
        state: { file: target.path, line: target.line },
        active: true,
    });
    const view = leaf.view;
    if (view instanceof MarkdownView && view.file?.path === target.path && view.getMode() === 'source') {
        const pos = { line: target.line, ch: 0 };
        view.editor.setCursor(pos);
        view.editor.scrollIntoView({ from: pos, to: pos }, true);
        view.editor.focus();
    }
    return true;
}
