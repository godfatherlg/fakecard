/**
 * Downgrade / promotion between regular cards ("father cards") and reading
 * cards ("mother cards").
 *
 * The original card's type-specific fields are kept as a snapshot on the
 * reading card, so promotion restores the original type (including FSRS and
 * review history) unless the reader chose to convert to a cloze card or edited
 * the highlights.
 */
import { App, Modal, Notice } from 'obsidian';
import type FakeCardPlugin from '../main';
import { renderCloze, revealCloze } from './cloze';
import type { CardRecord } from './card';
import { t, tt, ttf } from './i18n';
import type { UiTextKey } from './i18n';
import { backupCards } from './maintenance';
import {
    clozeToHighlights,
    highlightTexts,
    highlightsToCloze,
    qaToReadingText,
    readingScore,
    readingToQa,
    type ReadOrigin,
    type ReadOriginType,
} from './readCard';
import { renderAudioEditor, type AudioEditorHandle } from './audio';
import { openDeckManagerModal } from './deckPrompt';
import { deckDisplayName } from './decks';
import { renderCardStudyTools } from './studyNotesEditor';
import { autoSizeTextarea, bindAutoSize, parseTags } from './ui';

export type PromoteTarget = ReadOriginType;

/** Reading text generated for a card of any type. */
export function readingTextFor(card: CardRecord): string {
    switch (card.type) {
        case 'cloze':
            return clozeToHighlights(card.clozeText ?? card.front);
        case 'map':
            return clozeToHighlights(card.mapText ?? '');
        case 'qa':
            return qaToReadingText(card.front, card.back);
        case 'image':
            return card.image?.path ? `![[${card.image.path}]]` : card.front;
        case 'read':
            return card.front;
    }
}

/** Copy the type-specific fields of a card into an origin snapshot. */
export function readOriginOf(card: CardRecord): ReadOrigin {
    return {
        type: card.type === 'read' ? 'qa' : card.type,
        front: card.front,
        back: card.back,
        clozeText: card.clozeText,
        clozeGroup: card.clozeGroup,
        clozeGroupId: card.clozeGroupId,
        mapText: card.mapText,
        mapGroup: card.mapGroup,
        mapGroupId: card.mapGroupId,
        mapView: card.mapView,
        image: card.image,
        pathPoint: card.pathPoint,
        differentiationPoint: card.differentiationPoint,
    };
}

/** Apply an origin snapshot's type-specific fields onto a card. */
function applyOrigin(card: CardRecord, origin: ReadOrigin): void {
    card.front = origin.front;
    card.back = origin.back;
    card.clozeText = origin.clozeText;
    card.clozeGroup = origin.clozeGroup;
    card.clozeGroupId = origin.clozeGroupId;
    card.mapText = origin.mapText;
    card.mapGroup = origin.mapGroup;
    card.mapGroupId = origin.mapGroupId;
    card.mapView = origin.mapView;
    card.image = origin.image;
    card.pathPoint = origin.pathPoint;
    card.differentiationPoint = origin.differentiationPoint;
}

function clearTypeFields(card: CardRecord): void {
    delete card.clozeText;
    delete card.clozeGroup;
    delete card.clozeGroupId;
    delete card.mapText;
    delete card.mapGroup;
    delete card.mapGroupId;
    delete card.mapView;
    delete card.image;
    delete card.pathPoint;
    delete card.differentiationPoint;
    delete card.readOrigin;
}

/**
 * Reading ("understand it") and regular ("recite it") cards use different
 * standards, so switching between them starts a fresh FSRS life. Review logs
 * and lifetime counters stay for statistics.
 */
function resetSchedule(card: CardRecord): void {
    delete card.fsrs;
    delete card.lstep;
}

export class ReadCardFlow {
    constructor(private plugin: FakeCardPlugin) {}

    /** Current reading score used to decide whether promotion is offered. */
    async score(cardId: string): Promise<number> {
        const logs = await this.plugin.reviews.recentForCard(cardId, 100, 730);
        return readingScore(logs);
    }

