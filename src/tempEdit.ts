import { type Editor, type EventRef, MarkdownView, Notice, TFile, TFolder, type WorkspaceLeaf, normalizePath } from 'obsidian';
import type { CardRecord } from './card';
import type FakeCardPlugin from '../main';
import {
    clozeGroups,
    moveHolesToGroup,
    parseCloze,
    wrapBlockLines,
    wrapOrMoveSelectionToGroup,
    wrapSelection,
} from './cloze';
import { confirmClozeGroupMove } from './clozeGroupPrompt';
import { openDeckManagerModal } from './deckPrompt';
import { deckDisplayName } from './decks';
import { extractClozeScopeRanges } from './rules';
import { joinQa, splitQa } from './qaDoc';
import { syncClozeGroup } from './sourceSync';
import { parseTags } from './ui';
import { formatStudyNotes, parseStudyNotes } from './studyNotesDoc';
import { renderCardStudyTools } from './studyNotesEditor';
import { tt, ttf } from './i18n';

/** The card fields an editor split can hold. `qa` is both sides at once. */
export type EditableField = 'front' | 'back' | 'clozeText' | 'markdown' | 'mapText' | 'qa' | 'studyNotes';

/** File name suffix per field: `<card id>-<suffix>.md`. */
const SUFFIX: Record<EditableField, string> = {
    front: 'front',
    back: 'back',
    clozeText: 'cloze',
    markdown: 'note',
    mapText: 'map',
    qa: 'qa',
    studyNotes: 'notes',
};

/**
 * Leftovers younger than this may be another window's live draft: every
 * keystroke refreshes mtime, so only genuinely dead files look this old.
 */
const STALE_AFTER_MS = 10 * 60 * 1000;

interface Session {
    card: CardRecord;
    field: EditableField;
    file: TFile;
    /** Our bar in the view header: the field name and the cloze tools. */
    header: HTMLElement | null;
    /** The view container carrying the "hide the card id" class. */
    shell: HTMLElement | null;
    deleteRef: EventRef;
    renameRef: EventRef;
    /** Registered once the file is actually open; null before that. */
    layoutRef: EventRef | null;
    /** Opens the card panel again when the user asks to go back. */
    returnToPanel: (() => void) | null;
    /** The leaf the editor was opened from (review, browse, note...). */
    returnLeaf: WorkspaceLeaf | null;
    /** Called once when the split session ends; true when a panel will follow. */
    onClosed: ((returningToPanel: boolean) => void) | null;
    /** Keeps a missing Q&A divider from producing a notice on every keystroke. */
    missingSeparatorNotified: boolean;
    /** Same guard for the two study-note section headings. */
    missingStudyHeadingsNotified: boolean;
    /** A new child card: text is handed back instead of written to a stored card. */
    draft: DraftEditorCallbacks | null;
    /** File-created cloze drafts contain several independent card scopes. */
    clozeScope: 'full' | 'file';
    /** DOM listeners registered for the toolbar, removed with the session. */
    cleanup: Array<() => void>;
}

export interface DraftEditorCallbacks {
    /** Called once when the draft is explicitly committed with Done or Back. */
    onText: (text: string, final: boolean) => void | Promise<void>;
}

/**
 * Edit one card field in a real Obsidian editor.
 *
 * The field is written to a scratch note inside the plugin's own folder and
 * opened in a split, so the editor is Obsidian's own: live preview, wiki links,
 * math, embeds, other plugins - everything a note gets, which a textarea in a
 * modal can never have. Changes are staged in the scratch note and only written
 * on Done or Back to panel; closing the split with its X discards them.
 *
 * The card stays the source of truth: the note is scratch space, never part of
 * the library. Closed scratch notes are left for the startup sweep (and the
 * manual cleanup action) so linter-style plugins can never race their deletion.
 */
export class TempEditor {
    private sessions = new Map<string, Session>();
    /** The split the previous field was opened in, reused while it holds one. */
    private lastLeaf: WorkspaceLeaf | null = null;

    constructor(private plugin: FakeCardPlugin) {}

    private get app() {
        return this.plugin.app;
    }

    private get folderPath(): string {
        // A dot-folder would keep these out of sight, but Obsidian does not put
        // hidden paths in the vault index - and `openFile` needs a file from
        // that index. So the folder is visible and simply short-lived.
        return normalizePath(`${this.plugin.store.folder}/editing`);
    }

