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

/** Copy a PNG image. Used by the full mode of an image card. */
export async function copyImage(blob: Blob): Promise<boolean> {
    try {
        if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
        await navigator.clipboard.write([
            new ClipboardItem({ 'image/png': blob }),
        ]);
        return true;
    } catch {
        return false;
    }
}