    /** Turn a regular card into a reading card, keeping FSRS and history. */
    async downgrade(
        card: CardRecord,
        text: string,
        siblings: CardRecord[] = [],
    ): Promise<boolean> {
        if (card.type === 'read' || card.childOf) return false;
        const live = (await this.plugin.store.list()).find((entry) => entry.id === card.id);
        if (!live) return false;
        const origin = readOriginOf(live);
        const generatedFront = text.trim();
        const readCard: CardRecord = {
            ...live,
            type: 'read',
            front: generatedFront,
            back: '',
            updated: new Date().toISOString(),
        };
        clearTypeFields(readCard);
        resetSchedule(readCard);
        readCard.readOrigin = { origin, generatedFront, siblings };
        // A picture reading card keeps its image so promotion can bring the
        // masks back; the reading view draws the picture without masks.
        if (live.type === 'image') readCard.image = live.image;

        if (siblings.length > 0) await backupCards(this.plugin, siblings, 'reading-downgrade');
        if (!await this.plugin.store.save(readCard)) return false;
        for (const sibling of siblings) {
            if (!await this.plugin.store.remove(sibling.id)) return false;
        }
        return true;
    }

    /**
     * Promote a reading card to a regular card. `restore` uses the type it was
     * downgraded from; any other target converts its highlights to that shape.
     */
    async promote(
        card: CardRecord,
        target: PromoteTarget | 'restore',
        text: string,
    ): Promise<boolean> {
        if (card.type !== 'read') return false;
        const live = (await this.plugin.store.list()).find((entry) => entry.id === card.id);
        if (!live) return false;
        const snapshot = live.readOrigin;
        const origin = snapshot?.origin;
        const type: PromoteTarget = target === 'restore' ? (origin?.type ?? 'cloze') : target;
        const edited = text.trim();
        const unchanged = Boolean(snapshot && edited === snapshot.generatedFront);
        const now = new Date().toISOString();

        const promoted: CardRecord = { ...live, type, updated: now };
        clearTypeFields(promoted);
        resetSchedule(promoted);
        // Carry the study notes back when restoring the exact original card.
        if (unchanged && origin) {
            promoted.pathPoint = origin.pathPoint;
            promoted.differentiationPoint = origin.differentiationPoint;
        }

        if (type === 'cloze') {
            const previous = origin?.type === 'cloze' ? origin.clozeText : undefined;
            const clozeText = highlightsToCloze(edited, {
                previous: unchanged ? previous : undefined,
            });
            promoted.clozeText = clozeText;
            promoted.front = renderCloze(clozeText, new Set([1]));
            promoted.back = revealCloze(clozeText);
            promoted.clozeGroup = 1;
            if (unchanged && origin?.type === 'cloze' && origin.clozeGroupId) {
                promoted.clozeGroupId = origin.clozeGroupId;
            }
        } else if (type === 'map') {
            const previous = origin?.type === 'map' ? origin.mapText : undefined;
            const mapText = highlightsToCloze(edited, {
                previous: unchanged ? previous : undefined,
            });
            promoted.mapText = mapText;
            promoted.front = revealCloze(mapText);
            promoted.back = promoted.front;
            promoted.mapGroup = 1;
            if (unchanged && origin?.type === 'map' && origin.mapGroupId) {
                promoted.mapGroupId = origin.mapGroupId;
            }
        } else if (type === 'qa') {
            if (unchanged && origin?.type === 'qa') {
                promoted.front = origin.front;
                promoted.back = origin.back;
            } else {
                const pair = readingToQa(edited);
                promoted.front = pair.front;
                promoted.back = pair.back;
            }
        } else if (type === 'image') {
            const image = origin?.image ?? live.image;
            if (!image) return false;
            promoted.image = image;
            promoted.front = origin?.front ?? `![[${image.path}]]`;
            promoted.back = origin?.back ?? promoted.front;
        }

        if (!await this.plugin.store.save(promoted)) return false;

        // Exact restore of a merged multi-group card: bring its siblings back
        // with their own FSRS states instead of creating fresh group cards.
        if (unchanged && snapshot?.siblings?.length && origin
            && ((type === 'cloze' && origin.clozeGroupId)
                || (type === 'map' && origin.mapGroupId))) {
            for (const saved of snapshot.siblings) {
                const restored: CardRecord = { ...saved, updated: now };
                applyOrigin(restored, origin);
                if (type === 'cloze' && origin.clozeText) {
                    const group = saved.clozeGroup ?? 1;
                    restored.clozeGroup = group;
                    restored.clozeGroupId = origin.clozeGroupId;
                    restored.front = renderCloze(origin.clozeText, new Set([group]));
                    restored.back = revealCloze(origin.clozeText);
                } else if (type === 'map' && origin.mapText) {
                    restored.mapGroup = saved.mapGroup ?? 1;
                    restored.mapGroupId = origin.mapGroupId;
                    const plain = revealCloze(origin.mapText);
                    restored.front = plain;
                    restored.back = plain;
                }
                delete restored.readOrigin;
                resetSchedule(restored);
                if (!await this.plugin.store.save(restored)) return false;
            }
            return true;
        }

        // Otherwise let the existing group sync build/drop sibling cards.
        if (type === 'cloze') {
            return this.plugin.syncClozeGroup(promoted, promoted.clozeText ?? '');
        }
        if (type === 'map') {
            return this.plugin.syncMapGroup(promoted, promoted.mapText ?? '');
        }
        return true;
    }
}