    /**
     * Open `field` of `card` in a split. The caller has already persisted the
     * panel's current text into the card, so the file starts from what was on
     * screen rather than from something older.
     */
    /** `line` walks the caret to that source line once the split is up. */
    async open(
        card: CardRecord,
        field: EditableField,
        line?: number,
        returnToPanel?: () => void,
        onClosed?: (returningToPanel: boolean) => void,
    ): Promise<void> {
        const origin = this.captureOriginLeaf();
        try {
            await this.openField(card, field, line, returnToPanel, onClosed, undefined, 'full', origin);
        } catch (error) {
            // Nothing else would report this: the split simply never appears.
            console.error('[fakecard] could not open the editor', error);
            new Notice(ttf('Could not open the editor: {message}', { message: `${error}` }));
            onClosed?.(false);
        }
    }

    /**
     * Open a field for a card that does not exist in the store yet. The text
     * comes back through `draft.onText`; the caller decides when to save.
     */
    async openDraft(
        card: CardRecord,
        field: 'qa' | 'clozeText' | 'markdown' | 'mapText',
        draft: DraftEditorCallbacks,
        onClosed?: (returningToPanel: boolean) => void,
        clozeScope: 'full' | 'file' = 'full',
    ): Promise<void> {
        const origin = this.captureOriginLeaf();
        try {
            await this.openField(card, field, undefined, undefined, onClosed, draft, clozeScope, origin);
        } catch (error) {
            console.error('[fakecard] could not open the draft editor', error);
            new Notice(ttf('Could not open the editor: {message}', { message: `${error}` }));
            onClosed?.(false);
        }
    }

    private async openField(
        card: CardRecord,
        field: EditableField,
        line?: number,
        returnToPanel?: () => void,
        onClosed?: (returningToPanel: boolean) => void,
        draft?: DraftEditorCallbacks,
        clozeScope: 'full' | 'file' = 'full',
        originLeaf: WorkspaceLeaf | null = null,
    ): Promise<void> {
        const folder = this.folderPath;
        if (!(this.app.vault.getAbstractFileByPath(folder) instanceof TFolder)) {
            await this.app.vault.createFolder(folder);
        }

        const path = normalizePath(`${folder}/${card.id}-${SUFFIX[field]}.md`);

        // Already open: focus it instead of starting a second session for it. A
        // session without a leaf yet is still opening - leave it alone.
        if (this.sessions.has(path)) {
            const session = this.sessions.get(path);
            if (session && returnToPanel) session.returnToPanel = returnToPanel;
            if (session && onClosed) session.onClosed = onClosed;
            if (session && originLeaf) session.returnLeaf = originLeaf;
            const leaf = this.findLeaf(path);
            if (leaf) this.app.workspace.setActiveLeaf(leaf, { focus: true });
            return;
        }

        const text = this.read(card, field);
        const existing = this.app.vault.getAbstractFileByPath(path);
        let opened: TFile;
        if (existing instanceof TFile) {
            // A crashed session's draft: the card is the truth, not the corpse.
            await this.app.vault.modify(existing, text);
            opened = existing;
        } else {
            opened = await this.app.vault.create(path, text);
        }

        const session: Session = {
            // Existing cards are snapshots: deck/tag edits must not mutate the
            // store's cached object before the user presses Done. A draft keeps
            // its reference because the caller reads the chosen metadata back.
            card: draft ? card : { ...card, tags: [...(card.tags ?? [])] },
            field,
            file: opened,
            header: null,
            shell: null,
            deleteRef: this.app.vault.on('delete', (gone) => {
                if (gone.path === path) void this.finish(path, false, undefined, false, false);
            }),
            renameRef: this.app.vault.on('rename', (file, oldPath) => {
                if (oldPath !== path) return;
                // The name is ours; a rename means the session is over. Closing
                // the scratch file is not an explicit save, so keep the card.
                void this.finish(path, true, file.path, false, false);
            }),
            layoutRef: null,
            returnToPanel: returnToPanel ?? null,
            returnLeaf: originLeaf,
            onClosed: onClosed ?? null,
            missingSeparatorNotified: false,
            missingStudyHeadingsNotified: false,
            draft: draft ?? null,
            clozeScope,
            cleanup: [],
        };
        this.sessions.set(path, session);

        const leaf = await this.leafFor(opened);
        // Land on the line that was clicked in the preview, not line 1.
        if (line !== undefined && leaf.view instanceof MarkdownView) {
            const editor = leaf.view.editor;
            const at = Math.max(0, Math.min(line, editor.lineCount() - 1));
            editor.setCursor({ line: at, ch: 0 });
            editor.scrollIntoView({ from: { line: at, ch: 0 }, to: { line: at, ch: 0 } }, true);
        }
        this.attachHeader(session, leaf, path);

        // Watch for the split going away only now: the layout-changing events
        // that opening it fires would otherwise look like a close.
        session.layoutRef = this.app.workspace.on('layout-change', () => {
            // The X button is a cancel. Only Done / Back to panel commit.
            if (!this.findLeaf(path)) void this.finish(path, true, undefined, false, false);
        });
    }

