import { CELLS, SIDES, SIZE, columnOf, rowOf } from './ground.ts';
import type { Ground } from './ground.ts';
import { recipeFor } from './cook.ts';
import { heightsOf } from './heights.ts';
import type { Dish } from './history.ts';
import { recipes } from './recipes.ts';
import { propKinds } from './trees.ts';
import type { Trees } from './trees.ts';
import { VERSION as LOG_VERSION } from './worldCode.ts';
import type { Point, Stroke, WorldLog } from './worldLog.ts';

/** Changes with the format, the shapes or the recipes, so an old world is not read in a wrong way. */
const VERSION = 1;
const HEADER = 6;
const PROP = 6;

interface World {
    ground: Ground;
    trees: Pick<Trees, 'placed' | 'replace'>;
    /** Heights of every shape, from 0 to 255. */
    heights: Uint8Array[];
}

async function pass(bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream) {
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(through)).arrayBuffer());
}

/** Bytes that come first in every number, and then the ones that come second: such a list packs better. */
function splitBytes(numbers: Int16Array) {
    const count = numbers.length;
    const bytes = new Uint8Array(count * 2);
    for (let i = 0; i < count; i += 1) {
        bytes[i] = numbers[i];
        bytes[i + count] = numbers[i] >> 8;
    }
    return bytes;
}

function joinBytes(bytes: Uint8Array) {
    const count = bytes.length / 2;
    return Int16Array.from({ length: count }, (_, i) => bytes[i] | (bytes[i + count] << 8));
}

/** The log as a list of numbers, or an empty one. */
function listLog(log: WorldLog | null) {
    if (!log) return [];
    return [LOG_VERSION, log.recipe, log.seed, ...log.strokes.flatMap(({ brush, size, points }) => [brush, size, points.length, ...points.flat()])];
}

/** Reads the log back. A log from an older version would make another world, so it gives null. */
function readLog(list: Int16Array, shape: number): WorldLog | null {
    const [version, recipe, seed] = list;
    if (version !== LOG_VERSION) return null;
    const strokes: Stroke[] = [];
    for (let at = 3; at < list.length;) {
        const [brush, size, count] = list.subarray(at, at + 3);
        const places = list.subarray(at + 3, at + 3 + count * 2);
        strokes.push({ brush, size, points: Array.from({ length: count }, (_, i): Point => [places[i * 2], places[i * 2 + 1]]) });
        at += 3 + count * 2;
    }
    return { shape, recipe, seed, strokes };
}

/**
 * Packs the plate into text, usually 25 to 90 thousand characters. It keeps only what differs from the clean shape,
 * and the level of water in place of its depth, because lakes are flat and pack well. Its log comes at the end.
 */
export async function packWorld({ shape, recipe, log }: Dish, { ground, trees, heights }: World) {
    const { height, water, block, stream, next, waterKind, under } = ground;
    const clean = heightsOf(shape, { ground, heights });
    const planted = trees.placed.flatMap(({ kind, model, cell, turn, isBurnt }) => [propKinds.indexOf(kind), model, columnOf(cell), rowOf(cell), turn, Number(isBurnt)]);
    const start = HEADER + planted.length;
    const made = listLog(log);
    const numbers = new Int16Array(start + CELLS * 4 + made.length);
    numbers.set(made, start + CELLS * 4);
    numbers.set([VERSION, shape, recipes.findIndex(({ name }) => name === recipe?.name), waterKind, under, trees.placed.length]);
    numbers.set(planted, HEADER);
    let level = 0;
    for (let cell = 0; cell < CELLS; cell += 1) {
        const at = start + cell;
        numbers[at] = height[cell] - clean[cell];
        numbers[at + CELLS] = block[cell];
        if (water[cell]) {
            const change = height[cell] + water[cell] - level;
            numbers[at + CELLS * 2] = change < 0 ? change : change + 1;
            level += change;
        }
        if (stream[cell]) numbers[at + CELLS * 3] = SIDES.indexOf(next[cell] - cell) + 1;
    }
    const packed = await pass(splitBytes(numbers), new CompressionStream('deflate-raw'));
    return btoa(Array.from(packed, (byte) => String.fromCharCode(byte)).join(''));
}

/**
 * Puts a packed world on the plate. Returns what was cooked, or null when the text is from an older version of the kitchen.
 */
export async function unpackWorld(text: string, { ground, trees, heights }: World): Promise<Dish | null> {
    const packed = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
    const numbers = joinBytes(await pass(packed, new DecompressionStream('deflate-raw')));
    const [version, shape, recipe, waterKind, under, count] = numbers;
    const start = HEADER + count * PROP;
    if (version !== VERSION || numbers.length < start + CELLS * 4) return null;

    const { height, water, block, stream, next } = ground;
    const clean = heightsOf(shape, { ground, heights });
    let level = 0;
    for (let cell = 0; cell < CELLS; cell += 1) {
        const at = start + cell;
        const change = numbers[at + CELLS * 2];
        const side = numbers[at + CELLS * 3];
        height[cell] = clean[cell] + numbers[at];
        block[cell] = numbers[at + CELLS];
        if (change) level += change < 0 ? change : change - 1;
        water[cell] = change ? level - height[cell] : 0;
        stream[cell] = side ? 1 : 0;
        if (side) next[cell] = cell + SIDES[side - 1];
    }
    ground.waterKind = waterKind;
    ground.under = under;
    ground.dirty.fill(1);
    trees.replace(Array.from({ length: count }, (_, i) => {
        const [kind, model, column, row, turn, isBurnt] = numbers.subarray(HEADER + i * PROP);
        const cell = row * SIZE + column;
        return { kind: propKinds[kind], model, cell, y: height[cell], fall: 0, speed: 0, turn, isBurnt: isBurnt === 1 };
    }));
    const log = readLog(numbers.subarray(start + CELLS * 4), shape);
    if (!log) return { shape, recipe: recipes[recipe] ?? null, log };
    return { shape, recipe: recipeFor(log.recipe, shape), log };
}
