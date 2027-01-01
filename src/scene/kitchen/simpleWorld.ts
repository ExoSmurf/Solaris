import { plate } from '../../config/kitchen.ts';
import { blocks, isLava } from './blocks.ts';
import { CELLS, HALF, SIZE, columnOf, hash, rowOf } from './ground.ts';
import type { Ground } from './ground.ts';
import { createModel } from './rangeCoder.ts';
import type { Coder, Model } from './rangeCoder.ts';
import { lengthOf } from './steadyMath.ts';
import { layRivers } from './stillRivers.ts';
import { codeCurves } from './strokeCoder.ts';
import type { Curves } from './strokeCoder.ts';
import { propKinds } from './trees.ts';
import type { Prop } from './trees.ts';
import type { Stroke } from './worldLog.ts';

/** Widths of the big squares, from the most exact. Every one divides the plate evenly. */
export const SQUARES = [6, 8, 9, 12, 18, 24, 36];
const HEIGHT_STEP = 2;
const TREE_STEP = 6;
const HIGHEST_CHANGE = 140;
const FAR = 12;
const MOST_TREES = 512;
/** Water that covers fewer cells on one level is not a sea. */
const SMALLEST_SEA = 250;

type Plate = Pick<Ground, 'height' | 'water' | 'block' | 'stream' | 'next' | 'isPlate'>;

/** What differs from another world, in big squares. */
export interface SimpleWorld {
    /** Index in `SQUARES`. */
    square: number;
    /** Change of the height of every big square, in steps. */
    heights: number[];
    /** New main block, or -1 where it stayed. */
    blocks: number[];
    /** Level of the only water that is left, at the bottom of the world, or 0 when there is none. */
    sea: number;
    /** Whether every tree of the other world still stands. */
    kept: boolean[];
    trees: { kind: number; x: number; z: number }[];
    /** Rivers that only lie on the ground, the biggest first. */
    rivers: Stroke[];
}

/** Big squares on the plate, by row, with their cells. */
function squaresOf(step: number, isPlate: Uint8Array) {
    const side = SIZE / step;
    return Array.from({ length: side * side }, (_, i) => {
        const cells: number[] = [];
        const x = (i % side) * step;
        const z = Math.floor(i / side) * step;
        for (let cell = z * SIZE + x; cell < (z + step) * SIZE; cell += SIZE) {
            for (let u = 0; u < step; u += 1) if (isPlate[cell + u]) cells.push(cell + u);
        }
        return cells;
    });
}

function mostCommon(cells: number[], block: Uint8Array) {
    const counts = new Uint32Array(blocks.length);
    for (const cell of cells) counts[block[cell]] += 1;
    return counts.indexOf(Math.max(...counts));
}

/** The low level on which most of the water stands. Rivers, lakes in the mountains and water lifted by the brush are higher. */
function findSea({ height, water }: Plate) {
    const counts = new Uint32Array(plate.seaLimit + 1);
    for (let cell = 0; cell < CELLS; cell += 1) {
        const level = height[cell] + water[cell];
        if (water[cell] && level <= plate.seaLimit) counts[level] += 1;
    }
    const most = Math.max(...counts);
    return most < SMALLEST_SEA ? 0 : counts.indexOf(most);
}

function measure(cells: number[], { height, block }: Plate) {
    return {
        height: cells.reduce((sum, cell) => sum + height[cell], 0) / cells.length,
        block: mostCommon(cells, block),
    };
}

const nameOf = ({ kind, model, cell, turn }: Prop) => [kind, model, cell, turn].join();