    /**
     * Delete scratch notes that no live session owns: closed splits, crashes,
     * or leftovers from another window. Runs once after the layout is up, so
     * cleanup never races a Linter read of a just-closed active leaf.
     */
    async sweep(): Promise<void> {
        const folder = this.app.vault.getAbstractFileByPath(this.folderPath);
        if (!(folder instanceof TFolder)) return;
        const cutoff = Date.now() - STALE_AFTER_MS;
        for (const child of [...folder.children]) {
            if (!(child instanceof TFile)) continue;
            // Only our own naming; anything else in there is the user's.
            if (!/-(front|back|cloze|map|note|qa|notes)\.md$/.test(child.name)) continue;
            if (this.sessions.has(child.path)) continue;
            if (child.stat.mtime > cutoff) continue;
            try {
                // Trash rather than delete: it honours the user's deletion
                // preference, and a scratch note is disposable either way.
                await this.app.fileManager.trashFile(child);
            } catch {
                // Locked or already gone - the next startup tries again.
            }
        }
    }

    /**
     * The bar at the top of the note being edited.
     *
     * It says which field this is - the file name is a card id, so the big
     * inline title is hidden, nothing on screen invites renaming it - and for a
     * cloze body it carries the tools that are not typing: wrap the selection
     * in a hole, open a new group, take a hole out again. They act on the
     * editor's own selection, exactly like the panel's buttons did.
     */
    private attachHeader(session: Session, leaf: WorkspaceLeaf, path: string): void {
        const view = leaf.view;
        if (!(view instanceof MarkdownView)) return;

        view.containerEl.addClass('fakecard-scratch');
        session.shell = view.containerEl;

        const bar = createDiv({ cls: 'fakecard-editor-toolbar' });
        bar.createSpan({
            cls: 'fakecard-editor-title',
            text: session.field === 'studyNotes'
                ? tt('Study notes')
                : session.field === 'clozeText'
                    ? tt('Cloze text')
                    : session.field === 'markdown'
                        ? tt('Note')
                        : session.field === 'mapText'
                            ? tt('Mind map')
                            : session.field === 'qa'
                                ? tt('Q&A')
                                : session.field === 'front'
                                    ? (session.card.type === 'read' ? tt('Reading text') : tt('Question'))
                                    : tt('Answer'),
        });

        this.addMetaTools(bar, session);
        if (session.field === 'clozeText' || session.field === 'mapText') {
            this.addClozeTools(bar, view, path, session);
        }
        if (session.field === 'qa') {
            bar.createSpan({
                cls: 'fakecard-editor-hint',
                text: tt('Question above the divider, answer below it. Keep the divider.'),
            });
        }
        if (session.field === 'studyNotes') {
            bar.createSpan({
                cls: 'fakecard-editor-hint',
                text: tt('Recall path above the second heading, differentiation point below it. Keep both headings.'),
            });
        }
        const actions = bar.createDiv({ cls: 'fakecard-editor-actions' });
        if (session.returnToPanel) {
            const back = actions.createEl('button', {
                cls: 'fakecard-editor-back',
                text: tt('Back to panel'),
                attr: { type: 'button' },
            });
            back.addEventListener('click', () => {
                void this.returnToPanel(session, path);
            });
        }
        const done = actions.createEl('button', {
            cls: 'mod-cta fakecard-editor-done',
            text: tt('Done'),
            attr: { type: 'button' },
        });
        done.addEventListener('click', () => {
            void this.complete(path);
        });

        // A row of its own, right under the view header: part of the layout, so
        // it never floats over the text or hides behind anything.
        const header = view.containerEl.querySelector<HTMLElement>('.view-header');
        if (header) header.insertAdjacentElement('afterend', bar);
        else view.containerEl.prepend(bar);
        session.header = bar;
    }

