import { describe, expect, it } from 'vitest';

import type { CardImage, CardRecord, ImageMask } from '../src/card';
import { saveImageGroups } from '../src/imageSync';
import type FakeCardPlugin from '../main';

function mask(x: number, y = 0.1, w = 0.2, h = 0.2): ImageMask {
    return { x, y, w, h };
}

function fsrs(reps: number): CardRecord['fsrs'] {
    return {
        reps, stability: 1, difficulty: 5, due: '2026-12-20T00:00:00.000Z',
    } as unknown as CardRecord['fsrs'];
}

function imageCard(
    id: string,
    groupId: number,
    masks: ImageMask[],
    options: {
        reps?: number;
        deck?: string;
        tags?: string[];
        childOf?: string;
        charBox?: ImageMask;
    } = {},
): CardRecord {
    const now = '2026-12-19T00:00:00.000Z';
    return {
        id,
        type: 'image',
        deck: options.deck ?? 'd',
        front: '![[img.png]]',
        back: '![[img.png]]',
        image: {
            path: 'img.png',
            groups: [{ id: groupId, masks }],
            ...(options.charBox ? { charBox: { ...options.charBox } } : {}),
        },
        source: { path: 'note.md', snapshot: 'img.png' },
        tags: options.tags ?? [],
        created: now,
        updated: now,
        ...(options.reps !== undefined ? { fsrs: fsrs(options.reps), reviews: options.reps } : {}),
        ...(options.childOf ? { childOf: options.childOf } : {}),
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
        createImageCards(image: CardImage, sourcePath: string): CardRecord[] {
            const now = new Date().toISOString();
            const embed = `![[${image.path}]]`;
            return image.groups.map((group) => ({
                id: `new-img-${++fresh}`,
                type: 'image' as const,
                deck: 'default',
                front: embed,
                back: embed,
                image: {
                    path: image.path,
                    groups: [{ id: group.id, masks: group.masks.map((entry) => ({ ...entry })) }],
                    ...(image.zoom !== undefined ? { zoom: image.zoom } : {}),
                    ...(image.charBox ? { charBox: { ...image.charBox } } : {}),
                },
                source: { path: sourcePath, snapshot: image.path },
                tags: [],
                created: now,
                updated: now,
            }));
        },
    };
    return { plugin: plugin as unknown as FakeCardPlugin, store, files };
}

function backups(files: Map<string, string>): CardRecord[] {
    return [...files.entries()]
        .filter(([path]) => path.includes('/sync-removed-'))
        .flatMap(([, text]) => JSON.parse(text) as CardRecord[]);
}

