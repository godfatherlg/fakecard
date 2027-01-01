import { MarkdownView, Notice, TFile, TFolder, type WorkspaceLeaf } from 'obsidian';

import type FakeCardPlugin from '../main';
import type { CardRecord } from './card';
import { copyText } from './clipboard';
import { ClozePanelModal } from './clozePanel';
import { tt } from './i18n';
import { MapPanelModal } from './mapPanel';
import { ocrPrompt, ocrToCloze } from './ocr';

function findLeaf(plugin: FakeCardPlugin, path: string): WorkspaceLeaf | null {
    return plugin.app.workspace.getLeavesOfType('markdown')
        .find((leaf) => leaf.view instanceof MarkdownView && leaf.view.file?.path === path) ?? null;
}

/**
 * Open the permanent OCR note of an image card in a side split, with a toolbar
 * for copying the AI prompt and converting the highlighted text into a cloze
 * or mind-map card. The note itself is edited with Obsidian's native editor.
 */
export async function openOcrPage(plugin: FakeCardPlugin, card: CardRecord): Promise<void> {
    const app = plugin.app;
    const folder = plugin.ocr.folder;
    if (!(app.vault.getAbstractFileByPath(folder) instanceof TFolder)) {
        await app.vault.createFolder(folder);
    }
    const path = plugin.ocr.path(card.id);
    let file: TFile | null = null;
    const existing = app.vault.getAbstractFileByPath(path);
    if (existing instanceof TFile) file = existing;
    if (!(file instanceof TFile)) file = await app.vault.create(path, plugin.ocr.get(card.id));

    let leaf = findLeaf(plugin, path);
    if (!leaf) {
        leaf = app.workspace.getLeaf('split');
        await leaf.openFile(file);
    }
    await app.workspace.revealLeaf(leaf);
    const view = leaf.view;
    if (!(view instanceof MarkdownView)) return;

    // Reuse the same toolbar look as the other temporary-MD editors.
    view.containerEl.addClass('fakecard-scratch');
    const old = view.containerEl.querySelector(':scope > .fakecard-ocr-toolbar');
    old?.remove();
    const bar = createDiv({ cls: 'fakecard-editor-toolbar fakecard-ocr-toolbar' });
    bar.createSpan({ cls: 'fakecard-editor-title', text: tt('OCR text') });
    bar.createSpan({ cls: 'fakecard-editor-hint', text: `${tt('Card ID')}：${card.id}` });

    const actions = bar.createDiv({ cls: 'fakecard-editor-actions' });
    actions.createEl('button', {
        cls: 'fakecard-editor-back',
        text: tt('Copy card ID and OCR prompt'),
        attr: { type: 'button' },
    }).addEventListener('click', () => {
        void copyText(ocrPrompt(card.id)).then((ok) => {
            if (ok) new Notice(tt('OCR prompt copied.'));
            else new Notice(tt('Could not access the clipboard.'));
        });
    });

    const textForConversion = (): string | null => {
        const text = view.file?.path === path ? view.editor.getValue().trim() : plugin.ocr.get(card.id);
        if (!text) {
            new Notice(tt('Paste the OCR text first.'));
            return null;
        }
        return text;
    };

    const onConverted = (): void => {
        void plugin.ocr.save(card.id, textForConversion() ?? '');
        plugin.refreshStatusBar();
    };

    actions.createEl('button', {
        text: tt('Convert to cloze card'),
        attr: { type: 'button' },
    }).addEventListener('click', () => {
        const text = textForConversion();
        if (text === null) return;
        new ClozePanelModal(
            app,
            plugin,
            card.source.path,
            undefined,
            ocrToCloze(text),
            onConverted,
            undefined,
            card,
        ).open();
    });

    actions.createEl('button', {
        text: tt('Convert to mind-map card'),
        attr: { type: 'button' },
    }).addEventListener('click', () => {
        const text = textForConversion();
        if (text === null) return;
        new MapPanelModal(
            app,
            plugin,
            card.source.path,
            undefined,
            ocrToCloze(text),
            onConverted,
            card.deck,
            card.tags,
            undefined,
            card,
        ).open();
    });

    actions.createEl('button', {
        cls: 'mod-cta fakecard-editor-done',
        text: tt('Save OCR text'),
        attr: { type: 'button' },
    }).addEventListener('click', () => {
        const text = view.file?.path === path ? view.editor.getValue() : plugin.ocr.get(card.id);
        void plugin.ocr.save(card.id, text).then(() => {
            new Notice(tt('OCR text saved.'));
            bar.remove();
            leaf.detach();
        });
    });

    // Same placement as the other temporary-MD editors: a row right under the
    // view header, not appended below the editor.
    const header = view.containerEl.querySelector<HTMLElement>('.view-header');
    if (header) header.insertAdjacentElement('afterend', bar);
    else view.containerEl.prepend(bar);

    // The split may be switched to another note without being closed.
    const onLayout = (): void => {
        if (view.file?.path !== path) bar.remove();
    };
    const ref = app.workspace.on('layout-change', onLayout);
    view.registerEvent?.(ref);
}