/** Describes the world as changes of another one. */
export function simplify(now: Plate, trees: readonly Prop[], before: Plate, treesBefore: readonly Prop[], square: number): SimpleWorld {
    const simple: SimpleWorld = { square, heights: [], blocks: [], sea: findSea(now), kept: [], trees: [], rivers: [] };
    for (const cells of squaresOf(SQUARES[square], now.isPlate)) {
        if (!cells.length) {
            simple.heights.push(0);
            simple.blocks.push(-1);
            continue;
        }
        const a = measure(cells, before);
        const b = measure(cells, now);
        const change = Math.round((b.height - a.height) / HEIGHT_STEP);
        simple.heights.push(Math.max(-HIGHEST_CHANGE, Math.min(HIGHEST_CHANGE, change)));
        simple.blocks.push(b.block === a.block ? -1 : b.block);
    }
    const standing = new Set(trees.map(nameOf));
    const old = new Set(treesBefore.map(nameOf));
    simple.kept = treesBefore.map((tree) => standing.has(nameOf(tree)));
    simple.trees = trees.filter((tree) => !old.has(nameOf(tree))).slice(0, MOST_TREES - 1).map(({ kind, cell }) => ({
        kind: propKinds.indexOf(kind), x: Math.floor(columnOf(cell) / TREE_STEP), z: Math.floor(rowOf(cell) / TREE_STEP),
    }));
    return simple;
}

/** Height at the cell, smooth between the middles of the big squares. */
function blend(heights: number[], step: number, cell: number) {
    const side = SIZE / step;
    const x = Math.max(0, Math.min(side - 1, (columnOf(cell) + 0.5) / step - 0.5));
    const z = Math.max(0, Math.min(side - 1, (rowOf(cell) + 0.5) / step - 0.5));
    const [left, top] = [Math.floor(x), Math.floor(z)];
    const at = (u: number, v: number) => heights[Math.min(side - 1, top + v) * side + Math.min(side - 1, left + u)];
    const [u, v] = [x - left, z - top];
    return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}

/** The big square for the cell. Near the edges it is sometimes the next one, so the borders are not straight lines. */
function looseSquare(cell: number, step: number) {
    const spread = (salt: number) => Math.round((hash(cell, salt, 5) - 0.5) * step * 0.7);
    const x = Math.max(0, Math.min(SIZE - 1, columnOf(cell) + spread(1)));
    const z = Math.max(0, Math.min(SIZE - 1, rowOf(cell) + spread(2)));
    return Math.floor(z / step) * (SIZE / step) + Math.floor(x / step);
}

/** Changes the world on the plate into the simplified one, with one level of water at the bottom and rivers that lie on the ground. Returns its trees. */
export function applySimple(simple: SimpleWorld, world: Plate, treesBefore: readonly Prop[]): Prop[] {
    const { height, water, block, stream, isPlate } = world;
    const step = SQUARES[simple.square];
    stream.fill(0);
    for (let cell = 0; cell < CELLS; cell += 1) {
        if (!isPlate[cell]) continue;
        const change = Math.round(blend(simple.heights, step, cell) * HEIGHT_STEP);
        height[cell] = Math.max(0, height[cell] + change);
        water[cell] = Math.max(0, simple.sea - height[cell]);
        const painted = simple.blocks[looseSquare(cell, step)];
        if (painted >= 0) block[cell] = painted;
    }
    layRivers(world, simple.rivers);
    const added = simple.trees.map(({ kind, x, z }, i): Prop => ({
        kind: propKinds[kind], model: 0, cell: (z * TREE_STEP + TREE_STEP / 2) * SIZE + x * TREE_STEP + TREE_STEP / 2, y: 0, fall: 0, speed: 0, turn: i % 4, isBurnt: false,
    }));
    return [...treesBefore.filter((_, i) => simple.kept[i]), ...added]
        .filter(({ cell }) => isPlate[cell] && water[cell] < 5 && !stream[cell])
        .map((tree) => ({ ...tree, y: height[tree.cell], isBurnt: tree.isBurnt || (isLava(block[tree.cell]) && tree.kind !== 'strange') }));
}

