import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { link, shapes } from '../../src/config/kitchen.ts';
import { fitCurve, drawCurve } from '../../src/scene/kitchen/curves.ts';
import { CELLS, SIDES, SIZE, createGround } from '../../src/scene/kitchen/ground.ts';
import { readHeights } from '../../src/scene/kitchen/heights.ts';
import { createPlateWorld } from '../../src/scene/kitchen/plateWorld.ts';
import type { PlateWorld } from '../../src/scene/kitchen/plateWorld.ts';
import { TooLongError, createModel, createReader, createWriter } from '../../src/scene/kitchen/rangeCoder.ts';
import { createRandom } from '../../src/scene/kitchen/random.ts';
import { recipes } from '../../src/scene/kitchen/recipes.ts';
import { VERSION, peekWorld, readWorld, writeWorld } from '../../src/scene/kitchen/worldCode.ts';
import { differenceOf, openLink, packLink } from '../../src/scene/kitchen/worldLink.ts';
import { findStillRivers, layRivers } from '../../src/scene/kitchen/stillRivers.ts';
import { brushNumber } from '../../src/scene/kitchen/worldLog.ts';
import type { Point, Stroke, WorldLog } from '../../src/scene/kitchen/worldLog.ts';

vi.setConfig({ testTimeout: 90_000 });

const file = (name: string) => readFileSync(new URL(`../../public/kitchen/${name}`, import.meta.url));
const files = { heights: readHeights(gunzipSync(file('shapes.dat'))), models: JSON.parse(file('props.json').toString()) };
const recipeOf = (name: string) => recipes.findIndex((recipe) => recipe.name === name);
const LAYERS = ['height', 'water', 'block', 'stream'] as const;

function line([x0, z0]: Point, [x1, z1]: Point, count: number, bend = 0): Point[] {
    return Array.from({ length: count }, (_, i) => {
        const t = i / (count - 1);
        return [Math.round(x0 + (x1 - x0) * t), Math.round(z0 + (z1 - z0) * t + Math.sin(t * Math.PI) * bend)];
    });
}

const strokes: Stroke[] = [
    { brush: brushNumber('clear', 0), size: 2, points: line([138, 138], [168, 118], 16) },
    { brush: brushNumber('raise', 0), size: 1, points: line([148, 143], [163, 128], 24) },
    { brush: brushNumber('snow', 0), size: 1, points: line([85, 105], [130, 108], 26, 14) },
    { brush: brushNumber('lava', 0), size: 1, points: line([102, 103], [115, 105], 20) },
    { brush: brushNumber('water', 0), size: 1, points: line([100, 118], [123, 133], 20) },
    { brush: brushNumber('smooth', 0), size: 2, points: line([60, 80], [90, 90], 20) },
    { brush: brushNumber('sand', 1), size: 1, points: line([53, 133], [88, 168], 20) },
    { brush: brushNumber('trees', 2), size: 1, points: line([63, 133], [93, 155], 24) },
];
const cherry: WorldLog = { shape: 0, recipe: recipeOf('Cherry season'), seed: 77, strokes };

function make(log: WorldLog) {
    const plate = createPlateWorld(files);
    Array.from(plate.remake(log));
    return plate;
}

const writeExact = (log: WorldLog, waterKind = 0, check = 0) => writeWorld({ type: 'strokes', log, waterKind, isExact: true, check })!;

/** Painting for about this many seconds: soft arcs with a shaking hand. */
function paintFor(seconds: number, tools: Stroke['brush'][]): Stroke[] {
    const { seed, next } = createRandom();
    seed(seconds);
    const list: Stroke[] = [];
    for (let left = seconds * 20; left > 0; left -= list.at(-1)!.points.length) {
        const [angle, far, turn] = [next() * 6.28, 20 + next() * 48, 0.5 + next() * 0.9];
        const [from, to] = [[angle, far], [angle + turn, Math.max(8, far + next() * 30 - 15)]].map(([a, d]) => [108 + Math.cos(a) * d, 108 + Math.sin(a) * d]);
        const count = 24 + Math.floor(next() * 40);
        const shake = () => (next() - 0.5) * 1.4;
        list.push({
            brush: tools[Math.floor(next() * tools.length)], size: Math.floor(next() * 3),
            points: Array.from({ length: count }, (_, i): Point => {
                const t = i / (count - 1);
                const soft = t * t * (3 - 2 * t);
                return [Math.round(from[0] + (to[0] - from[0]) * soft + shake()), Math.round(from[1] + (to[1] - from[1]) * soft + shake())];
            }),
        });
    }
    return list;
}

