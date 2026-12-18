import { describe, expect, it } from 'vitest';

import type { CardRecord } from '../src/card';
import { outlineGroups, parseOutline } from '../src/outline';
import { syncClozeGroup, syncMapGroup } from '../src/sourceSync';
import type FakeCardPlugin from '../main';

function fsrs(reps: number): CardRecord['fsrs'] {
    return { reps, stability: 1, difficulty: 5, due: '2026-12-20T00:00:00.000Z' } as unknown as CardRecord['fsrs'];
}

function card(partial: Partial<CardRecord> & Pick<CardRecord, 'id' | 'type' | 'deck'>): CardRecord {
    const now = '2026-12-19T00:00:00.000Z';
    return {
        front: '',
        back: '',
        source: { path: 'note.md' },
        tags: [],
        created: now,
        updated: now,
        ...partial,
    };
}

function fakePlugin(initial: CardRecord[]) {
    const store = {
        cards: initial,
        async list() {
            return store.cards;
        },
        async save(next: CardRecord) {
            const at = store.cards.findIndex((entry) => entry.id === next.id);
            if (at >= 0) store.cards[at] = next;
            else store.cards.push(next);
            return true;
        },
        async remove(id: string) {
            store.cards = store.cards.filter((entry) => entry.id !== id);
            return true;
        },
    };
    const files = new Map<string, string>();
    const folders = new Set<string>();
    let fresh = 0;
    const plugin = {
        settings: { libraryFolder: 'fakecard' },
        store,
        app: {
            vault: {
                getAbstractFileByPath(path: string) {
                    return folders.has(path) || files.has(path) ? {} : null;
                },
                async createFolder(path: string) {
                    folders.add(path);
                },
                async create(path: string, data: string) {
                    files.set(path, data);
                },
            },
        },
        createMapCards(
            mapText: string,
            sourcePath: string,
            sourceText?: string,
            deck = 'default',
        ): CardRecord[] {
            const groups = outlineGroups(parseOutline(mapText));
            const wanted = groups.length > 0 ? groups : [1];
            const plain = mapText.replace(/\{\{c\d+::([\s\S]*?)(?:::[^}]*?)?\}\}/g, '$1');
            return wanted.map((group) => card({
                id: `new-map-${++fresh}`,
                type: 'map',
                deck,
                front: plain,
                back: plain,
                mapText,
                mapGroup: group,
                source: { path: sourcePath, snapshot: sourceText ?? mapText.slice(0, 80) },
            }));
        },
    };
    return { plugin: plugin as unknown as FakeCardPlugin, store, files };
}

function backups(files: Map<string, string>): CardRecord[] {
    const entries = [...files.entries()].filter(([path]) => path.includes('/sync-removed-'));
    return entries.flatMap(([, text]) => JSON.parse(text) as CardRecord[]);
}

describe('syncClozeGroup content matching', () => {
    it('moves FSRS identities with the answers when groups are renumbered and context changes', async () => {
        const text = '旧题 {{c1::甲::提示}} 与 {{c2::乙}}';
        const first = card({
            id: 'c-one', type: 'cloze', deck: 'd', clozeGroupId: 'g1', clozeGroup: 1,
            clozeText: text, fsrs: fsrs(4), reviews: 4,
        });
        const second = card({
            id: 'c-two', type: 'cloze', deck: 'd', clozeGroupId: 'g1', clozeGroup: 2,
            clozeText: text, fsrs: fsrs(1), reviews: 1,
        });
        const { plugin, store, files } = fakePlugin([first, second]);
        const before = { one: first.fsrs, two: second.fsrs };

        expect(await syncClozeGroup(plugin, first, '新题 {{c2::甲}} 与 {{c1::乙::新提示}}')).toBe(true);

        expect(store.cards.map((entry) => entry.id).sort()).toEqual(['c-one', 'c-two']);
        const one = store.cards.find((entry) => entry.id === 'c-one')!;
        const two = store.cards.find((entry) => entry.id === 'c-two')!;
        expect(one.clozeGroup).toBe(2);
        expect(two.clozeGroup).toBe(1);
        expect(one.fsrs).toEqual(before.one);
        expect(two.fsrs).toEqual(before.two);
        expect(one.clozeText).toBe('新题 {{c2::甲}} 与 {{c1::乙::新提示}}');
        expect(backups(files)).toEqual([]);
    });

    it('keeps the same card and FSRS when an answer inside one group is rewritten in place', async () => {
        const old = card({
            id: 'c-one', type: 'cloze', deck: 'd', clozeGroupId: 'g1', clozeGroup: 1,
            clozeText: '题 {{c1::旧答案}}', fsrs: fsrs(3), reviews: 3,
        });
        const { plugin, store, files } = fakePlugin([old]);
        const preserved = old.fsrs;

        expect(await syncClozeGroup(plugin, old, '题 {{c1::新答案}}')).toBe(true);

        expect(store.cards).toHaveLength(1);
        expect(store.cards[0].id).toBe('c-one');
        expect(store.cards[0].fsrs).toEqual(preserved);
        expect(store.cards[0].clozeText).toBe('题 {{c1::新答案}}');
        expect(backups(files)).toEqual([]);
    });

    it('merges groups into the old card with more history and backs up the removed card', async () => {
        const less = card({
            id: 'c-less', type: 'cloze', deck: 'd', clozeGroupId: 'g1', clozeGroup: 1,
            clozeText: '{{c1::甲}}', fsrs: fsrs(1), reviews: 1,
        });
        const more = card({
            id: 'c-more', type: 'cloze', deck: 'd', clozeGroupId: 'g1', clozeGroup: 2,
            clozeText: '{{c2::乙}}', fsrs: fsrs(5), reviews: 5,
        });
        const { plugin, store, files } = fakePlugin([less, more]);
        const preserved = more.fsrs;

        expect(await syncClozeGroup(plugin, less, '{{c1::甲}} {{c1::乙}}')).toBe(true);

        expect(store.cards).toHaveLength(1);
        expect(store.cards[0].id).toBe('c-more');
        expect(store.cards[0].clozeGroup).toBe(1);
        expect(store.cards[0].fsrs).toEqual(preserved);
        const saved = backups(files);
        expect(saved).toHaveLength(1);
        expect(saved[0].id).toBe('c-less');
        expect(saved[0].fsrs).toEqual(less.fsrs);
    });

    it('splits one group while keeping FSRS on the old card and creates the new group without it', async () => {
        const old = card({
            id: 'c-one', type: 'cloze', deck: 'd', clozeGroupId: 'g1', clozeGroup: 1,
            clozeText: '{{c1::甲}} {{c1::乙}}', fsrs: fsrs(2), reviews: 2,
        });
        const { plugin, store, files } = fakePlugin([old]);
        const preserved = old.fsrs;

        expect(await syncClozeGroup(plugin, old, '{{c1::甲}} {{c2::乙}}')).toBe(true);

        expect(store.cards).toHaveLength(2);
        const kept = store.cards.find((entry) => entry.id === 'c-one')!;
        const added = store.cards.find((entry) => entry.id !== 'c-one')!;
        expect(kept.clozeGroup).toBe(1);
        expect(kept.fsrs).toEqual(preserved);
        expect(added.clozeGroup).toBe(2);
        expect(added.fsrs).toBeUndefined();
        expect(backups(files)).toEqual([]);
    });
});

