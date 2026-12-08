import { type Modal, setIcon } from 'obsidian';

import { tt } from './i18n';
import { setFakecardTooltip } from './ui';

/**
 * Add a standard maximize/restore control to a modal's title bar.
 *
 * It sits next to Obsidian's own close button, not in the form toolbar: the
 * size of the window is window chrome, the same way close is. The class goes
 * on the modal itself, so the dialog and its body grow together.
 */
export function addFillScreenButton(modal: Modal): void {
    const button = modal.modalEl.createEl('button', {
        cls: 'fakecard-modal-maximize clickable-icon',
        attr: { type: 'button' },
    });

    let filled = false;
    const sync = (): void => {
        button.toggleClass('is-filled', filled);
        setIcon(button, filled ? 'minimize' : 'maximize');
        const label = filled ? tt('Restore') : tt('Maximize');
        setFakecardTooltip(button, label);
        button.setAttribute('aria-label', label);
    };

    button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        filled = !filled;
        modal.modalEl.toggleClass('fakecard-panel-full', filled);
        sync();
    });

    sync();
}