const SHAPING = [brushNumber('raise', 0), brushNumber('dig', 0), brushNumber('smooth', 0), brushNumber('snow', 0), brushNumber('water', 0), brushNumber('trees', 2)];

/** The tallest wall of water that nothing holds, in blocks. At the edge of the plate the sea may stand. */
function tallestWall({ ground: { water, isPlate, surface } }: PlateWorld) {
    let most = 0;
    for (let cell = 0; cell < CELLS; cell += 1) {
        if (!water[cell]) continue;
        for (const side of SIDES) most = Math.max(most, Math.min(water[cell], surface(cell) - (isPlate[cell + side] ? surface(cell + side) : 15)));
    }
    return most;
}

/** Layers in which the worlds differ. */
function differences(a: PlateWorld, b: PlateWorld) {
    const layers: string[] = LAYERS.filter((layer) => a.ground[layer].some((value, cell) => value !== b.ground[layer][cell]));
    const trees = ({ trees: { placed } }: PlateWorld) => placed.map(({ kind, model, cell, turn, isBurnt }) => [kind, model, cell, turn, isBurnt].join()).join(' ');
    return trees(a) === trees(b) ? layers : [...layers, 'trees'];
}

describe('range coder', () => {
    it('reads back what it wrote, also numbers that were unlikely', () => {
        const values = Array.from({ length: 400 }, (_, i) => (i * i * 7) % 5);
        const write = createWriter();
        const model = () => createModel([90, 1, 1, 1, 1]);
        const [a, b] = [model(), model()];
        for (const value of values) {
            write.learn(a, value);
            write.pick(1000, value * 199);
        }
        const text = write.end();
        expect(text).toMatch(/^[\w-]+$/);
        const read = createReader(text);
        for (const value of values) {
            expect(read.learn(b, 0)).toBe(value);
            expect(read.pick(1000, 0)).toBe(value * 199);
        }
        expect(() => createReader('abc!')).toThrow();
    });
});

describe('a world from its log', () => {
    it('is always the same, also when painted live with pauses and a mouse that comes too early', () => {
        const made = make(cherry);
        const live = createPlateWorld(files);
        live.start(cherry);
        for (let n = 0; n < 200; n += 1) live.tick();
        strokes.forEach(({ points, ...rest }, i) => {
            let at = 0;
            live.paintWith(cherry, { ...rest, points: [points[0]] }, () => points[at += 1] ?? null);
            while (live.isPainting) live.tick();
            for (let n = 0; n < i * 9; n += 1) live.tick();
        });
        live.finish();
        for (let n = 0; n < 50; n += 1) live.tick();
        expect(differences(made, live)).toEqual([]);
        expect(differences(made, make({ ...cherry, seed: 78 }))).toContain('trees');
    });

    it('a stroke writes down the points that it got', () => {
        const plate = createPlateWorld(files);
        plate.start({ shape: 3, recipe: -1, seed: 0 });
        const { points, ...rest } = strokes[1];
        const made: Stroke = { ...rest, points: [points[0]] };
        let at = 0;
        plate.paintWith(cherry, made, () => points[at += 1] ?? null);
        plate.finish();
        expect(made.points).toEqual([points[0]]);
        plate.paintWith(cherry, made, () => points[at += 1] ?? null);
        while (plate.isPainting) plate.tick();
        expect(made.points).toEqual(points);
    });

    it('a stroke that ends at once is made in the same way again', () => {
        const stroke: Stroke = { ...strokes[1], points: [strokes[1].points[0]] };
        const live = make({ ...cherry, strokes: [] });
        live.paintWith(cherry, stroke, () => null);
        live.finish();
        expect(differences(live, make({ ...cherry, strokes: [stroke] }))).toEqual([]);
    });

    it('clears trees, but leaves the ground', () => {
        const clean = make({ ...cherry, strokes: [] });
        const cleared = make({ ...cherry, strokes: strokes.slice(0, 1) });
        expect(cleared.trees.placed.length).toBeLessThan(clean.trees.placed.length);
        expect(differences(clean, cleared)).toEqual(['trees']);
    });
});