    /** Deck and tags, so editing a card does not need the old modal. */
    private addMetaTools(bar: HTMLElement, session: Session): void {
        // The map panel already owns deck/tags and study tools; a second
        // control here would compete with it while the outline is open beside
        // the panel.
        if (session.field === 'mapText') return;
        // The study-notes field already edits these; don't duplicate its
        // editor button inside itself. A draft has no saved card yet.
        if (session.field === 'studyNotes' || session.draft) return;
        const deck = bar.createEl('select', {
            cls: 'dropdown fakecard-editor-deck',
            attr: {
                'aria-label': tt('Deck'),
                title: tt('Deck'),
            },
        });
        const tags = bar.createEl('input', {
            cls: 'fakecard-editor-tags',
            attr: {
                type: 'text',
                'aria-label': tt('Tags'),
                placeholder: tt('Tags'),
                title: tt('Tags'),
            },
        });
        tags.value = (session.card.tags ?? []).join(', ');

        const setDeckOptions = (decks: string[], current: string): void => {
            const names = decks.includes(current) ? decks : [current, ...decks];
            deck.empty();
            for (const name of names) {
                const entry = deck.createEl('option');
                entry.value = name;
                entry.textContent = deckDisplayName(name);
            }
            deck.value = names.includes(current) ? current : (names[0] ?? 'default');
        };
        setDeckOptions([session.card.deck || 'default'], session.card.deck || 'default');

        void this.plugin.store.loadDecks().then((decks) => {
            if (!deck.isConnected) return;
            setDeckOptions(decks, session.card.deck || 'default');
        }).catch(() => {
            // Keep the current deck; the toolbar still works offline.
        });

        bar.createEl('button', {
            cls: 'fakecard-editor-deck-manage',
            text: tt('Manage decks'),
            attr: { title: tt('Manage decks') },
        }).addEventListener('click', () => {
            openDeckManagerModal(this.app, this.plugin, {
                selected: session.card.deck || 'default',
                onChange: (change) => {
                    if (!deck.isConnected) return;
                    setDeckOptions(change.decks, change.selected);
                    session.card.deck = deck.value || 'default';
                },
            });
        });

        deck.addEventListener('change', () => {
            session.card.deck = deck.value || 'default';
        });
        const readTags = (): void => {
            session.card.tags = parseTags(tags.value);
        };
        tags.addEventListener('input', readTags);
        tags.addEventListener('change', readTags);

        // Study notes belong to the card, not to one edited field; expose the
        // editing entry right in the editing page toolbar.
        if (!session.draft) {
            const studyTools = renderCardStudyTools(
                bar,
                this.app,
                this.plugin,
                session.card,
            );
            studyTools.addClass('fakecard-editor-study-tools');
        }
    }

    /** Persist only deck/tags, on the explicit commit path. */
    private async saveMeta(session: Session): Promise<void> {
        if (session.draft) return;
        const card = (await this.plugin.store.list()).find((entry) => entry.id === session.card.id);
        if (!card) return;
        const deck = session.card.deck || 'default';
        const tags = session.card.tags ?? [];
        let changed = false;
        if (card.deck !== deck) {
            card.deck = deck;
            changed = true;
        }
        if (JSON.stringify(card.tags ?? []) !== JSON.stringify(tags)) {
            card.tags = tags;
            changed = true;
        }
        if (!changed) return;
        card.updated = new Date().toISOString();
        await this.plugin.store.save(card);
    }

