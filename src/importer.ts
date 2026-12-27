import { App, Modal, Notice, TFile, normalizePath } from 'obsidian';
import { importApkg } from './ankiImport';
import type { CardImage, CardRecord } from './card';
import { tt, ttf } from './i18n';
import { findSourceSnapshot, normalizeSourceText } from './sourceLocate';
import type FakeCardPlugin from '../main';

/**
 * Import entry points: clipboard JSON (from any external AI), the URL scheme,
 * and Anki .apkg files. All of them funnel into store.save - a preview is only
 * skipped because the JSON itself is the preview.
 */

/** Text from an unknown JSON field; anything else becomes an empty string. */
function asText(value: unknown): string {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    return '';
}

/** Read JSON from the clipboard and import it. */
export async function importFromClipboard(plugin: FakeCardPlugin): Promise<void> {
    try {
        const text = await navigator.clipboard.readText();
        if (!text.trim()) {
            new Notice(tt('The clipboard is empty.'));
            return;
        }
        const count = await importCardJson(plugin, text);
        new Notice(ttf('Imported {count} card(s).', { count }));
    } catch {
        new Notice(tt('Could not read the clipboard.'));
    }
}

/**
 * Asked before an .apkg import rewrites cards the library already has.
 *
 * Re-importing a deck is the whole point of carrying Anki's history over, but
 * it replaces whatever was reviewed inside this plugin, so it gets a prompt of
 * its own instead of happening silently.
 */
class AnkiDuplicateModal extends Modal {
    private answer: ((choice: 'overwrite' | 'skip' | 'cancel') => void) | null = null;

    constructor(
        app: App,
        private duplicates: number,
        private withHistory: number,
    ) {
        super(app);
    }

    ask(): Promise<'overwrite' | 'skip' | 'cancel'> {
        return new Promise((resolve) => {
            this.answer = resolve;
            this.open();
        });
    }

    private finish(choice: 'overwrite' | 'skip' | 'cancel'): void {
        const resolve = this.answer;
        this.answer = null;
        this.close();
        resolve?.(choice);
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.createEl('h2', { text: tt('This deck is already in the library') });
        contentEl.createEl('p', {
            text: ttf(
                '{duplicates} card(s) match cards that are already here, {withHistory} of them with an Anki schedule. Using the Anki schedule replaces their current progress here; the card text is never changed.',
                { duplicates: this.duplicates, withHistory: this.withHistory },
            ),
        });

        const buttons = contentEl.createDiv({ cls: 'modal-button-container' });
        const useAnki = buttons.createEl('button', { cls: 'mod-cta', text: tt('Use the Anki schedule') });
        useAnki.addEventListener('click', () => this.finish('overwrite'));
        const keep = buttons.createEl('button', { text: tt('Keep the current schedule') });
        keep.addEventListener('click', () => this.finish('skip'));
        const cancel = buttons.createEl('button', { text: tt('Cancel') });
        cancel.addEventListener('click', () => this.finish('cancel'));
    }

    onClose(): void {
        this.contentEl.empty();
        // Esc or a backdrop click counts as cancel.
        const resolve = this.answer;
        this.answer = null;
        resolve?.('cancel');
    }
}

/** Pick an .apkg file and import its notes as cards. */
export function importApkgFile(plugin: FakeCardPlugin): void {
    const input = createEl('input');
    input.type = 'file';
    input.accept = '.apkg';
    input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return;
        new Notice(tt('Reading Anki deck…'));
        void file.arrayBuffer().then(async (buffer) => {
            const sourcePath = plugin.app.workspace.getActiveFile()?.path ?? '';
            const result = await importApkg(plugin, buffer, sourcePath, {
                onDuplicates: ({ duplicates, withHistory }) => (
                    new AnkiDuplicateModal(plugin.app, duplicates, withHistory).ask()
                ),
            });
            if (result.cancelled) return;
            if (result.error) {
                new Notice(ttf('Anki import failed: {error}', { error: result.error ?? '' }));
                return;
            }
            new Notice(ttf(
                'Imported {qa} Q&A, {cloze} cloze and {image} image card(s), updated {updated}, skipped {skipped}.',
                {
                    qa: result.qa,
                    cloze: result.cloze,
                    image: result.image,
                    updated: result.updated,
                    skipped: result.skipped + result.duplicates,
                },
            ));
        });
    };
    input.click();
}