describe('strokes as curves', () => {
    it('start in the same place, stay near the hand and get rougher to save letters', () => {
        const [stroke] = paintFor(3, [0]);
        const misses = [0.02, 5, 300].map((thrift) => {
            const { knots } = fitCurve(stroke, 2, thrift);
            const drawn = drawCurve([stroke.points[0], ...knots.slice(1)], 2, stroke.points.length);
            expect(drawn[0]).toEqual(stroke.points[0]);
            expect(drawn).toHaveLength(stroke.points.length);
            return { knots: knots.length, far: Math.max(...drawn.map(([x, z], i) => Math.hypot(x - stroke.points[i][0], z - stroke.points[i][1]))) };
        });
        expect(misses[0].far).toBeLessThan(3);
        expect(misses[2].far).toBeLessThan(15);
        expect(misses[1].knots).toBeLessThan(misses[0].knots);
        expect(misses[2].knots).toBeLessThanOrEqual(misses[1].knots);
    });

    it('work for the shortest strokes and for one without a break', () => {
        for (const count of [1, 2, 3, 5000]) {
            const points = Array.from({ length: count }, (_, i): Point => [100 + Math.round(Math.sin(i / 9) * 30), 100 + Math.round(Math.cos(i / 7) * 30)]);
            const stroke = { brush: 0, size: 1, points };
            const log = { shape: 2, recipe: -1, seed: 0, strokes: [stroke] };
            const curves = { grid: 0, list: [fitCurve(stroke, 1, 0.02)] };
            const back = readWorld(writeWorld({ type: 'curves', log, waterKind: 0, isExact: false, check: 5, curves })!);
            expect(back).toMatchObject({ type: 'curves', isExact: false, check: 5 });
            expect(back.log.strokes[0].points).toHaveLength(count);
            expect(back.log.strokes[0].points[0]).toEqual(points[0]);
        }
    });
});

describe('still rivers', () => {
    const slope = () => {
        const ground = createGround();
        for (let cell = 0; cell < CELLS; cell += 1) ground.height[cell] = ground.isPlate[cell] ? 20 + Math.floor((cell % SIZE) / 4) : 0;
        return ground;
    };

    it('are found as strokes and lie on the ground again, and they never run up', () => {
        const ground = slope();
        for (let x = 300; x > 150; x -= 1) {
            const cell = 216 * SIZE + x;
            ground.stream[cell] = 1;
            ground.next[cell] = cell - 1;
        }
        const rivers = findStillRivers(ground);
        expect(rivers).toHaveLength(1);
        const other = slope();
        for (let cell = 0; cell < CELLS; cell += 1) if (cell % SIZE > 200 && cell % SIZE < 205) other.height[cell] += 9;
        layRivers(other, rivers);
        const wet = [...other.stream.keys()].filter((cell) => other.stream[cell]);
        expect(wet.length).toBeGreaterThan(140);
        for (const cell of wet) {
            expect(SIDES).toContain(other.next[cell] - cell);
            expect(other.height[other.next[cell]]).toBeLessThanOrEqual(other.height[cell]);
        }
        expect(other.water.every((depth) => depth === 0)).toBe(true);
    });
});

