import type { App } from 'obsidian';

import type { ClozeGroupMove } from './cloze';
import { ConfirmDialog } from './confirm';
import { tt, ttf } from './i18n';

/**
 * A group change can create or retire review cards. Confirm only when it does;
 * an ordinary move within existing groups stays instant.
 */
export function confirmClozeGroupMove(
    app: App,
    result: ClozeGroupMove,
    target: number,
    onConfirm: () => void,
): void {
    const notes: string[] = [];
    if (result.newGroup) {
        notes.push(ttf(
            'c{group} is a new group; a new review card will be created without learning history.',
            { group: target },
        ));
    }
    if (result.emptiedGroups.length > 0) {
        notes.push(ttf(
            'c{groups} will have no holes left; its review card will be removed and backed up.',
            { groups: result.emptiedGroups.map((group) => `c${group}`).join(', ') },
        ));
    }
    if (notes.length === 0) {
        onConfirm();
        return;
    }
    new ConfirmDialog(app, notes.join('\n\n'), tt('Move'), onConfirm).open();
}