describe('saveImageGroups', () => {
    it('keeps FSRS on the surviving group when an earlier group is deleted and numbers shift', async () => {
        const deleted = imageCard('img-a', 1, [mask(0.1)], { reps: 5 });
        const survivor = imageCard('img-b', 2, [mask(0.5)], { reps: 2 });
        const { plugin, store, files } = fakePlugin([deleted, survivor]);
        const group = { id: 1, masks: [mask(0.5)] };
        const image: CardImage = { path: 'img.png', groups: [group] };

        expect(await saveImageGroups(plugin, deleted, image, [{ oldId: 2, group }], 'note.md')).toBe(true);

        expect(store.cards).toHaveLength(1);
        const kept = store.cards[0];
        expect(kept.id).toBe('img-b');
        expect(kept.image?.groups).toEqual([group]);
        expect(kept.fsrs).toEqual(survivor.fsrs);
        expect(backups(files)).toHaveLength(1);
        expect(backups(files)[0]).toMatchObject({ id: 'img-a', fsrs: deleted.fsrs });
    });

    it('keeps the old card with more history when one group is merged into another', async () => {
        const more = imageCard('img-more', 1, [mask(0.1)], { reps: 10 });
        const less = imageCard('img-less', 2, [mask(0.5)], { reps: 1 });
        const { plugin, store, files } = fakePlugin([more, less]);
        const group = { id: 1, masks: [mask(0.1), mask(0.5)] };
        const image: CardImage = { path: 'img.png', groups: [group] };

        expect(await saveImageGroups(plugin, less, image, [{ oldId: 2, group }], 'note.md')).toBe(true);

        expect(store.cards).toHaveLength(1);
        expect(store.cards[0].id).toBe('img-more');
        expect(store.cards[0].image?.groups).toEqual([group]);
        expect(store.cards[0].fsrs).toEqual(more.fsrs);
        expect(backups(files)).toHaveLength(1);
        expect(backups(files)[0]).toMatchObject({ id: 'img-less', fsrs: less.fsrs });
    });

    it('splits a group without copying FSRS to the new card, while inheriting deck, tags and parent', async () => {
        const old = imageCard('img-old', 1, [mask(0.1), mask(0.5)], {
            reps: 3, deck: 'med', tags: ['tag'], childOf: 'parent',
        });
        const { plugin, store, files } = fakePlugin([old]);
        const first = { id: 1, masks: [mask(0.1)] };
        const second = { id: 2, masks: [mask(0.5)] };
        const image: CardImage = { path: 'img.png', groups: [first, second] };

        expect(await saveImageGroups(plugin, old, image, [
            { oldId: 1, group: first },
            { oldId: 2, group: second },
        ], 'note.md')).toBe(true);

        expect(store.cards).toHaveLength(2);
        const kept = store.cards.find((entry) => entry.id === 'img-old')!;
        const added = store.cards.find((entry) => entry.id !== 'img-old')!;
        expect(kept.image?.groups).toEqual([first]);
        expect(kept.fsrs).toEqual(old.fsrs);
        expect(added.image?.groups).toEqual([second]);
        expect(added.fsrs).toBeUndefined();
        expect(added.deck).toBe('med');
        expect(added.tags).toEqual(['tag']);
        expect(added.childOf).toBe('parent');
        expect(backups(files)).toEqual([]);
    });

    it('keeps the same card and FSRS when a mask inside one group is resized', async () => {
        const old = imageCard('img-old', 1, [mask(0.1)], { reps: 4 });
        const { plugin, store, files } = fakePlugin([old]);
        const group = { id: 1, masks: [mask(0.15, 0.12, 0.25, 0.3)] };
        const image: CardImage = { path: 'img.png', groups: [group] };

        expect(await saveImageGroups(plugin, old, image, [{ oldId: 1, group }], 'note.md')).toBe(true);

        expect(store.cards).toHaveLength(1);
        expect(store.cards[0].id).toBe('img-old');
        expect(store.cards[0].image?.groups).toEqual([group]);
        expect(store.cards[0].fsrs).toEqual(old.fsrs);
        expect(backups(files)).toEqual([]);
    });

    it('copies or clears the framed reference character on every surviving group card', async () => {
        const old = imageCard('img-old', 1, [mask(0.1)], { reps: 2 });
        const { plugin, store } = fakePlugin([old]);
        const charBox = { x: 0.02, y: 0.03, w: 0.015, h: 0.02 };
        const first = { id: 1, masks: [mask(0.1)] };
        const second = { id: 2, masks: [mask(0.5)] };

        expect(await saveImageGroups(plugin, old, {
            path: 'img.png', groups: [first, second], charBox,
        }, [
            { oldId: 1, group: first },
            { oldId: 2, group: second },
        ], 'note.md')).toBe(true);

        expect(store.cards).toHaveLength(2);
        for (const entry of store.cards) expect(entry.image?.charBox).toEqual(charBox);

        const kept = store.cards.find((entry) => entry.id === 'img-old')!;
        expect(await saveImageGroups(plugin, kept, {
            path: 'img.png', groups: [first],
        }, [{ oldId: 1, group: first }], 'note.md')).toBe(true);
        expect(store.cards).toHaveLength(1);
        expect(store.cards[0].image?.charBox).toBeUndefined();
    });
});