describe('link to a world', () => {
    it('keeps the log: a recipe takes a few letters, and strokes come back point by point', () => {
        expect(writeExact({ ...cherry, strokes: [] }).length).toBeLessThan(8);
        const code = writeExact(cherry, 2, 99);
        expect(readWorld(code)).toEqual({ type: 'strokes', log: cherry, waterKind: 2, isExact: true, check: 99 });
        expect(peekWorld(code)).toEqual({ shape: 0, recipe: cherry.recipe, isSimple: false });
        expect(peekWorld('!')).toBeNull();
        const wild = Array.from({ length: 40 }, (_, i): Stroke => ({ brush: i % 9, size: i % 3, points: [[0, 215], [215, 0], [215, 215], [0, 0]] }));
        expect(readWorld(writeExact({ ...cherry, strokes: wild })).log.strokes).toEqual(wild);
    });

    it('is not written when it gets too long', () => {
        expect(writeWorld({ type: 'strokes', log: cherry, waterKind: 0, isExact: true, check: 0 }, 50)).toBeNull();
        const endless = { ...cherry, strokes: Array.from({ length: 13 }, () => ({ brush: 0, size: 0, points: Array<Point>(1000).fill([9, 9]) })) };
        expect(writeWorld({ type: 'strokes', log: endless, waterKind: 0, isExact: true, check: 0 })).toBeNull();
        const writer = createWriter(1);
        expect(() => { for (let i = 0; i < 99; i += 1) writer.pick(2, 1); }).toThrow(TooLongError);
    });

    it('opens exactly the same world while the code is short enough', async () => {
        const plate = make(cherry);
        const { code, isExact } = await packLink(plate, dishOf(cherry), files);
        expect(isExact).toBe(true);
        expect(code.length).toBeLessThan(170);
        const other = createPlateWorld(files);
        expect(await openLink(other, code)).toMatchObject({ shape: 0, accuracy: 'exact', log: cherry });
        expect(differences(plate, other)).toEqual([]);
    });

    it('with too many strokes keeps them as curves, which are closer than big squares and have no walls of water', async () => {
        const log = { ...cherry, strokes: paintFor(125, SHAPING) };
        const plate = make(log);
        expect(writeExact(log).length).toBeGreaterThan(link.longest);
        const { code, isExact } = await packLink(plate, dishOf(log), files);
        expect(isExact).toBe(false);
        expect(code.length).toBeLessThanOrEqual(link.longest);
        expect(peekWorld(code)?.isSimple).toBe(true);
        expect(readWorld(code).type).toBe('curves');
        const other = createPlateWorld(files);
        expect(await openLink(other, code)).toMatchObject({ accuracy: 'simple' });
        const squares = createPlateWorld(files);
        await openLink(squares, (await packLink(plate, { shape: 0, log: null }, files)).code);
        expect(differenceOf(plate, other)).toBeLessThan(differenceOf(plate, squares) / 2);
        for (const world of [plate, other, squares]) expect(tallestWall(world)).toBeLessThan(4);
    });

    it('curves that make exactly the same world have no warning', async () => {
        const points = Array.from({ length: 3200 }, (_, i): Point => [(i * 97) % 200, (i * 61) % 200]);
        const log: WorldLog = { shape: 1, recipe: -1, seed: 0, strokes: [{ brush: brushNumber('clear', 0), size: 0, points }] };
        expect(writeExact(log).length).toBeGreaterThan(link.longest);
        const { code, isExact } = await packLink(make(log), dishOf(log), files);
        expect(isExact).toBe(true);
        expect(code.length).toBeLessThanOrEqual(link.longest);
        expect(peekWorld(code)?.isSimple).toBe(false);
        expect(await openLink(createPlateWorld(files), code)).toMatchObject({ accuracy: 'exact' });
    });

    it('when curves are too far from the world, keeps big squares with one level of water and shallow rivers', async () => {
        const wild = Array.from({ length: 90 }, (_, n): Stroke => ({
            brush: strokes[1 + (n % 7)].brush, size: n % 3,
            points: Array.from({ length: 30 }, (__, i): Point => [60 + ((n * 37 + i * 3) % 90), 60 + ((n * 53 + ((i * i) % 11) * 2) % 90)]),
        }));
        const log = { ...cherry, strokes: wild };
        const plate = make(log);
        const { code, isExact } = await packLink(plate, dishOf(log), files);
        expect(isExact).toBe(false);
        expect(code.length).toBeLessThanOrEqual(link.longest);
        const back = readWorld(code);
        if (back.type !== 'squares') throw new Error('The test needs a world that is better in squares.');
        const other = createPlateWorld(files);
        expect(await openLink(other, code)).toMatchObject({ accuracy: 'simple', log: null });
        expect(other.ground.stream.includes(1)).toBe(back.world.rivers.length > 0);
        const levels = [...other.ground.water].flatMap((depth, cell) => (depth ? [depth + other.ground.height[cell]] : []));
        expect(new Set(levels).size).toBe(1);
        expect(levels[0]).toBeLessThanOrEqual(15);
        expect(tallestWall(plate)).toBeLessThan(4);
        expect(differenceOf(plate, other)).toBeLessThan(5);
    });

    it('leaves out rivers that do not fit', async () => {
        const plate = make({ shape: 1, recipe: -1, seed: 0, strokes: [] });
        const { ground } = plate;
        for (let cell = 0; cell < CELLS; cell += 1) {
            const [x, z] = [cell % SIZE, Math.floor(cell / SIZE)];
            ground.height[cell] = ground.isPlate[cell] ? 20 + Math.floor(z / 4) + (Math.imul(Math.floor(x / 20) * 31 + Math.floor(z / 20) * 17, 2654435761) >>> 27) : 0;
            if (x % 12 !== 0 || z < 60 || z > 370 || !ground.isPlate[cell]) continue;
            ground.stream[cell] = 1;
            ground.next[cell] = cell - SIZE;
        }
        const all = findStillRivers(ground).length;
        const { code } = await packLink(plate, { shape: 1, log: null }, files);
        expect(code.length).toBeLessThanOrEqual(link.longest);
        const back = readWorld(code);
        expect(all).toBeGreaterThan(20);
        expect(back.type === 'squares' && back.world.rivers.length).toBeLessThan(all);
    });

    it('a world without a log is simplified too, and a broken code leaves the plate alone', async () => {
        const plate = make({ shape: shapes.length - 1, recipe: -1, seed: 0, strokes: strokes.slice(1, 3) });
        const { code, isExact } = await packLink(plate, { shape: shapes.length - 1, log: null }, files);
        expect(isExact).toBe(false);
        expect(code.length).toBeLessThan(300);
        const before = plate.ground.height.slice();
        await expect(openLink(plate, 'zzzz')).rejects.toThrow();
        expect(plate.ground.height).toEqual(before);
    });

    it('no text breaks the page: it is a world or an error, and an old version is always an error', async () => {
        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
        const { seed, next } = createRandom();
        seed(3);
        const noise = () => Array.from({ length: 1 + Math.floor(next() * 60) }, () => letters[Math.floor(next() * 64)]).join('');
        const broken = [...OLD_CODE].map((_, i) => OLD_CODE.slice(0, i) + 'Q' + OLD_CODE.slice(i + 1)).filter((_, i) => i % 20 === 0);
        for (const code of ['', ...Array.from({ length: 30 }, noise), ...broken]) {
            let world;
            try {
                world = readWorld(code);
            } catch (error) {
                expect(error).toBeInstanceOf(Error);
                continue;
            }
            for (const { points, size } of world.log.strokes) {
                expect(size).toBeLessThan(3);
                expect(points.flat().every((place) => place >= 0 && place < 216)).toBe(true);
            }
        }
        for (const code of [broken[3], OLD_CODE.slice(0, 20), OLD_CODE + 'zzzz']) await openLink(createPlateWorld(files), code).catch((error) => expect(error).toBeInstanceOf(Error));
        expect(VERSION).toBe(2);
        expect(() => readWorld('EHfZifZFtlVhtkKA7S6rXPsTic5QtT-4G82E3X7J9XPttQehTOR3N5Kvip3Eg')).toThrow('another version');
    });

    it('old codes still make the same worlds. When this fails, the version in worldCode.ts has to change', async () => {
        const opened = await openLink(createPlateWorld(files), OLD_CODE);
        expect(opened.accuracy).toBe('exact');
    });
});

const dishOf = (log: WorldLog) => ({ shape: log.shape, log });
const OLD_CODE = 'IHdKD-fxjSUxV47RtrDeAhBePciG8m8XzJkLyVbPQBYWYjVt8HiKT8fXOGNmJTvxRhzkkMo-oKB-TBC8VHeH8tDOghvObDmWdZhArZFQ';