    /** Wrap / new group / remove / move, acting on the editor's selection. */
    private addClozeTools(
        bar: HTMLElement,
        view: MarkdownView,
        path: string,
        session: Session,
    ): void {
        const select = bar.createEl('select', { cls: 'dropdown' });

        const fill = (keep?: number): void => {
            const max = Math.max(1, ...clozeGroups(view.editor.getValue()));
            select.empty();
            for (let group = 1; group <= max; group++) {
                const option = select.createEl('option');
                option.value = String(group);
                option.textContent = `c${group}`;
            }
            select.value = String(keep && keep <= max ? keep : max);
        };
        fill();

        // The leaf can be switched to another note before this bar is removed,
        // so every action re-checks what it is pointing at.
        const editor = (): Editor | null => (view.file?.path === path ? view.editor : null);

        const read = (target: Editor): { from: number; to: number; value: string } => ({
            from: target.posToOffset(target.getCursor('from')),
            to: target.posToOffset(target.getCursor('to')),
            value: target.getValue(),
        });

        const wrap = (group: number | 'new'): void => {
            const target = editor();
            if (!target) return;
            const { from, to, value } = read(target);
            if (from === to) {
                new Notice(tt('Select some text first.'));
                return;
            }
            const wanted = group === 'new' ? Math.max(0, ...clozeGroups(value)) + 1 : group;

            if (value.slice(from, to).includes('\n')) {
                // Several blocks: one hole per line, or the markers end up
                // inside the braces and neither the list nor the hole renders.
                const block = wrapBlockLines(value, from, to, wanted);
                target.replaceRange(block.text, target.offsetToPos(block.from), target.offsetToPos(block.to));
                target.setCursor(target.offsetToPos(block.from + block.text.length));
            } else {
                const result = wrapSelection(value, from, to, wanted);
                target.replaceSelection(result.text.slice(from, result.caret));
                target.setCursor(target.offsetToPos(result.caret));
            }
            fill(wanted);
        };

        const scopeImpact = (
            value: string,
            from: number,
            to: number,
            group: number,
            operation: 'move' | 'wrap',
        ): { newGroup: boolean; emptiedGroups: number[] } | null => {
            if (session.clozeScope !== 'file') return null;
            const range = extractClozeScopeRanges(value).find((entry) =>
                from >= entry.from && from <= entry.to);
            if (!range) return null;
            // A selection ending in trailing whitespace still belongs to this
            // card; one that reaches the next card's content does not.
            if (to > range.to && value.slice(range.to, to).trim().length > 0) return null;
            const localFrom = Math.max(0, Math.min(range.to - range.from, from - range.from));
            const localTo = Math.max(localFrom, Math.min(range.to - range.from, to - range.from));
            const localText = value.slice(range.from, range.to);
            const local = operation === 'move'
                ? moveHolesToGroup(localText, localFrom, localTo, group)
                : wrapOrMoveSelectionToGroup(localText, localFrom, localTo, group);
            return { newGroup: local.newGroup, emptiedGroups: local.emptiedGroups };
        };

        const applyMove = (
            target: Editor,
            result: ReturnType<typeof moveHolesToGroup>,
            group: number,
            impact: { newGroup: boolean; emptiedGroups: number[] } | null,
        ): void => {
            const effective = impact ? { ...result, ...impact } : result;
            confirmClozeGroupMove(this.app, effective, group, () => {
                if (result.edits.length > 0) {
                    target.transaction({
                        changes: result.edits.map((edit) => ({
                            from: target.offsetToPos(edit.from),
                            to: target.offsetToPos(edit.to),
                            text: edit.text,
                        })),
                    });
                }
                target.setCursor(target.offsetToPos(result.caret));
                fill(group);
            });
        };

        const move = (group: number): void => {
            const target = editor();
            if (!target) return;
            const { from, to, value } = read(target);
            const result = moveHolesToGroup(value, from, to, group);
            if (result.changed === 0) {
                new Notice(tt('Put the cursor inside a cloze hole.'));
                return;
            }
            applyMove(target, result, group, scopeImpact(value, from, to, group, 'move'));
        };

        bar.createEl('button', { text: tt('Wrap selection') })
            .addEventListener('click', () => wrap(Number.parseInt(select.value, 10) || 1));
        bar.createEl('button', { text: tt('Move hole to group') })
            .addEventListener('click', () => move(Number.parseInt(select.value, 10) || 1));
        bar.createEl('button', { text: tt('New group') })
            .addEventListener('click', () => wrap('new'));
        bar.createEl('button', { text: tt('Remove cloze') })
            .addEventListener('click', () => {
                const target = editor();
                if (!target) return;
                const { from, to, value } = read(target);
                const holes = parseCloze(value).filter((hole) => hole.to > from && hole.from < to);
                if (holes.length === 0) {
                    new Notice(tt('No cloze mask at the cursor.'));
                    return;
                }
                target.transaction({
                    changes: holes.map((hole) => ({
                        from: target.offsetToPos(hole.from),
                        to: target.offsetToPos(hole.to),
                        text: hole.text,
                    })),
                });
                fill();
            });

        const syncGroup = (): void => {
            const target = editor();
            if (!target) return;
            const at = target.posToOffset(target.getCursor('from'));
            const hole = parseCloze(target.getValue()).find((entry) => at >= entry.from && at <= entry.to);
            if (hole) select.value = String(hole.group);
        };
        const onKeyDown = (event: KeyboardEvent): void => {
            if (!event.ctrlKey || !event.altKey || event.metaKey) return;
            const focus = event.target as HTMLElement | null;
            if (!focus || !view.containerEl.contains(focus)) return;
            // The same bar now holds deck/tags controls; their own keyboard
            // use must not move a cloze behind them.
            if (focus.closest('input, select, textarea')) return;
            const match = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)
                ?? /^([1-9])$/.exec(event.key);
            if (!match) return;
            const target = editor();
            if (!target) return;
            const { from, to, value } = read(target);
            const group = Number(match[1]);
            const result = wrapOrMoveSelectionToGroup(value, from, to, group);
            if (result.changed === 0) return;
            event.preventDefault();
            applyMove(target, result, group, scopeImpact(value, from, to, group, 'wrap'));
        };
        view.containerEl.addEventListener('keyup', syncGroup);
        view.containerEl.addEventListener('mouseup', syncGroup);
        view.containerEl.addEventListener('keydown', onKeyDown, true);
        session.cleanup.push(() => {
            view.containerEl.removeEventListener('keyup', syncGroup);
            view.containerEl.removeEventListener('mouseup', syncGroup);
            view.containerEl.removeEventListener('keydown', onKeyDown, true);
        });
    }

    /**
     * Delete scratch notes that no live session owns - the manual version of
     * the startup sweep, without its age guard (the user asked for this one).
     * Returns how many files went away.
     */
    async cleanup(): Promise<number> {
        const folder = this.app.vault.getAbstractFileByPath(this.folderPath);
        if (!(folder instanceof TFolder)) return 0;
        let removed = 0;
        for (const child of [...folder.children]) {
            if (!(child instanceof TFile)) continue;
            if (!/-(front|back|cloze|map|note|qa|notes)\.md$/.test(child.name)) continue;
            if (this.sessions.has(child.path)) continue;
            try {
                await this.app.fileManager.trashFile(child);
                removed++;
            } catch {
                // Locked or already gone - the startup sweep tries again.
            }
        }
        return removed;
    }

    /** Plugin unload: discard open edits, then drop the scratch files. */
    async flushAll(): Promise<void> {
        for (const path of [...this.sessions.keys()]) {
            await this.finish(path, true, undefined, false, false);
        }
    }

    /** Explicit toolbar finish: save/finalize, then close the scratch split. */
    async complete(path: string): Promise<void> {
        if (!this.sessions.has(path)) return;
        await this.finish(path, true, undefined, false, true);
    }

    /** Save, close the split, then let the caller reopen the card panel. */
    private async returnToPanel(session: Session, path: string): Promise<void> {
        const callback = session.returnToPanel;
        if (!callback) return;
        session.returnToPanel = null;
        await this.finish(path, true, undefined, true, true);
        callback();
    }

    private read(card: CardRecord, field: EditableField): string {
        if (field === 'qa') {
            return joinQa(
                typeof card.front === 'string' ? card.front : '',
                typeof card.back === 'string' ? card.back : '',
            );
        }
        if (field === 'studyNotes') return formatStudyNotes(card);
        if (field === 'markdown') return typeof card.front === 'string' ? card.front : '';
        if (field === 'mapText') return typeof card.mapText === 'string' ? card.mapText : '';
        const value = card[field];
        return typeof value === 'string' ? value : '';
    }

    /**
     * The leaf to return to after closing a scratch editor.
     *
     * The review page, Browse or note that opened the editor is remembered and
     * activated again; only when it no longer exists do we fall back to any
     * real Markdown leaf and then any other leaf. This keeps another open note
     * from stealing focus when the scratch tab closes.
     */
    private captureOriginLeaf(): WorkspaceLeaf | null {
        const leaf = this.app.workspace.getMostRecentLeaf();
        if (!leaf) return null;
        const view = leaf.view;
        if (!view || view.getViewType() === 'empty') return null;
        const prefix = `${this.folderPath}/`;
        if (view instanceof MarkdownView && (view.file?.path ?? '').startsWith(prefix)) return null;
        return leaf;
    }

    /** Move focus off the scratch leaf before detaching it, so plugins that
     * react to active-leaf-change read a real note instead of the closed draft. */
    private activateSiblingLeaf(
        exclude: WorkspaceLeaf | null,
        preferred: WorkspaceLeaf | null = null,
    ): void {
        const prefix = `${this.folderPath}/`;
        const candidates: WorkspaceLeaf[] = [];
        this.app.workspace.iterateAllLeaves((leaf) => {
            if (leaf === exclude) return;
            const view = leaf.view;
            if (view instanceof MarkdownView && (view.file?.path ?? '').startsWith(prefix)) return;
            if (!view || view.getViewType() === 'empty') return;
            candidates.push(leaf);
        });
        const remembered = preferred && candidates.includes(preferred) ? preferred : null;
        const target = remembered
            ?? candidates.find((leaf) => leaf.view instanceof MarkdownView)
            ?? candidates[0];
        if (target) this.app.workspace.setActiveLeaf(target, { focus: false });
    }

    private findLeaf(path: string): WorkspaceLeaf | null {
        // Every window, not just the main one: a note dragged into a popout is
        // still being edited there.
        const leaves: WorkspaceLeaf[] = [];
        this.app.workspace.iterateAllLeaves((leaf) => {
            const view = leaf.view;
            if (view instanceof MarkdownView && view.file?.path === path) leaves.push(leaf);
        });
        return leaves[0] ?? null;
    }

    /** A split holding a scratch note - reused instead of piling up panes. */
    private async leafFor(file: TFile): Promise<WorkspaceLeaf> {
        const prefix = `${this.folderPath}/`;
        const current = this.lastLeaf;
        const view = current?.view;
        if (current && view instanceof MarkdownView && (view.file?.path ?? '').startsWith(prefix)) {
            await current.openFile(file);
            return current;
        }
        const leaf = this.app.workspace.getLeaf('split');
        await leaf.openFile(file);
        this.lastLeaf = leaf;
        return leaf;
    }

    /**
     * Put the editor's text into the card - the only place data is stored.
     *
     * The full sync runs only for the explicit commit; a closed split never
     * reaches this method.
     */
    private async apply(session: Session, raw: string, final: boolean): Promise<void> {
        const text = raw.replace(/\r\n/g, '\n');
        const { field } = session;

        // A child draft has no stored card to update: hand the text back and
        // let the caller create the child only on the explicit commit.
        if (session.draft) {
            if (field === 'qa' && !splitQa(text)) {
                if (!session.missingSeparatorNotified) {
                    session.missingSeparatorNotified = true;
                    new Notice(tt('The Q&A divider is missing; the answer was not saved.'));
                }
                return;
            }
            session.missingSeparatorNotified = false;
            await session.draft.onText(text, final);
            return;
        }

        // Raw file drafts exist only until the caller turns them into cards.
        if (field === 'markdown') return;

        // The card may have moved on since the split opened (rated in another
        // pane, synced from elsewhere). Write into the stored copy, never into
        // the snapshot, or an old FSRS state would come back with the text.
        const card = (await this.plugin.store.list()).find((entry) => entry.id === session.card.id);
        if (!card) return;

        if (field === 'qa') {
            const parts = splitQa(text);
            if (!parts) {
                if (!session.missingSeparatorNotified) {
                    session.missingSeparatorNotified = true;
                    new Notice(tt('The Q&A divider is missing; the answer was not saved.'));
                }
                return;
            }
            session.missingSeparatorNotified = false;
            if (card.front === parts.front && card.back === parts.back) return;
            card.front = parts.front;
            card.back = parts.back;
            card.updated = new Date().toISOString();
            await this.plugin.store.save(card);
            return;
        }

        if (field === 'clozeText') {
            if (final) {
                await syncClozeGroup(this.plugin, card, text);
                return;
            }
            if (card.clozeText === text) return;
            card.clozeText = text;
            card.updated = new Date().toISOString();
            await this.plugin.store.save(card);
            return;
        }

        if (field === 'mapText') {
            if (final) {
                await this.plugin.syncMapGroup(card, text);
                return;
            }
            if (card.mapText === text) return;
            card.mapText = text;
            card.updated = new Date().toISOString();
            await this.plugin.store.save(card);
            return;
        }

        if (field === 'studyNotes') {
            const parts = parseStudyNotes(text);
            if (!parts) {
                if (!session.missingStudyHeadingsNotified) {
                    session.missingStudyHeadingsNotified = true;
                    new Notice(tt('The study-note headings are missing; the notes were not saved.'));
                }
                return;
            }
            session.missingStudyHeadingsNotified = false;
            let changed = false;
            if ('pathPoint' in parts && card.pathPoint !== parts.pathPoint) {
                card.pathPoint = parts.pathPoint;
                changed = true;
            }
            if ('differentiationPoint' in parts
                && card.differentiationPoint !== parts.differentiationPoint) {
                card.differentiationPoint = parts.differentiationPoint;
                changed = true;
            }
            if (!changed) return;
            card.updated = new Date().toISOString();
            await this.plugin.store.save(card);
            return;
        }

        if (card[field] === text) return;
        card[field] = text;
        card.updated = new Date().toISOString();
        await this.plugin.store.save(card);
    }

    /**
     * End a session. `at` is the file's current path when it no longer matches
     * the session key - a renamed scratch note is still the same draft.
     *
     * `commit` is false when the split is closed with its X: the scratch file
     * is cleaned up but the card and its metadata are left exactly as they
     * were. Only Done and Back to panel pass true.
     */
    private async finish(
        path: string,
        removeFile: boolean,
        at?: string,
        returningToPanel = false,
        commit = true,
    ): Promise<void> {
        const session = this.sessions.get(path);
        if (!session) return;
        this.sessions.delete(path);

        this.app.vault.offref(session.deleteRef);
        this.app.vault.offref(session.renameRef);
        if (session.layoutRef) this.app.workspace.offref(session.layoutRef);
        for (const dispose of session.cleanup) dispose();
        session.cleanup.length = 0;
        session.header?.remove();
        const shell = session.shell;
        if (shell) {
            // The same split can already be holding the next field (the leaf is
            // reused): only clear the class when no session still needs it.
            const shared = [...this.sessions.values()].some((other) => other.shell === shell);
            if (!shared) shell.removeClass('fakecard-scratch');
        }

        const file = this.app.vault.getAbstractFileByPath(at ?? path);
        const live = this.findLeaf(at ?? path);
        if (commit) {
            let text: string | null = null;
            if (live?.view instanceof MarkdownView && live.view.file?.path === (at ?? path)) {
                // The editor buffer is newer than the file while a keystroke
                // is still waiting for Obsidian's own save.
                text = live.view.editor.getValue();
            } else if (file instanceof TFile) {
                try {
                    text = await this.app.vault.read(file);
                } catch {
                    // Already gone; the last committed text is the newest.
                }
            }
            if (text !== null) await this.apply(session, text.trim(), true);
            await this.saveMeta(session);
            this.plugin.notifyCardEdited();
        }
        if (removeFile) {
            if (live) {
                this.activateSiblingLeaf(live, session.returnLeaf);
                // Let the active-leaf-change handlers settle on the real note
                // before this leaf disappears.
                await new Promise((resolve) => window.setTimeout(resolve, 60));
                // Drop the view. The scratch file itself is kept until the
                // startup sweep / manual cleanup: Linter and similar plugins can
                // still read it asynchronously after the active leaf changes, and
                // deleting it here produced repeated ENOENT errors.
                live.detach();
                if (this.lastLeaf === live) this.lastLeaf = null;
                await new Promise((resolve) => window.setTimeout(resolve, 100));
            } else {
                // Closed with its X: layout-change already removed the leaf, so
                // restore the originating page instead of leaving focus wherever
                // Obsidian happened to land.
                this.activateSiblingLeaf(null, session.returnLeaf);
            }
        }
        const onClosed = session.onClosed;
        session.onClosed = null;
        onClosed?.(returningToPanel);
    }
}