export type ReadTransitionMode = 'downgrade' | 'promote' | 'create';

export interface ReadTransitionOptions {
    app: App;
    plugin: FakeCardPlugin;
    mode: ReadTransitionMode;
    card?: CardRecord;
    initialText?: string;
    sourcePath?: string;
    onSaved?: (card: CardRecord | null) => void;
    onClose?: () => void;
}

/** One editable dialog for downgrading, promoting and creating reading cards. */
export class ReadTransitionModal extends Modal {
    private readonly flow: ReadCardFlow;
    private textarea!: HTMLTextAreaElement;
    private targetSelect: HTMLSelectElement | null = null;
    private groupSelect: HTMLSelectElement | null = null;
    private deckEl!: HTMLSelectElement;
    private tagsEl!: HTMLInputElement;
    private audio?: AudioEditorHandle;
    private readonly mode: ReadTransitionMode;
    private readonly card?: CardRecord;
    private readonly onSaved?: (card: CardRecord | null) => void;

    constructor(private opts: ReadTransitionOptions) {
        super(opts.app);
        this.flow = new ReadCardFlow(opts.plugin);
        this.mode = opts.mode;
        this.card = opts.card;
        this.onSaved = opts.onSaved;
    }

    onClose(): void {
        this.audio?.dispose();
        this.opts.onClose?.();
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        const card = this.card;
        const origin = card?.readOrigin?.origin;
        contentEl.createEl('h2', {
            text: this.mode === 'downgrade'
                ? tt('Downgrade to reading card')
                : this.mode === 'promote'
                    ? tt('Promote to regular card')
                    : tt('Create a reading card'),
        });
        contentEl.createEl('p', {
            cls: 'fakecard-help',
            text: this.mode === 'downgrade'
                ? tt('Highlights replace cloze holes and the answer side disappears. FSRS starts fresh; deck, tags, recordings and notes stay.')
                : this.mode === 'promote'
                    ? tt('Highlights become cloze holes. Choose the type to promote to, edit the text, then save.')
                    : tt('Write or paste text and mark the key points with ==highlights==. Read it on schedule without answering or flipping.'),
        });

        if (this.mode === 'downgrade' && card?.type === 'image') {
            contentEl.createEl('p', {
                cls: 'fakecard-help',
                text: tt('The picture becomes a plain image reading card; its masks stay on the card and can be restored when promoted.'),
            });
        }

        if (this.mode === 'promote') {
            const row = contentEl.createDiv({ cls: 'fakecard-reading-options' });
            row.createSpan({ cls: 'fakecard-preview-label', text: tt('Card type') });
            const select = row.createEl('select', { cls: 'dropdown' });
            this.targetSelect = select;
            if (origin) {
                const option = select.createEl('option');
                option.value = 'restore';
                option.textContent = ttf('Restore original type ({type})', {
                    type: t(`reading.type.${origin.type}` as UiTextKey),
                });
            }
            const targets: PromoteTarget[] = origin
                ? (['cloze', 'qa', 'map', 'image'] as PromoteTarget[])
                : ['cloze', 'qa', 'map'];
            for (const target of targets) {
                if (target === 'image' && !card?.image && !origin?.image) continue;
                const option = select.createEl('option');
                option.value = target;
                option.textContent = t(`reading.target.${target}` as UiTextKey);
            }
            select.value = 'restore';
            select.addEventListener('change', () => this.syncTargetText());
        }

        if (this.mode === 'downgrade' && card?.type === 'cloze' && card.clozeGroupId) {
            const row = contentEl.createDiv({ cls: 'fakecard-reading-options' });
            row.createSpan({ cls: 'fakecard-preview-label', text: tt('Group cards') });
            const select = row.createEl('select', { cls: 'dropdown' });
            this.groupSelect = select;
            const merge = select.createEl('option');
            merge.value = 'merge';
            merge.textContent = tt('Merge all group cards into one reading card');
            const only = select.createEl('option');
            only.value = 'only';
            only.textContent = tt('Downgrade only this card');
            select.value = 'merge';
        }

        this.textarea = contentEl.createEl('textarea', {
            cls: 'fakecard-cloze-editor fakecard-autosize fakecard-reading-editor',
        });
        this.textarea.rows = 8;
        this.textarea.value = this.initialText();
        bindAutoSize(this.textarea);

        // Same deck / tags / audio / study-note controls as the other card panels.
        contentEl.createEl('label', { cls: 'fakecard-field-label', text: tt('Deck') });
        const deckRow = contentEl.createDiv({ cls: 'fakecard-deck-row' });
        this.deckEl = deckRow.createEl('select', { cls: 'dropdown' });
        deckRow.createEl('button', {
            cls: 'fakecard-deck-new',
            text: tt('Manage decks'),
        }).addEventListener('click', () => {
            openDeckManagerModal(this.app, this.opts.plugin, {
                selected: this.deckEl.value,
                onChange: (change) => this.renderDeckOptions(change.decks, change.selected),
            });
        });
        void this.fillDeckOptions(card?.deck ?? this.opts.plugin.settings.defaultDeck ?? 'default');

        contentEl.createEl('label', { cls: 'fakecard-field-label', text: tt('Tags') });
        this.tagsEl = contentEl.createEl('input', { cls: 'fakecard-tags-input' });
        this.tagsEl.type = 'text';
        this.tagsEl.placeholder = tt('tag1, tag2');
        this.tagsEl.value = (card?.tags ?? []).join(', ');

        if (card) {
            this.audio = renderAudioEditor(this.opts.plugin, contentEl, card);
            renderCardStudyTools(contentEl, this.app, this.opts.plugin, card);
        }

        const actions = contentEl.createDiv({ cls: 'fakecard-reading-actions' });
        actions.createEl('button', {
            cls: 'mod-cta',
            text: tt('Save changes'),
        }).addEventListener('click', () => void this.save());
        actions.createEl('button', {
            text: tt('Cancel'),
        }).addEventListener('click', () => this.close());
    }

