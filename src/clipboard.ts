/**
 * Copy through the async Clipboard API. Both callers run from a click handler,
 * so Obsidian's Electron window treats this as a user gesture.
 */
export async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}
