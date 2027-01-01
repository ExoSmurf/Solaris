import { link } from '../../config/kitchen.ts';
import { recipeFor } from './cook.ts';
import { GRIDS, fitCurve } from './curves.ts';
import { CELLS } from './ground.ts';
import type { Dish } from './history.ts';
import { createPlateWorld } from './plateWorld.ts';
import type { PlateWorld } from './plateWorld.ts';
import { mix } from './random.ts';
import { SQUARES, layGround, plantSimple, simplify } from './simpleWorld.ts';
import type { Curves } from './strokeCoder.ts';
import type { PropModels } from './trees.ts';
import { CHECKS, readWorld, writeWorld } from './worldCode.ts';
import type { Base, WorldCode } from './worldCode.ts';
import { readBrush } from './worldLog.ts';
import type { Stroke, WorldLog } from './worldLog.ts';

/** What a plate needs to make worlds. */
export interface LinkFiles {
    heights: Uint8Array[];
    models: PropModels;
}

/** Called often during long work, so the page can draw a frame in the meantime. */
type Pause = () => Promise<void> | void;

export interface PackedWorld {
    code: string;
    /** False when the strokes did not fit, so the code keeps only a world that is close. */
    isExact: boolean;
}

export interface OpenedWorld extends Dish {
    /** `simple` was simplified for the link, and `different` was made again, but not in the same way as on the other computer. */
    accuracy: 'exact' | 'simple' | 'different';
}

const thriftsFrom = (first: number, count: number) => Array.from({ length: count }, (_, i) => first * 1.25 ** i);
/** Ways to write strokes as curves, from the most exact one: the grid of the knots, and how much worse a curve may get to save one bit. */
const ATTEMPTS = [
    ...thriftsFrom(0.02, 21).map((thrift) => ({ grid: 0, thrift })),
    ...thriftsFrom(0.15, 38).map((thrift) => ({ grid: 1, thrift })),
];
/** Parts of the trees that stay when a world is too long also in its biggest squares. */
const TREE_SHARES = [1, 2, 4, Infinity];
/** Missing water changes a world more than another color of the ground. */
const WATER_WEIGHT = 5;

/** Short sum of everything that one can see on the plate. */
function checkOf({ ground, trees }: PlateWorld) {
    const { height, water, block, stream } = ground;
    let sum = 0;
    for (let cell = 0; cell < CELLS; cell += 1) sum = Math.imul(sum ^ (height[cell] + water[cell] * 512 + block[cell] * 262144 + stream[cell]), 16777619);
    for (const { cell, model, turn } of trees.placed) sum = Math.imul(sum ^ (cell * 32 + model * 4 + turn), 16777619);
    return mix(sum) % CHECKS;
}

/** How different two worlds look: the average difference of heights, and more for every cell with other ground or water. */
export function differenceOf({ ground: a }: PlateWorld, { ground: b }: PlateWorld) {
    const isWet = ({ water, stream }: PlateWorld['ground'], cell: number) => water[cell] > 0 || stream[cell] > 0;
    let sum = 0;
    let land = 0;
    for (let cell = 0; cell < CELLS; cell += 1) {
        if (!a.isPlate[cell]) continue;
        land += 1;
        sum += Math.abs(a.height[cell] - b.height[cell]);
        if (isWet(a, cell) !== isWet(b, cell)) sum += WATER_WEIGHT;
        else if (!isWet(a, cell) && a.block[cell] !== b.block[cell]) sum += 1;
    }
    return sum / land;
}

async function remake(plate: PlateWorld, log: WorldLog, waterKind: number, pause: Pause) {
    const parts = plate.remake(log, waterKind);
    while (!parts.next().done) await pause();
}

/** Puts on the plate the world with which a simplified one is compared. */
async function makeBase(plate: PlateWorld, base: Base, log: WorldLog, waterKind: number, pause: Pause) {
    await remake(plate, { ...log, recipe: base === 'recipe' ? log.recipe : -1, strokes: [] }, waterKind, pause);
    if (base === 'empty') plate.ground.height.fill(0);
}

/** Tries a few numbers from 0 to `count` and returns the result for the lowest one that works. Every number over it has to work too. */
async function findLowest<Result>(count: number, attempt: (i: number) => Result | null, pause: Pause) {
    let best: Result | null = null;
    for (let low = 0, high = count; low < high;) {
        const middle = Math.floor((low + high) / 2);
        const result = attempt(middle);
        if (result === null) low = middle + 1;
        else high = middle;
        best = result ?? best;
        await pause();
    }
    return best;
}

function toCurves(strokes: Stroke[], { grid, thrift }: (typeof ATTEMPTS)[number]): Curves {
    return { grid, list: strokes.map((stroke) => fitCurve(stroke, GRIDS[grid], thrift)) };
}

