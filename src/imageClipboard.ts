import { App, TFile } from 'obsidian';

import type { CardImage, CardRecord, ImageMask } from './card';

/**
 * The masks an image card actually shows on the question side.
 *
 * This mirrors `buildImageFigure`: the asked group is always hidden, and other
 * groups are hidden only when "mask all groups" is on. An answer-side copy
 * shows the original picture.
 */
export function masksForClipboard(
    image: CardImage,
    revealed: boolean,
    maskAll: boolean,
): ImageMask[] {
    if (revealed || image.groups.length === 0) return [];
    const askedId = image.groups[0].id;
    return image.groups
        .filter((group) => group.id === askedId || maskAll)
        .flatMap((group) => group.masks);
}

function imageMime(path: string): string {
    const ext = path.split('.').pop()?.toLowerCase();
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    if (ext === 'webp') return 'image/webp';
    if (ext === 'gif') return 'image/gif';
    if (ext === 'bmp') return 'image/bmp';
    if (ext === 'svg') return 'image/svg+xml';
    return 'image/png';
}

async function decodeImage(blob: Blob): Promise<{
    source: CanvasImageSource;
    width: number;
    height: number;
    dispose: () => void;
}> {
    if (typeof createImageBitmap === 'function') {
        try {
            const bitmap = await createImageBitmap(blob);
            return {
                source: bitmap,
                width: bitmap.width,
                height: bitmap.height,
                dispose: () => bitmap.close(),
            };
        } catch {
            // SVG and some unusual formats need the HTML image fallback.
        }
    }

    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.src = url;
    await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('Image could not be decoded.'));
    });
    return {
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        dispose: () => URL.revokeObjectURL(url),
    };
}

function paintMasks(
    context: CanvasRenderingContext2D,
    masks: ImageMask[],
    width: number,
    height: number,
): void {
    // Same idea as the review mask: opaque, so a copied question cannot leak
    // the words the review is hiding.
    context.save();
    context.fillStyle = '#4a4a4a';
    for (const mask of masks) {
        const x = mask.x * width;
        const y = mask.y * height;
        const w = mask.w * width;
        const h = mask.h * height;
        if (mask.shape === 'ellipse') {
            context.beginPath();
            context.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
            context.fill();
        } else {
            context.fillRect(x, y, w, h);
        }
    }
    context.restore();
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/**
 * Render the image card as a PNG for the clipboard.
 *
 * The question side keeps the masks; the answer side copies the revealed
 * picture. Rendering from the source file (rather than screenshotting the DOM)
 * avoids a new dependency and keeps the copy independent of the pane size.
 */
export async function imageCardClipboardBlob(
    app: App,
    card: CardRecord,
    revealed: boolean,
    maskAll: boolean,
): Promise<Blob | null> {
    if (card.type !== 'image' || !card.image) return null;
    const file = app.vault.getAbstractFileByPath(card.image.path);
    if (!(file instanceof TFile)) return null;

    const buffer = await app.vault.readBinary(file);
    const blob = new Blob([buffer], { type: imageMime(file.path) });
    const decoded = await decodeImage(blob);
    try {
        // Keep OCR readable but avoid enormous clipboard payloads.
        const maxDimension = 2400;
        const scale = Math.min(1, maxDimension / Math.max(decoded.width, decoded.height));
        const width = Math.max(1, Math.round(decoded.width * scale));
        const height = Math.max(1, Math.round(decoded.height * scale));

        const canvas = activeDocument.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) return null;
        context.drawImage(decoded.source, 0, 0, width, height);

        const masks = masksForClipboard(card.image, revealed, maskAll);
        if (masks.length > 0) paintMasks(context, masks, width, height);

        return await canvasToBlob(canvas);
    } finally {
        decoded.dispose();
    }
}
