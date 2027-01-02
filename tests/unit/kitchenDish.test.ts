/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JarName } from '../../src/config/kitchen.ts';
import type { TicketRow } from '../../src/scene/kitchen/census.ts';
import { CELLS } from '../../src/scene/kitchen/ground.ts';
import type { PropModels } from '../../src/scene/kitchen/trees.ts';

const packWorld = vi.hoisted(() => vi.fn());
const unpackWorld = vi.hoisted(() => vi.fn(async () => null));
vi.mock('../../src/scene/kitchen/savedWorld.ts', () => ({ packWorld, unpackWorld }));

import { createDish } from '../../src/scene/kitchen/kitchenDish.ts';
import { createPlateWorld } from '../../src/scene/kitchen/plateWorld.ts';

interface Snapshot {
    shape: number;
    kinds: Record<JarName, number>;
    name: string;
    note: string;
    ticket: TicketRow[];
    isServed: boolean;
    canUndo: boolean;
    accuracy: 'exact' | 'simple' | 'different' | null;
}

function makeDish(pack: ReturnType<typeof vi.fn>) {
    const simulation = createPlateWorld({ heights: [new Uint8Array(CELLS)], models: {} as PropModels });
    const state: Snapshot = {
        shape: 0,
        kinds: { grass: 0, sand: 0, snow: 0, rock: 0, water: 0, lava: 0, trees: 0 },
        name: '',
        note: '',
        ticket: [],
        isServed: false,
        canUndo: false,
        accuracy: null,
    };
    const store = {
        getSnapshot: () => state,
        update: (patch: Partial<Snapshot>) => Object.assign(state, patch),
    };
    const linkDesk = { pack, open: vi.fn(), dispose: vi.fn() } as unknown as Parameters<typeof createDish>[0]['linkDesk'];
    const dish = createDish({ simulation, drops: { clear: vi.fn() }, linkDesk, store });
    dish.begin(0, null);
    return { dish, state };
}

beforeEach(() => {
    localStorage.clear();
    packWorld.mockReset();
    unpackWorld.mockReset();
    unpackWorld.mockResolvedValue(null);
});

afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
});

describe('createDish', () => {
    it('tries packing again after a failure', async () => {
        const pack = vi.fn()
            .mockRejectedValueOnce(new Error('worker failed'))
            .mockResolvedValueOnce({ code: 'CODE', isExact: true });
        const { dish } = makeDish(pack);
        await expect(dish.packed()).rejects.toThrow('worker failed');
        await expect(dish.packed()).resolves.toEqual({ code: 'CODE', isExact: true });
        expect(pack).toHaveBeenCalledTimes(2);
    });

    it('does not repeat automatic packing every frame after a failure, but lets an explicit share try again', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const pack = vi.fn()
            .mockRejectedValueOnce(new Error('worker failed'))
            .mockResolvedValueOnce({ code: 'CODE', isExact: true });
        const { dish, state } = makeDish(pack);
        state.isServed = true;
        dish.packIfReady();
        await Promise.resolve();
        await Promise.resolve();
        expect(pack).toHaveBeenCalledTimes(1);
        dish.packIfReady();
        dish.packIfReady();
        expect(pack).toHaveBeenCalledTimes(1);
        await expect(dish.packed()).resolves.toEqual({ code: 'CODE', isExact: true });
        expect(pack).toHaveBeenCalledTimes(2);
    });

    it('does not let an older save overwrite a newer one', async () => {
        let finishFirst!: (text: string) => void;
        let finishSecond!: (text: string) => void;
        packWorld
            .mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve; }))
            .mockImplementationOnce(() => new Promise((resolve) => { finishSecond = resolve; }));
        const { dish } = makeDish(vi.fn().mockResolvedValue({ code: 'CODE', isExact: true }));
        dish.markChanged();
        dish.saveWhenStill(false);
        dish.markChanged();
        dish.saveWhenStill(false);
        finishSecond('newer');
        await Promise.resolve();
        await Promise.resolve();
        expect(localStorage.getItem('solaris-world')).toBe('newer');
        finishFirst('older');
        await Promise.resolve();
        await Promise.resolve();
        expect(localStorage.getItem('solaris-world')).toBe('newer');
    });
});
