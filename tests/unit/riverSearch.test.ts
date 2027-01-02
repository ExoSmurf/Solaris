import { afterEach, describe, expect, it, vi } from 'vitest';
import { CELLS, createGround } from '../../src/scene/kitchen/ground.ts';
import { createRiverSearch } from '../../src/scene/kitchen/riverSearch.ts';

afterEach(() => vi.unstubAllGlobals());

describe('createRiverSearch', () => {
    it('looks for rivers here when the browser refuses to make a worker', () => {
        vi.stubGlobal('Worker', class {
            constructor() {
                throw new DOMException('blocked', 'SecurityError');
            }
        });
        const { isPlate } = createGround();
        const search = createRiverSearch({ isPlate });
        const answer = search.find({ plan: { rivers: 0 }, sea: 0, isSea: new Uint8Array(CELLS), height: new Int16Array(CELLS), site: -1 });
        expect(answer.isReady).toBe(true);
        expect(answer.take().steps).toEqual([]);
        search.dispose();
    });
});
