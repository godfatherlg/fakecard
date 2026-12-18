import type { CardImage, CardRecord, ImageGroup, ImageMask } from './card';
import { historyScore } from './groupMatching';
import { backupCards } from './maintenance';
import type FakeCardPlugin from '../main';

export interface ImageGroupPlanEntry {
    /** Group id the panel loaded this group with; it identifies the existing card. */
    oldId: number;
    /** Group as it will be saved (renumbered). */
    group: ImageGroup;
}

function sameMask(a: ImageMask, b: ImageMask): boolean {
    const epsilon = 1e-9;
    return (a.shape ?? 'rect') === (b.shape ?? 'rect')
        && Math.abs(a.x - b.x) <= epsilon
        && Math.abs(a.y - b.y) <= epsilon
        && Math.abs(a.w - b.w) <= epsilon
        && Math.abs(a.h - b.h) <= epsilon;
}

function containsAllMasks(container: readonly ImageMask[], needles: readonly ImageMask[]): boolean {
    return needles.length > 0
        && needles.every((needle) => container.some((mask) => sameMask(mask, needle)));
}

/**
 * Reconcile the image mask groups saved from the panel with the cards that
 * already exist for that picture.
 *
 * One card owns one mask group. Group edits keep the identity of the group
 * object (`oldId`), so renumbering a surviving group keeps its card id and
 * FSRS state. When a whole group's masks are moved into another group, it is a
 * merge: keep the candidate with more review history, just like grouped cloze
 * and mind map cards. Groups that disappear are backed up before deletion, and
 * a newly split group starts without copying the source card's learning
 * history.
 */
export async function saveImageGroups(
    plugin: FakeCardPlugin,
    sourceCard: CardRecord,
    image: CardImage,
    plan: readonly ImageGroupPlanEntry[],
    sourcePath: string,
): Promise<boolean> {
    const cards = plugin.createImageCards(image, sourcePath);
    if (cards.length !== plan.length) return false;

    const all = await plugin.store.list();
    const known = new Map<number, CardRecord>();
    for (const entry of all) {
        if (entry.type !== 'image' || entry.image?.path !== image.path) continue;
        const groupId = entry.image.groups[0]?.id;
        if (groupId !== undefined) known.set(groupId, entry);
    }

    // Default: each surviving group reuses the card of the group it came from.
    const chosen = new Map<number, CardRecord>();
    for (const [index, entry] of plan.entries()) {
        const own = known.get(entry.oldId);
        if (own) chosen.set(index, own);
    }

    // A group that lost all its masks may have been merged into another group.
    // If all of its masks continue in one new group, consider its card as a
    // candidate too and keep whichever has more review history.
    const planOldIds = new Set(plan.map((entry) => entry.oldId));
    for (const [groupId, oldCard] of known) {
        if (planOldIds.has(groupId)) continue;
        const oldMasks = oldCard.image?.groups[0]?.masks ?? [];
        if (oldMasks.length === 0) continue;
        let bestIndex = -1;
        let bestScore = -Infinity;
        for (const [index, entry] of plan.entries()) {
            if (!containsAllMasks(entry.group.masks, oldMasks)) continue;
            const current = chosen.get(index);
            if (current?.id === oldCard.id) continue;
            const score = historyScore(oldCard);
            const currentScore = current ? historyScore(current) : -1;
            if (score <= currentScore) continue;
            if (score > bestScore) {
                bestScore = score;
                bestIndex = index;
            }
        }
        if (bestIndex >= 0) chosen.set(bestIndex, oldCard);
    }

    const usedOld = new Set<string>();
    const now = new Date().toISOString();
    for (const [index] of plan.entries()) {
        const template = cards[index];
        const existing = chosen.get(index);
        if (!existing) {
            template.deck = sourceCard.deck;
            template.tags = [...(sourceCard.tags ?? [])];
            if (sourceCard.childOf) template.childOf = sourceCard.childOf;
            if (!await plugin.store.save(template)) return false;
            continue;
        }
        const templateImage = template.image;
        if (!templateImage) return false;
        usedOld.add(existing.id);
        const zoom = existing.image?.zoom ?? image.zoom;
        existing.image = zoom !== undefined
            ? { ...templateImage, zoom }
            : templateImage;
        existing.front = template.front;
        existing.back = template.back;
        existing.updated = now;
        if (!await plugin.store.save(existing)) return false;
    }

    const removed = [...known.values()].filter((entry) => !usedOld.has(entry.id));
    await backupCards(plugin, removed, 'sync-removed');
    for (const entry of removed) {
        if (!await plugin.store.remove(entry.id)) return false;
    }
    return true;
}
