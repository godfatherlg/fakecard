import type { CardRecord } from './card';
import { tt } from './i18n';

export type StudyNoteRender = (
    content: HTMLElement,
    text: string,
    foldKey: string,
) => void;

/**
 * Render the answer-side recall path and differentiation point notes as
 * collapsed <details> blocks. Shared by the review card and the Browse preview
 * so both places show the same labels and structure.
 */
export function renderStudyNotes(
    host: HTMLElement,
    card: CardRecord,
    render: StudyNoteRender,
    onReveal?: (details: HTMLDetailsElement) => void,
): void {
    const notes: Array<{ value: string | undefined; label: string; key: string }> = [
        { value: card.pathPoint, label: tt('Recall path'), key: 'path' },
        { value: card.differentiationPoint, label: tt('Differentiation point'), key: 'diff' },
    ];
    const present = notes.filter((note) => note.value?.trim());
    if (present.length === 0) return;

    const box = host.createDiv({ cls: 'fakecard-study-notes' });
    for (const note of present) {
        const details = box.createEl('details', { cls: 'fakecard-study-note' });
        const summary = details.createEl('summary', { cls: 'fakecard-study-note-summary' });
        summary.createSpan({ cls: 'fakecard-study-note-label', text: note.label });
        summary.createSpan({ cls: 'fakecard-study-note-hint', text: tt('Click to open') });
        const content = details.createDiv({ cls: 'fakecard-study-note-body' });
        render(content, note.value ?? '', `${card.id}:${note.key}`);
        details.addEventListener('toggle', () => {
            if (details.open) onReveal?.(details);
        });
    }
}