describe('syncMapGroup content matching', () => {
    const oldText = '- 古代 {{c1::商鞅变法}}\n  - {{c2::西周}}';

    it('keeps FSRS with the same wrapped answers when map groups are renumbered', async () => {
        const one = card({
            id: 'm-one', type: 'map', deck: 'd', mapGroupId: 'mg1', mapGroup: 1,
            mapText: oldText, front: oldText, back: oldText, fsrs: fsrs(4), reviews: 4,
        });
        const two = card({
            id: 'm-two', type: 'map', deck: 'd', mapGroupId: 'mg1', mapGroup: 2,
            mapText: oldText, front: oldText, back: oldText, fsrs: fsrs(1), reviews: 1,
        });
        const { plugin, store, files } = fakePlugin([one, two]);
        const before = { one: one.fsrs, two: two.fsrs };

        expect(await syncMapGroup(plugin, one, '- 先秦 {{c2::商鞅变法}}\n  - 周朝 {{c1::西周}}')).toBe(true);

        expect(store.cards.map((entry) => entry.id).sort()).toEqual(['m-one', 'm-two']);
        const first = store.cards.find((entry) => entry.id === 'm-one')!;
        const second = store.cards.find((entry) => entry.id === 'm-two')!;
        expect(first.mapGroup).toBe(2);
        expect(second.mapGroup).toBe(1);
        expect(first.fsrs).toEqual(before.one);
        expect(second.fsrs).toEqual(before.two);
        expect(backups(files)).toEqual([]);
    });

    it('backs up the removed map card when groups merge and keeps the one with more history', async () => {
        const less = card({
            id: 'm-less', type: 'map', deck: 'd', mapGroupId: 'mg1', mapGroup: 1,
            mapText: '- {{c1::甲}}', front: '', back: '', fsrs: fsrs(1), reviews: 1,
        });
        const more = card({
            id: 'm-more', type: 'map', deck: 'd', mapGroupId: 'mg1', mapGroup: 2,
            mapText: '- {{c2::乙}}', front: '', back: '', fsrs: fsrs(6), reviews: 6,
        });
        const { plugin, store, files } = fakePlugin([less, more]);
        const preserved = more.fsrs;

        expect(await syncMapGroup(plugin, less, '- {{c1::甲}}\n- {{c1::乙}}')).toBe(true);

        expect(store.cards).toHaveLength(1);
        expect(store.cards[0].id).toBe('m-more');
        expect(store.cards[0].mapGroup).toBe(1);
        expect(store.cards[0].mapGroupId).toBe('mg1');
        expect(store.cards[0].fsrs).toEqual(preserved);
        const saved = backups(files);
        expect(saved).toHaveLength(1);
        expect(saved[0].id).toBe('m-less');
        expect(saved[0].fsrs).toEqual(less.fsrs);
    });

    it('keeps the same map card and FSRS when only text outside the holes changes', async () => {
        const old = card({
            id: 'm-one', type: 'map', deck: 'd', mapGroupId: 'mg1', mapGroup: 1,
            mapText: '- 商鞅 {{c1::变法}}', front: '', back: '', fsrs: fsrs(3), reviews: 3,
        });
        const { plugin, store, files } = fakePlugin([old]);
        const preserved = old.fsrs;

        expect(await syncMapGroup(plugin, old, '- 秦国 商鞅 {{c1::变法}}（前356年）')).toBe(true);

        expect(store.cards).toHaveLength(1);
        expect(store.cards[0].id).toBe('m-one');
        expect(store.cards[0].fsrs).toEqual(preserved);
        expect(store.cards[0].mapText).toBe('- 秦国 商鞅 {{c1::变法}}（前356年）');
        expect(backups(files)).toEqual([]);
    });
});
