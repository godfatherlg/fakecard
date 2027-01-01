import { normalizePath, TFile, TFolder } from 'obsidian';

import type FakeCardPlugin from '../main';
import { highlightToCloze, parseCloze } from './cloze';

/** Text copied for the user to paste into their AI platform. */
export function ocrPrompt(cardId: string): string {
    return [
        `卡片ID：${cardId}`,
        '请把该卡片答案面图片中的全部内容 OCR 出来；问题面被遮蔽的内容，请在 OCR 文字中用 ==...== 高亮标出。',
    ].join('\n');
}

/** Strip `==highlight==` and `{{cN::answer}}` markers, keeping the words. */
export function ocrPlainText(text: string): string {
    return text
        .replace(/==((?:(?!==)[\s\S])+?)==/g, '$1')
        .replace(/\{\{c\d+::([\s\S]*?)(?:::[^}]*?)?\}\}/g, '$1');
}

/** Highlighted answers only - the cloze-hole equivalent of an OCR text. */
export function ocrHighlightedText(text: string): string {
    const cloze = text.includes('{{c') ? text : highlightToCloze(text, 1);
    const holes = parseCloze(cloze);
    return holes.length > 0
        ? holes.map((hole) => hole.text).join(' ')
        : ocrPlainText(text);
}

/** All `==highlight==` become one cloze group (c1), ready for the panels. */
export function ocrToCloze(text: string): string {
    return highlightToCloze(text, 1);
}

/**
 * Permanent OCR notes, one file per image card at `fakecard/ocr/<card id>.md`.
 *
 * Cached in memory so synchronous paths (answer-time breakdown, similarity
 * scoring, Browse search) can read them without an async vault read; the cache
 * follows vault events and explicit saves.
 */
export class OcrCache {
    private texts = new Map<string, string>();

    constructor(private plugin: FakeCardPlugin) {}

    get folder(): string {
        return normalizePath(`${this.plugin.store.folder}/ocr`);
    }

    path(cardId: string): string {
        return normalizePath(`${this.folder}/${cardId}.md`);
    }

    get(cardId: string): string {
        return this.texts.get(cardId) ?? '';
    }

    all(): ReadonlyMap<string, string> {
        return this.texts;
    }

    async load(): Promise<void> {
        this.texts.clear();
        const folder = this.plugin.app.vault.getAbstractFileByPath(this.folder);
        if (!(folder instanceof TFolder)) return;
        for (const child of folder.children) {
            if (!(child instanceof TFile) || child.extension !== 'md') continue;
            this.texts.set(child.basename, (await this.plugin.app.vault.cachedRead(child)).trim());
        }
    }

    listen(): void {
        const isOcrFile = (path: string): boolean =>
            path.startsWith(`${this.folder}/`) && path.endsWith('.md');
        const app = this.plugin.app;
        this.plugin.registerEvent(app.vault.on('create', (file) => {
            if (file instanceof TFile && isOcrFile(file.path)) {
                void app.vault.cachedRead(file).then((text) => this.texts.set(file.basename, text.trim()));
            }
        }));
        this.plugin.registerEvent(app.vault.on('modify', (file) => {
            if (file instanceof TFile && isOcrFile(file.path)) {
                void app.vault.cachedRead(file).then((text) => this.texts.set(file.basename, text.trim()));
            }
        }));
        this.plugin.registerEvent(app.vault.on('delete', (file) => {
            if (file instanceof TFile && isOcrFile(file.path)) this.texts.delete(file.basename);
        }));
        this.plugin.registerEvent(app.vault.on('rename', (file, oldPath) => {
            if (!(file instanceof TFile)) return;
            if (isOcrFile(oldPath)) this.texts.delete(oldPath.split('/').pop()?.replace(/\.md$/, '') ?? '');
            if (isOcrFile(file.path)) {
                void app.vault.cachedRead(file).then((text) => this.texts.set(file.basename, text.trim()));
            }
        }));
    }

    async read(cardId: string): Promise<string> {
        const file = this.plugin.app.vault.getAbstractFileByPath(this.path(cardId));
        return file instanceof TFile ? (await this.plugin.app.vault.cachedRead(file)).trim() : '';
    }

    async save(cardId: string, text: string): Promise<void> {
        const app = this.plugin.app;
        if (!(app.vault.getAbstractFileByPath(this.folder) instanceof TFolder)) {
            await app.vault.createFolder(this.folder);
        }
        const path = this.path(cardId);
        const existing = app.vault.getAbstractFileByPath(path);
        if (existing instanceof TFile) await app.vault.modify(existing, text);
        else await app.vault.create(path, text);
        this.texts.set(cardId, text.trim());
    }
}
