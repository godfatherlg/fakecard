import type { CardRecord } from './card';

/** The one scratch note that edits both answer-side fields. */
export const STUDY_PATH_HEADING = '## 路径点 / Recall path';
export const STUDY_DIFF_HEADING = '## 鉴别点 / Differentiation point';

export interface StudyNoteSections {
    /** Present only when the heading survived in the editor. */
    pathPoint?: string;
    differentiationPoint?: string;
}

/** Scratch-note text: path first, differentiation below it. */
export function formatStudyNotes(
    card: Pick<CardRecord, 'pathPoint' | 'differentiationPoint'>,
): string {
    const path = (card.pathPoint ?? '').trim();
    const differentiation = (card.differentiationPoint ?? '').trim();
    return `${STUDY_PATH_HEADING}\n\n${path}\n\n${STUDY_DIFF_HEADING}\n\n${differentiation}\n`;
}

/**
 * Read the two sections back. A missing heading is left out of the result, so
 * deleting a heading must not silently erase its card field.
 */
export function parseStudyNotes(text: string): StudyNoteSections | null {
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    const sections: { path: string[]; diff: string[] } = { path: [], diff: [] };
    let current: 'path' | 'diff' | null = null;
    let seenPath = false;
    let seenDiff = false;

    for (const line of lines) {
        const heading = /^#{1,6}\s*(.*)$/.exec(line);
        if (heading) {
            const title = heading[1];
            if (/路径点|recall path/i.test(title)) {
                current = 'path';
                seenPath = true;
                continue;
            }
            if (/鉴别点|differentiation point/i.test(title)) {
                current = 'diff';
                seenDiff = true;
                continue;
            }
        }
        if (current) sections[current].push(line);
    }

    if (!seenPath && !seenDiff) return null;

    const out: StudyNoteSections = {};
    if (seenPath) out.pathPoint = sections.path.join('\n').trim() || undefined;
    if (seenDiff) out.differentiationPoint = sections.diff.join('\n').trim() || undefined;
    return out;
}
