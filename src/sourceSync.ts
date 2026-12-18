import type { CardRecord } from './card';
import { clozeGroups, renderCloze } from './cloze';
import {
    groupAnswerSignature,
    groupAnswerSignatures,
    historyScore,
    matchGroups,
} from './groupMatching';
import { backupCards } from './maintenance';
import { outlineGroups, parseOutline } from './outline';
import type FakeCardPlugin from '../main';

/**
 * Saving a grouped cloze or mind map card back to all groups of its text.
 * This never touches the source note - cards are independent copies by design.
 */

/**
 * Save edits from one cloze panel back to the whole card group. New groups are
 * matched to old cards by hidden answers first (so renumbering, context edits
 * and group merges keep FSRS where possible), then by group number; groups that
 * disappear are backed up and deleted.
 */
export async function syncClozeGroup(
    plugin: FakeCardPlugin,
    card: CardRecord,
    clozeText: string,
): Promise<boolean> {
    let ok = true;
    const normalized = clozeText.includes('{{c')
        ? clozeText
        : clozeText.replace(/==([^=]+)==/g, (_m, inner: string) => `{{c1::${inner}}}`);
    const wanted = clozeGroups(normalized);
    const groups = wanted.length > 0 ? wanted : [1];
    const oldGroupId = card.clozeGroupId;
    const groupId = oldGroupId ?? `g_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const fullText = renderCloze(normalized, new Set<number>());

    const siblings = (await plugin.store.list()).filter((entry) =>
        entry.id === card.id || (oldGroupId !== undefined && entry.clozeGroupId === oldGroupId));
    const byId = new Map(siblings.map((entry) => [entry.id, entry]));
    const answersByGroup = groupAnswerSignatures(normalized, groups);
    const plan = matchGroups(
        siblings.map((entry) => ({
            id: entry.id,
            group: entry.clozeGroup ?? 1,
            answers: entry.clozeText === undefined
                ? null
                : groupAnswerSignature(entry.clozeText, entry.clozeGroup ?? 1),
            history: historyScore(entry),
        })),
        groups.map((group) => ({
            group,
            answers: answersByGroup.get(group) ?? [],
        })),
    );

    const now = new Date().toISOString();
    for (const group of groups) {
        const matchedId = plan.matched.get(group);
        const existing = matchedId ? byId.get(matchedId) : undefined;
        if (existing) {
            existing.type = 'cloze';
            existing.clozeText = normalized;
            existing.clozeGroupId = groupId;
            existing.clozeGroup = group;
            existing.front = renderCloze(normalized, new Set([group]));
            existing.back = fullText;
            existing.updated = now;
            if (!await plugin.store.save(existing)) ok = false;
        } else {
            if (!await plugin.store.save({
                id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                type: 'cloze',
                deck: card.deck,
                front: renderCloze(normalized, new Set([group])),
                back: fullText,
                clozeText: normalized,
                clozeGroupId: groupId,
                clozeGroup: group,
                source: card.source,
                tags: [],
                created: now,
                updated: now,
            })) ok = false;
        }
    }

    // Delete cards whose group no longer exists - back them up first, like
    // every other destructive action.
    const removed = plan.removedIds
        .map((id) => byId.get(id))
        .filter((entry): entry is CardRecord => entry !== undefined);
    await backupCards(plugin, removed, 'sync-removed');
    for (const entry of removed) {
        if (!await plugin.store.remove(entry.id)) ok = false;
    }
    card.clozeGroupId = groupId;
    return ok;
}

/**
 * Save a mind map edit back to every group card of that map. Uses the same
 * answer based matching as grouped cloze cards, and backs up removed cards.
 */
export async function syncMapGroup(
    plugin: FakeCardPlugin,
    card: CardRecord,
    mapText: string,
): Promise<boolean> {
    let ok = true;
    const all = await plugin.store.list();
    const oldGroupId = card.mapGroupId;
    const groupId = oldGroupId ?? card.id;
    const siblings = all.filter((entry) => entry.type === 'map'
        && (oldGroupId ? entry.mapGroupId === oldGroupId : entry.id === card.id));
    const byId = new Map(siblings.map((entry) => [entry.id, entry]));
    const groups = outlineGroups(parseOutline(mapText));
    const wanted = groups.length > 0 ? groups : [1];
    const plain = mapText.replace(/\{\{c\d+::([\s\S]*?)(?:::[^}]*?)?\}\}/g, '$1');
    const answersByGroup = groupAnswerSignatures(mapText, wanted);
    const plan = matchGroups(
        siblings.map((entry) => ({
            id: entry.id,
            group: entry.mapGroup ?? 1,
            answers: entry.mapText === undefined
                ? null
                : groupAnswerSignature(entry.mapText, entry.mapGroup ?? 1),
            history: historyScore(entry),
        })),
        wanted.map((group) => ({
            group,
            answers: answersByGroup.get(group) ?? [],
        })),
    );

    const now = new Date().toISOString();
    for (const group of wanted) {
        const matchedId = plan.matched.get(group);
        const existing = matchedId ? byId.get(matchedId) : undefined;
        if (existing) {
            existing.mapText = mapText;
            existing.front = plain;
            existing.back = plain;
            existing.mapGroup = group;
            existing.mapGroupId = groupId;
            existing.updated = now;
            if (!await plugin.store.save(existing)) ok = false;
            continue;
        }
        const [fresh] = plugin.createMapCards(mapText, card.source.path, undefined, card.deck)
            .filter((entry) => entry.mapGroup === group);
        if (!fresh) continue;
        fresh.mapGroupId = groupId;
        fresh.tags = [...card.tags];
        if (!await plugin.store.save(fresh)) ok = false;
    }

    const removed = plan.removedIds
        .map((id) => byId.get(id))
        .filter((entry): entry is CardRecord => entry !== undefined);
    await backupCards(plugin, removed, 'sync-removed');
    for (const entry of removed) {
        if (!await plugin.store.remove(entry.id)) ok = false;
    }
    // applyMapMeta is called with this snapshot right after a panel save; make
    // sure it can find newly created group cards even for old maps with no id.
    card.mapGroupId = groupId;
    return ok;
}