/** The most exact curves that fit in a link. When they are too long also in their roughest form, every stroke of water stays in the place where it started, and the water finds its way down itself. */
async function writeCurves({ ground }: PlateWorld, log: WorldLog, pause: Pause) {
    const springs = log.strokes.map((stroke) => (readBrush(stroke.brush).tool === 'water' ? { ...stroke, points: stroke.points.map(() => stroke.points[0]) } : stroke));
    for (const strokes of [log.strokes, springs]) {
        const world = { type: 'curves', log: { ...log, strokes }, waterKind: ground.waterKind, isExact: false, check: 0 } as const;
        const found = await findLowest(ATTEMPTS.length, (i) => {
            const curves = toCurves(strokes, ATTEMPTS[i]);
            const code = writeWorld({ ...world, curves }, link.longest - 1);
            return code && { code, sign: (made: { isExact: boolean; check: number }) => writeWorld({ ...world, ...made, curves })! };
        }, pause);
        if (found) return found;
    }
    return null;
}

/** The world in the smallest squares that fit in a link, compared with its recipe, with the clean shape or with nothing, whichever is the shortest. */
async function writeSquares({ ground, trees }: PlateWorld, log: WorldLog, files: LinkFiles, pause: Pause) {
    const { waterKind } = ground;
    const bases = (['recipe', 'shape', 'empty'] as const).filter((base) => base !== 'recipe' || log.recipe >= 0);
    const plates = new Map<Base, PlateWorld>();
    for (const base of bases) {
        const plate = createPlateWorld(files);
        await makeBase(plate, base, log, waterKind, pause);
        plates.set(base, plate);
    }
    let shortest = '';
    for (const [square, share] of [...SQUARES.map((_, i) => [i, 1]), ...TREE_SHARES.map((part) => [SQUARES.length - 1, part])]) {
        shortest = '';
        for (const [base, plate] of plates) {
            const world = simplify(ground, trees.placed, plate.ground, plate.trees.placed, square);
            world.trees = world.trees.filter((_, i) => i % share === share - 1 || share === 1);
            const code = writeWorld({ type: 'squares', log: { ...log, strokes: [] }, waterKind, base, world })!;
            if (!shortest || code.length < shortest.length) shortest = code;
            await pause();
        }
        if (shortest.length <= link.longest) break;
    }
    return shortest;
}

/**
 * Packs the world on the plate into a code for a link. A code that makes exactly the same world always wins. When it is too long
 * for a message, the strokes become smooth curves or the world becomes big squares, whichever looks more like the world on the plate.
 */
export async function packLink(plate: PlateWorld, { shape, log }: Pick<Dish, 'shape' | 'log'>, files: LinkFiles, pause: Pause = () => {}): Promise<PackedWorld> {
    const { waterKind } = plate.ground;
    const code = log && writeWorld({ type: 'strokes', log, waterKind, isExact: true, check: checkOf(plate) }, link.longest);
    if (code) return { code, isExact: true };
    await pause();
    const made = createPlateWorld(files);
    const measure = async (text: string) => {
        await openLink(made, text, pause);
        return differenceOf(plate, made);
    };
    const curves = log && await writeCurves(plate, log, pause);
    let miss = Infinity;
    let signed = '';
    if (curves) {
        miss = await measure(curves.code);
        const check = checkOf(made);
        const isExact = check === checkOf(plate) && miss === 0;
        signed = curves.sign({ isExact, check });
        if (isExact) return { code: signed, isExact };
    }
    const squares = await writeSquares(plate, log ?? { shape, recipe: -1, seed: 0, strokes: [] }, files, pause);
    return { code: signed && miss <= await measure(squares) ? signed : squares, isExact: false };
}

/** Makes the world from a code on the plate. Throws before it touches the plate when the code is not a world. */
export const openLink = async (plate: PlateWorld, text: string, pause?: Pause) => openWorld(plate, readWorld(text), pause);

/** Makes the world that was read from a code on the plate. */
export async function openWorld(plate: PlateWorld, code: WorldCode, pause: Pause = () => {}): Promise<OpenedWorld> {
    const { log, waterKind } = code;
    const { ground, trees } = plate;
    const recipe = recipeFor(log.recipe, log.shape);
    if (code.type === 'squares') {
        await makeBase(plate, code.base, log, waterKind, pause);
        const before = [...trees.placed];
        trees.replace([]);
        layGround(code.world, ground);
        plate.drain();
        trees.replace(plantSimple(code.world, ground, before, trees.countOf));
        ground.waterKind = waterKind;
        ground.dirty.fill(1);
        return { shape: log.shape, recipe, log: null, accuracy: 'simple' };
    }
    await remake(plate, log, waterKind, pause);
    ground.waterKind = waterKind;
    if (checkOf(plate) !== code.check) return { shape: log.shape, recipe, log, accuracy: 'different' };
    return { shape: log.shape, recipe, log, accuracy: code.isExact ? 'exact' : 'simple' };
}
