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

/**
 * Copy text and pictures as one rich clipboard payload.
 *
 * Plain text goes into text/plain, while text/html carries the same text plus
 * data-URL images. Rich paste targets keep the text selectable and receive the
 * handwriting/picture separately, so an AI can OCR the image instead of
 * reading a screenshot of the whole panel.
 */
export async function copyTextAndImages(text: string, images: Blob[]): Promise<boolean> {
    try {
        if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
        const htmlParts = [
            `<div style="white-space:pre-wrap">${escapeHtml(text).replace(/\n/g, '<br>')}</div>`,
        ];
        for (const image of images) {
            const url = await blobToDataUrl(image);
            if (url) htmlParts.push(`<p><img src="${url}" alt="image"></p>`);
        }
        const data: Record<string, Blob> = {
            'text/plain': new Blob([text], { type: 'text/plain' }),
            'text/html': new Blob([htmlParts.join('')], { type: 'text/html' }),
        };
        await navigator.clipboard.write([new ClipboardItem(data)]);
        return true;
    } catch {
        return false;
    }
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function blobToDataUrl(blob: Blob): Promise<string | null> {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
    });
}