    private initialText(): string {
        if (this.opts.initialText !== undefined) return this.opts.initialText;
        if (this.mode === 'downgrade' && this.card) return readingTextFor(this.card);
        if (this.mode === 'promote' && this.card) return this.card.front;
        return '';
    }

    private syncTargetText(): void {
        if (this.mode !== 'promote' || !this.card || !this.targetSelect) return;
        const target = this.targetSelect.value;
        if (target === 'restore') {
            this.textarea.value = this.card.front;
        } else if (target === 'cloze' || target === 'map') {
            this.textarea.value = this.card.front;
        } else if (target === 'qa') {
            this.textarea.value = this.card.front;
        }
        autoSizeTextarea(this.textarea);
    }

    private async fillDeckOptions(selected: string): Promise<void> {
        const decks = await this.opts.plugin.store.loadDecks();
        this.renderDeckOptions(decks, selected);
    }

    private renderDeckOptions(decks: string[], selected: string): void {
        if (!this.deckEl?.isConnected) return;
        const names = decks.includes(selected) ? decks : [...decks, selected];
        this.deckEl.empty();
        for (const deck of names) {
            const option = this.deckEl.createEl('option');
            option.value = deck;
            option.textContent = deckDisplayName(deck);
        }
        this.deckEl.value = names.includes(selected) ? selected : (names[0] ?? 'default');
    }

