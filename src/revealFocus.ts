/** Picking the current cloze hole / image mask to reveal in a long card. */

export interface RevealPoint {
    x: number;
    y: number;
}

export interface ClozeRevealFocus {
    group: number;
    /** Which hole of the group was closest to the middle of the front view. */
    index: number;
}

/** Index of the 1D point closest to the viewport centre; 0 when empty. */
export function nearestRevealIndex(centers: readonly number[], viewCenter: number): number {
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < centers.length; i++) {
        const distance = Math.abs(centers[i] - viewCenter);
        if (distance < bestDistance) {
            best = i;
            bestDistance = distance;
        }
    }
    return best;
}

/** Index of the 2D point closest to the viewport centre; 0 when empty. */
export function nearestRevealPoint(
    points: readonly RevealPoint[],
    viewX: number,
    viewY: number,
): number {
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < points.length; i++) {
        const dx = points[i].x - viewX;
        const dy = points[i].y - viewY;
        const distance = dx * dx + dy * dy;
        if (distance < bestDistance) {
            best = i;
            bestDistance = distance;
        }
    }
    return best;
}

/**
 * New scroll position along one axis.
 *
 * A target that is already fully visible keeps the current scroll position;
 * otherwise the scroller moves just enough to centre it, clamped to the
 * scrollable range. Used vertically for cloze answers and both axes for image
 * occlusion masks, so long cards do not jump back to the top/left corner.
 */
export function revealScrollOffset(params: {
    targetStart: number;
    targetEnd: number;
    viewStart: number;
    viewEnd: number;
    scroll: number;
    maxScroll: number;
    margin?: number;
}): number {
    const margin = params.margin ?? 8;
    const max = Math.max(0, params.maxScroll);
    if (params.targetStart >= params.viewStart + margin
        && params.targetEnd <= params.viewEnd - margin) {
        return Math.max(0, Math.min(max, params.scroll));
    }
    const targetCenter = (params.targetStart + params.targetEnd) / 2;
    const viewCenter = (params.viewStart + params.viewEnd) / 2;
    return Math.max(0, Math.min(max, params.scroll + targetCenter - viewCenter));
}