function firstText(...values: unknown[]): string | undefined {
    for (const value of values) {
        if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return undefined;
}

export interface ImportSourceHints {
    path?: string;
    text?: string;
    heading?: string;
}

/**
 * Source fields an AI/tool may attach to a card. Alongside the documented
 * `sourcePath` / `sourceText`, accept the `source` object of exported cards and
 * the aliases tools commonly produce, so AI cards can still be linked back to
 * the note they were made from.
 */
export function importSourceHints(raw: Record<string, unknown>): ImportSourceHints {
    const nested = raw.source && typeof raw.source === 'object' && !Array.isArray(raw.source)
        ? raw.source as Record<string, unknown>
        : undefined;
    return {
        path: firstText(
            raw.sourcePath,
            raw.sourceFile,
            raw.sourceNote,
            raw.notePath,
            raw.noteFile,
            typeof raw.source === 'string' ? raw.source : undefined,
            nested?.path,
            nested?.file,
            nested?.sourcePath,
            nested?.note,
        ),
        text: firstText(
            raw.sourceText,
            raw.sourceQuote,
            raw.sourceSnapshot,
            raw.sourceExcerpt,
            raw.originalText,
            nested?.snapshot,
            nested?.text,
            nested?.sourceText,
            nested?.quote,
            nested?.excerpt,
        ),
        heading: firstText(raw.sourceHeading, nested?.heading),
    };
}

/** Turn `[[note#section|alias]]`, `note.md` or a bare name into a path hint. */
export function cleanNoteReference(value: string): string {
    let text = value.trim();
    if (!text) return '';
    const wiki = /^!?\[\[([\s\S]+)\]\]$/.exec(text);
    if (wiki) text = wiki[1];
    const markdown = /^\[[^\]]*\]\(([^)]+)\)$/.exec(text);
    if (markdown) text = markdown[1];
    text = text.split('|')[0];
    const anchor = text.indexOf('#');
    if (anchor >= 0) text = text.slice(0, anchor);
    return text.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '').trim();
}

function resolveImportedNotePath(plugin: FakeCardPlugin, rawPath: string | undefined): string {
    if (!rawPath) return '';
    const cleaned = cleanNoteReference(rawPath);
    if (!cleaned) return '';
    const vault = plugin.app.vault;
    const direct = vault.getAbstractFileByPath(cleaned);
    if (direct instanceof TFile && direct.path.toLowerCase().endsWith('.md')) return direct.path;
    if (!/\.md$/i.test(cleaned)) {
        const withExtension = vault.getAbstractFileByPath(`${cleaned}.md`);
        if (withExtension instanceof TFile) return withExtension.path;
    }
    const lower = cleaned.toLowerCase();
    const bare = lower.replace(/\.md$/i, '');
    const files = typeof vault.getMarkdownFiles === 'function' ? vault.getMarkdownFiles() : [];
    for (const file of files) {
        const path = file.path.toLowerCase();
        const base = (path.split('/').pop() ?? '').replace(/\.md$/i, '');
        if (path === lower
            || path === `${bare}.md`
            || path.endsWith(`/${bare}.md`)
            || path.endsWith(`/${lower}`)
            || base === bare) {
            return file.path;
        }
    }
    return '';
}

function activeNotePath(plugin: FakeCardPlugin): string {
    const file = plugin.app.workspace.getActiveFile();
    return file instanceof TFile && file.path.toLowerCase().endsWith('.md') ? file.path : '';
}

