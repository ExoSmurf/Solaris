import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { MeshLambertMaterial } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { shapes } from '../../src/config/kitchen.ts';
import { createBrushes } from '../../src/scene/kitchen/brushes.ts';
import { readHeights } from '../../src/scene/kitchen/files.ts';
import { HALF, SIZE, createGround } from '../../src/scene/kitchen/ground.ts';
import { createProps } from '../../src/scene/kitchen/props.ts';
import { recipes } from '../../src/scene/kitchen/recipes.ts';
import { heightsOf, packWorld, unpackWorld } from '../../src/scene/kitchen/savedWorld.ts';
import { createWater } from '../../src/scene/kitchen/water.ts';

const file = (name: string) => readFileSync(new URL(`../../public/kitchen/${name}`, import.meta.url));
const heights = readHeights(gunzipSync(file('shapes.dat')));
const models = JSON.parse(file('props.json').toString());
const CENTER = HALF * SIZE + HALF;

async function createPlate() {
    const ground = createGround();
    return { ground, heights, props: await createProps(models, new MeshLambertMaterial(), ground, () => {}) };
}

beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => setTimeout(callback, 0));
});

afterEach(() => {
    vi.unstubAllGlobals();
});

it('a packed world comes back the same: ground, blocks, water, streams and trees', async () => {
    const plate = await createPlate();
    const { ground, props } = plate;
    const shape = shapes.findIndex(({ name }) => name === 'Alps');
    ground.height.set(heightsOf(shape, plate));
    ground.waterKind = 2;
    const water = createWater(ground, () => {});
    const brush = createBrushes(ground, water, () => {});
    for (let n = 0; n < 40; n += 1) brush.shape(CENTER - 60, 2, n % 2 ? 'raise' : 'dig', 1 / 20);
    brush.paintUnder(CENTER + 30, 20, 5);
    water.run(CENTER + 40, 9000);
    for (let n = 0; n < 600 && (water.isRunning || water.hasSplashes); n += 1) {
        water.trickle(1 / 60);
        water.settle(false);
    }
    for (let x = -90; x < 90; x += 6) props.plant(CENTER + x + 20 * SIZE);
    expect(props.placed.length).toBeGreaterThan(3);
    expect(ground.stream.some(Boolean)).toBe(true);
    expect(ground.water.some(Boolean)).toBe(true);

    const text = await packWorld({ shape, recipe: recipes[3] }, plate);
    const other = await createPlate();
    expect(await unpackWorld(text, other)).toEqual({ shape, recipe: recipes[3] });
    for (const layer of ['height', 'water', 'block', 'stream'] as const) expect(other.ground[layer].every((value, cell) => value === ground[layer][cell]), layer).toBe(true);
    expect(ground.stream.every((isStream, cell) => !isStream || other.ground.next[cell] === ground.next[cell])).toBe(true);
    expect(other.ground.waterKind).toBe(2);
    expect(other.props.placed).toEqual(props.placed.map((prop) => ({ ...prop, fall: 0, speed: 0 })));
    expect(text.length).toBeLessThan(100_000);
});

it('a world without a recipe comes back too, and text from another version is left alone', async () => {
    const plate = await createPlate();
    plate.ground.height.set(heightsOf(0, plate));
    const text = await packWorld({ shape: 0, recipe: null }, plate);
    expect(await unpackWorld(text, plate)).toEqual({ shape: 0, recipe: null });
    await expect(unpackWorld(btoa('something else'), plate)).rejects.toThrow();
});