    /** Persist deck and tags onto the converted card after the flow saved it. */
    private async applyMeta(id: string): Promise<void> {
        const live = (await this.opts.plugin.store.list()).find((entry) => entry.id === id);
        if (!live) return;
        live.deck = this.deckEl?.value || live.deck;
        live.tags = parseTags(this.tagsEl?.value ?? '');
        await this.opts.plugin.store.save(live);
    }

    private async save(): Promise<void> {
        const text = this.textarea.value;
        if (this.mode === 'create') {
            if (!text.trim()) return;
            const card = this.opts.plugin.createReadingCard(
                text.trim(),
                this.opts.sourcePath ?? '',
            );
            card.deck = this.deckEl.value || card.deck;
            card.tags = parseTags(this.tagsEl.value);
            if (!await this.opts.plugin.store.save(card)) return;
            new Notice(tt('Reading card saved.'));
            this.onSaved?.(card);
            this.close();
            return;
        }
        const card = this.card;
        if (!card) return;
        if (this.mode === 'downgrade') {
            const all = await this.opts.plugin.store.list();
            const siblings = this.groupSelect?.value === 'only'
                ? []
                : all.filter((entry) => entry.id !== card.id
                    && card.clozeGroupId !== undefined
                    && entry.clozeGroupId === card.clozeGroupId);
            const ok = await this.flow.downgrade(card, text, siblings);
            if (!ok) return;
            await this.applyMeta(card.id);
            new Notice(tt('Downgraded to a reading card.'));
            this.onSaved?.(null);
            this.close();
            return;
        }
        if (this.mode === 'promote') {
            const target = this.targetSelect?.value ?? 'restore';
            const ok = await this.flow.promote(card, target as PromoteTarget | 'restore', text);
            if (!ok) return;
            await this.applyMeta(card.id);
            new Notice(ttf('Promoted to a {type} card.', {
                type: t(`reading.type.${this.promotedType(target, card)}` as UiTextKey),
            }));
            this.onSaved?.(null);
            this.close();
        }
    }

    private promotedType(target: string, card: CardRecord): PromoteTarget {
        if (target !== 'restore') return target as PromoteTarget;
        return card.readOrigin?.origin.type ?? 'cloze';
    }
}

/** Open the matching transition dialog and reload the review view after a save. */
export function openReadTransition(
    opts: Omit<ReadTransitionOptions, 'app' | 'plugin'> & { plugin: FakeCardPlugin },
): void {
    new ReadTransitionModal({
        ...opts,
        app: opts.plugin.app,
    }).open();
}

/** True when a card has at least one `==highlight==` worth converting. */
export function hasReadingHighlights(text: string): boolean {
    return highlightTexts(text).length > 0;
}