/**
 * Import cards from JSON produced by ANY external AI/tool:
 *
 *   [ { "type": "qa", "front": "...", "back": "...",
 *       "sourcePath": "folder/note.md", "sourceText": "original excerpt" },
 *     { "type": "cloze", "clozeText": "{{c1::...}}" } ]
 *
 * Optional per-card fields: sourcePath, sourceText (used to place the
 * reading-view badge). `==highlights==` in a cloze body are converted to
 * {{c1::...}} so tools that only know the highlight syntax work too.
 *
 * When a tool omits sourcePath, the active Markdown note is tried first; if
 * that note does not contain the card, the vault's Markdown notes are searched
 * so AI cards can still get their source note and reading-view badge.
 */
export async function importCardJson(plugin: FakeCardPlugin, jsonText: string): Promise<number> {
    const parsed = JSON.parse(jsonText) as unknown;
    const list = Array.isArray(parsed)
        ? parsed
        : (parsed && typeof parsed === 'object' && Array.isArray((parsed as { cards?: unknown }).cards)
            ? (parsed as { cards: unknown[] }).cards
            : [parsed]);

    const libraryPrefix = normalizePath(`${plugin.settings.libraryFolder}/`);
    const noteFiles = (typeof plugin.app.vault.getMarkdownFiles === 'function'
        ? plugin.app.vault.getMarkdownFiles()
        : []).filter((file) => !normalizePath(file.path).startsWith(libraryPrefix));
    const activePath = activeNotePath(plugin);

    // Notes read during this import are cached so a batch does not re-read the
    // same file per card.
    const sourceCache = new Map<string, string>();
    const normalizedCache = new Map<string, string>();
    const discoveredSources: string[] = [];
    const readSource = async (path: string): Promise<string> => {
        if (!path) return '';
        if (sourceCache.has(path)) return sourceCache.get(path)!;
        const file = plugin.app.vault.getAbstractFileByPath(path);
        const content = file instanceof TFile ? await plugin.app.vault.cachedRead(file) : '';
        sourceCache.set(path, content);
        return content;
    };
    const normalizedSource = (path: string, content: string): string => {
        const cached = normalizedCache.get(path);
        if (cached !== undefined) return cached;
        const normalized = normalizeSourceText(content);
        normalizedCache.set(path, normalized);
        return normalized;
    };
    const contentHasText = (path: string, content: string, text: string): boolean => {
        const trimmed = text.trim();
        if (!trimmed) return false;
        if (content.includes(trimmed)) return true;
        const needle = normalizeSourceText(trimmed);
        return needle.length >= 4 && normalizedSource(path, content).includes(needle);
    };
    const matchSnapshot = (
        path: string,
        content: string,
        card: CardRecord,
        sourceText: string | undefined,
    ): string | undefined => {
        const found = findSourceSnapshot(content, card);
        if (found) return found;
        if (sourceText && contentHasText(path, content, sourceText)) return sourceText.trim();
        return undefined;
    };

    /**
     * Fill in a card's source path and snapshot. An explicit valid sourcePath
     * is trusted; otherwise try the active note, previously discovered notes,
     * then search the vault by the card/source excerpt. This is what gives AI
     * cards their 📇 badge even when the JSON omitted sourcePath.
     */
    const attachSource = async (cards: CardRecord[], hints: ImportSourceHints): Promise<void> => {
        if (cards.length === 0) return;
        const first = cards[0];
        const sourceText = hints.text?.trim() || undefined;
        const explicitPath = resolveImportedNotePath(plugin, hints.path);
        let chosenPath = '';
        let chosenSnapshot: string | undefined;

        const tryPath = async (path: string): Promise<boolean> => {
            if (!path) return false;
            const content = await readSource(path);
            if (!content) return false;
            const snapshot = matchSnapshot(path, content, first, sourceText);
            if (!snapshot) return false;
            chosenPath = path;
            chosenSnapshot = snapshot;
            return true;
        };

        if (explicitPath) {
            await tryPath(explicitPath);
            if (!chosenPath) chosenPath = explicitPath;
        } else {
            const candidates: string[] = [];
            const addCandidate = (path: string): void => {
                if (path && !candidates.includes(path)) candidates.push(path);
            };
            addCandidate(activePath);
            for (const path of discoveredSources) addCandidate(path);
            for (const path of candidates) {
                if (await tryPath(path)) break;
            }
            if (!chosenPath) {
                for (const file of noteFiles) {
                    if (candidates.includes(file.path)) continue;
                    const content = await readSource(file.path);
                    if (!content) continue;
                    const snapshot = matchSnapshot(file.path, content, first, sourceText);
                    if (snapshot) {
                        chosenPath = file.path;
                        chosenSnapshot = snapshot;
                        break;
                    }
                }
            }
            if (!chosenPath) chosenPath = activePath || (hints.path ? cleanNoteReference(hints.path) : '');
        }

        if (chosenSnapshot === undefined && sourceText) chosenSnapshot = sourceText;
        if (chosenPath && !discoveredSources.includes(chosenPath)) {
            discoveredSources.unshift(chosenPath);
        }
        for (const card of cards) {
            if (chosenPath) card.source.path = chosenPath;
            if (chosenSnapshot !== undefined) card.source.snapshot = chosenSnapshot;
            if (hints.heading && !card.source.heading) card.source.heading = hints.heading;
        }
    };

    let count = 0;
    for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const raw = item as Record<string, unknown>;
        // Export writes cards as they are, so import has to accept every type
        // it can produce - otherwise a map or an occlusion card comes back as a
        // Q&A card with its content thrown away.
        const type = raw.type === 'cloze'
            ? 'cloze'
            : raw.type === 'map'
                ? 'map'
                : raw.type === 'image'
                    ? 'image'
                    : raw.type === 'read'
                        ? 'read'
                        : 'qa';
        const hints = importSourceHints(raw);
        const sourceText = hints.text;
        const provisionalPath = resolveImportedNotePath(plugin, hints.path)
            || activePath
            || (hints.path ? cleanNoteReference(hints.path) : '');

        if (type === 'cloze') {
            const clozeText = asText(raw.clozeText ?? raw.text).trim();
            if (!clozeText) continue;
            const cards = plugin.createClozeCards(clozeText, provisionalPath, sourceText);
            await attachSource(cards, hints);
            for (const card of cards) {
                if (await plugin.store.save(card)) count++;
            }
        } else if (type === 'map') {
            const mapText = asText(raw.mapText ?? raw.front).trim();
            if (!mapText) continue;
            const cards = plugin.createMapCards(mapText, provisionalPath, sourceText);
            const groupId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            if (Array.isArray(raw.tags)) {
                const tags = raw.tags.map((tag) => asText(tag)).filter(Boolean);
                for (const card of cards) card.tags = [...tags];
            }
            await attachSource(cards, hints);
            for (const card of cards) {
                card.mapGroupId = groupId;
                if (await plugin.store.save(card)) count++;
            }
        } else if (type === 'image') {
            const image = raw.image as { path?: unknown; groups?: unknown } | undefined;
            const path = typeof image?.path === 'string' ? image.path : '';
            if (!path || !Array.isArray(image?.groups)) continue;
            const cards = plugin.createImageCards(image as unknown as CardImage, provisionalPath);
            await attachSource(cards, hints);
            for (const card of cards) {
                if (await plugin.store.save(card)) count++;
            }
        } else if (type === 'read') {
            const front = asText(raw.front ?? raw.text).trim();
            if (!front) continue;
            const card = plugin.createReadingCard(front, provisionalPath);
            await attachSource([card], hints);
            if (await plugin.store.save(card)) count++;
        } else {
            const front = asText(raw.front ?? raw.question).trim();
            const back = asText(raw.back ?? raw.answer).trim();
            if (!front || !back) continue;
            const card: CardRecord = plugin.createQaCard(front, back, provisionalPath);
            await attachSource([card], hints);
            if (await plugin.store.save(card)) count++;
        }
    }
    return count;
}
