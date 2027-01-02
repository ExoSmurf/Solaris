import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { adaptRecipe } from '../../src/scene/kitchen/cook.ts';
import { readHeights } from '../../src/scene/kitchen/heights.ts';
import { createLinkDesk } from '../../src/scene/kitchen/linkDesk.ts';
import type { LinkTask } from '../../src/scene/kitchen/linkDesk.ts';
import { LAYERS } from '../../src/scene/kitchen/plateCopy.ts';
import { createPlateWorld } from '../../src/scene/kitchen/plateWorld.ts';
import { recipes } from '../../src/scene/kitchen/recipes.ts';
import { brushNumber } from '../../src/scene/kitchen/worldLog.ts';
import type { WorldLog } from '../../src/scene/kitchen/worldLog.ts';

vi.setConfig({ testTimeout: 30_000 });

const files = {
    heights: readHeights(gunzipSync(readFileSync('public/kitchen/shapes.dat'))),
    models: JSON.parse(readFileSync('public/kitchen/props.json', 'utf8')),
};
const log: WorldLog = { shape: 0, recipe: 1, seed: 7, strokes: [{ brush: brushNumber('raise', 0), size: 1, points: [[90, 90], [96, 92], [103, 95]] }] };

class WorkerHere {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onerror: (() => void) | null = null;
    terminate = vi.fn();
    postMessage(task: LinkTask) {
        void self.onmessage!({ data: structuredClone(task) } as MessageEvent);
        vi.mocked(self.postMessage).mockImplementation((answer: unknown) => this.onmessage?.({ data: structuredClone(answer) }));
    }
}

class BlockedWorker extends WorkerHere {
    postMessage() {
        setTimeout(() => this.onerror?.());
    }
}

class ThrowingWorker {
    constructor() {
        throw new DOMException('blocked', 'SecurityError');
    }
}

beforeEach(async () => {
    vi.stubGlobal('self', { postMessage: vi.fn(), onmessage: null });
    vi.stubGlobal('requestAnimationFrame', (draw: () => void) => setTimeout(draw));
    vi.resetModules();
    await import('../../src/scene/kitchen/linkWorker.ts');
});
afterEach(() => vi.unstubAllGlobals());

it.each([['in a worker', WorkerHere], ['on the page, when workers are blocked', BlockedWorker], ['on the page, when the browser refuses to make a worker', ThrowingWorker]])('packs and opens the same world %s, and a broken code leaves the plate alone', async (_, FakeWorker) => {
    vi.stubGlobal('Worker', FakeWorker);
    const desk = createLinkDesk(files);
    const plate = createPlateWorld(files);
    for (const part of plate.remake(log)) void part;
    plate.ground.waterKind = 2;
    const { code, isExact } = await desk.pack({ shape: 0, log }, plate);
    expect(isExact).toBe(true);

    const other = createPlateWorld(files);
    const onRead = vi.fn(() => expect(other.ground.height.some(Boolean)).toBe(false));
    await expect(desk.open('broken!', other, onRead)).rejects.toThrow();
    expect(onRead).not.toHaveBeenCalled();
    const opened = await desk.open(code, other, onRead);
    expect(onRead).toHaveBeenCalledOnce();
    expect(opened).toMatchObject({ shape: 0, log, accuracy: 'exact' });
    expect(opened.recipe?.name).toBe(adaptRecipe(recipes[1], 0).recipe.name);
    for (const name of LAYERS) expect(other.ground[name]).toEqual(plate.ground[name]);
    expect(other.ground.waterKind).toBe(2);
    expect(other.trees.placed).toEqual(plate.trees.placed);
});
