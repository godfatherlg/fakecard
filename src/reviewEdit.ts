import { App, Modal } from 'obsidian';

import type { CardRecord } from './card';
import { ClozePanelModal } from './clozePanel';
import { ImagePanelModal } from './imagePanel';
import { MapPanelModal } from './mapPanel';
import { QaPanelModal } from './qaPanel';
import { ReadTransitionModal } from './readCardFlow';
import type FakeCardPlugin from '../main';

/**
 * Open the card's editor. Text cards (Q&A, cloze) go straight to Obsidian's
 * own editor in a split: that is where text is actually written, and the
 * panel is one click away from the editor's own "Back to panel" button.
 *
 * Pictures and mind maps keep their panels: their content is masks and nodes,
 * not markdown.
 */
export async function openCardEditor(
    app: App,
    plugin: FakeCardPlugin,
    card: CardRecord,
    refresh: () => void,
    onClosed?: () => void,
): Promise<void> {
    let finished = false;
    const finish = (): void => {
        if (finished) return;
        finished = true;
        onClosed?.();
    };

    if (card.type === 'read') {
        await plugin.tempEdit.open(card, 'front', undefined, undefined, finish);
        return;
    }
    if (card.type === 'qa' || card.type === 'cloze') {
        const field = card.type === 'cloze' ? 'clozeText' : 'qa';
        await plugin.tempEdit.open(card, field, undefined, () => {
            // The scratch note has just been written back; read the stored
            // copy so the panel cannot open with stale text.
            void plugin.store.list().then((all) => {
                const fresh = all.find((entry) => entry.id === card.id);
                if (fresh) {
                    void openCardPanel(app, plugin, fresh, refresh, finish);
                } else {
                    finish();
                }
            });
        }, (returningToPanel) => {
            // Back-to-panel closes the split but keeps the editing pause; the
            // panel that opens next owns the finish callback.
            if (!returningToPanel) finish();
        });
        return;
    }
    await openCardPanel(app, plugin, card, refresh, finish);
}

/** Wrap a panel's close so the caller resumes its clock exactly once. */
function openPanel(mod: Modal, onClosed?: () => void): void {
    if (!onClosed) {
        mod.open();
        return;
    }
    // Captured before replacing it; called with the modal as receiver below.
    // eslint-disable-next-line @typescript-eslint/unbound-method -- saved and invoked with the modal as receiver
    const original = mod.onClose;
    let closed = false;
    mod.onClose = () => {
        try {
            original.call(mod);
        } finally {
            if (!closed) {
                closed = true;
                onClosed();
            }
        }
    };
    mod.open();
}

/**
 * Open the panel that owns a card's content: masks for a picture, the outline
 * for a map, the text for Q&A and cloze.
 *
 * Editing from the review view keeps the card id and its FSRS history; the
 * caller only repaints the card in place once the panel saves.
 */
export async function openCardPanel(
    app: App,
    plugin: FakeCardPlugin,
    card: CardRecord,
    refresh: () => void,
    onClosed?: () => void,
): Promise<void> {
    if (card.type === 'image') {
        const image = card.image;
        if (!image) {
            onClosed?.();
            return;
        }
        // One card holds one group; the panel edits the picture, so it needs
        // the groups of every card made from it - otherwise saving would treat
        // the other groups as deleted and take their cards with them.
        const all = await plugin.store.list();
        const cardsForImage = all
            .filter((entry) => entry.type === 'image' && entry.image?.path === image.path);
        const groups = cardsForImage.flatMap((entry) => entry.image?.groups ?? []);
        const charBox = cardsForImage
            .map((entry) => entry.image?.charBox)
            .find((entry) => entry !== undefined);
        openPanel(new ImagePanelModal(
            app,
            plugin,
            image.path,
            card.source.path,
            card,
            refresh,
            undefined,
            groups,
            charBox,
        ), onClosed);
        return;
    }
    if (card.type === 'map') {
        openPanel(new MapPanelModal(app, plugin, card.source.path, card, '', refresh), onClosed);
        return;
    }
    if (card.type === 'cloze') {
        openPanel(new ClozePanelModal(
            app,
            plugin,
            card.source.path,
            card,
            undefined,
            refresh,
        ), onClosed);
        return;
    }
    if (card.type === 'read') {
        openPanel(new ReadTransitionModal({
            app,
            plugin,
            mode: 'promote',
            card,
            onSaved: refresh,
        }), onClosed);
        return;
    }
    openPanel(new QaPanelModal(
        app,
        plugin,
        card.source.path,
        card,
        undefined,
        refresh,
    ), onClosed);
}