/** Writes or reads the big squares. What a neighbor has is the best guess, so only the surprises take space. `curves` are the rivers as curves. */
export function codeSimple(coder: Coder, given: SimpleWorld | null, curves?: Curves): SimpleWorld {
    const square = coder.pick(SQUARES.length, given?.square ?? 0);
    const side = SIZE / SQUARES[square];
    const simple: SimpleWorld = { square, heights: [], blocks: [], sea: coder.pick(plate.seaLimit + 1, given?.sea ?? 0), kept: [], trees: [], rivers: [] };
    const around = Array.from({ length: 4 }, (_, i) => createModel(Array.from({ length: FAR * 2 + 2 }, (__, n) => (n === FAR ? 60 : Math.max(1, [0, 2, 8, 20][i] - Math.abs(n - FAR) * 2)))));
    const isNew = [0, 1, 2].map(() => createModel([8, 8]));
    const isSame = createModel([20, 4]);
    const flag = (models: Model[], i: number, value: boolean) => coder.learn(models[i], Number(value)) === 1;
    const before = (list: number[], i: number, otherwise: number) => [i % side ? list[i - 1] : otherwise, i >= side ? list[i - side] : otherwise];
    const isOnPlate = (i: number) => lengthOf(((i % side) + 0.5) * SQUARES[square] - HALF, (Math.floor(i / side) + 0.5) * SQUARES[square] - HALF) < HALF + SQUARES[square];

    function codeChanges(list: number[], values: number[] | undefined, count: number) {
        const models = isNew.map(({ counts }) => createModel(counts));
        const same = createModel(isSame.counts);
        for (let i = 0; i < side * side; i += 1) {
            if (!isOnPlate(i)) {
                list.push(-1);
                continue;
            }
            const near = before(list, i, -1);
            const value = values?.[i] ?? -1;
            if (!flag(models, near.filter((other) => other >= 0).length, value >= 0)) {
                list.push(-1);
                continue;
            }
            const guess = near[0] >= 0 ? near[0] : near[1];
            const isGuessed = guess >= 0 && coder.learn(same, Number(value !== guess)) === 0;
            list.push(isGuessed ? guess : coder.pick(count, value));
        }
    }

    for (let i = 0; i < side * side; i += 1) {
        if (!isOnPlate(i)) {
            simple.heights.push(0);
            continue;
        }
        const [left, top] = before(simple.heights, i, 0);
        const guess = Math.trunc((left + top) / 2);
        const rough = Math.abs(left - top) + Math.abs(guess);
        const model = around[rough === 0 ? 0 : rough < 3 ? 1 : rough < 8 ? 2 : 3];
        const miss = (given?.heights[i] ?? 0) - guess;
        const code = coder.learn(model, Math.abs(miss) <= FAR ? miss + FAR : FAR * 2 + 1);
        simple.heights.push(code <= FAR * 2 ? guess + code - FAR : coder.pick(HIGHEST_CHANGE * 2 + 1, (given?.heights[i] ?? 0) + HIGHEST_CHANGE) - HIGHEST_CHANGE);
    }
    codeChanges(simple.blocks, given?.blocks, blocks.length);
    const stays = createModel([4, 12]);
    const old = coder.pick(MOST_TREES, given?.kept.length ?? 0);
    for (let i = 0; i < old; i += 1) simple.kept.push(coder.learn(stays, Number(given?.kept[i] ?? false)) === 1);
    const count = coder.pick(MOST_TREES, given?.trees.length ?? 0);
    const kinds = createModel(propKinds.map(() => 4));
    for (let i = 0; i < count; i += 1) {
        const tree = given?.trees[i];
        simple.trees.push({ kind: coder.learn(kinds, tree?.kind ?? 0), x: coder.pick(SIZE / TREE_STEP, tree?.x ?? 0), z: coder.pick(SIZE / TREE_STEP, tree?.z ?? 0) });
    }
    simple.rivers = codeCurves(coder, given?.rivers, curves);
    return simple;
}
