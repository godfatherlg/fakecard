/**
 * Make a textarea grow with its content instead of keeping a fixed height.
 * Called once after the initial value is set and on every input.
 */
/** Comma / space separated tags -> clean unique list ("#tag" accepted). */
/**
 * One tooltip policy for the plugin: a bit of delay, a compact theme-aware
 * bubble, and a marker class so the plugin never restyles Obsidian's native
 * tooltips elsewhere.
 */
export function setFakecardTooltip(el: HTMLElement, text: string): void {
    setTooltip(el, text, {
        classes: ['fakecard-tooltip'],
        delay: 500,
    });
}

import { setTooltip } from 'obsidian';

export function parseTags(value: string): string[] {
    const tags = value
        .split(/[,，\s]+/)
        .map((tag) => tag.replace(/^#/, '').trim())
        .filter((tag) => tag.length > 0);
    return Array.from(new Set(tags));
}

export function autoSizeTextarea(el: HTMLTextAreaElement): void {
    el.setCssProps({ '--fakecard-ta-height': 'auto' });
    el.setCssProps({ '--fakecard-ta-height': `${el.scrollHeight}px` });
}

export function bindAutoSize(el: HTMLTextAreaElement): void {
    autoSizeTextarea(el);
    el.addEventListener('input', () => autoSizeTextarea(el));
}
