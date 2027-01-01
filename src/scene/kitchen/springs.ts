import { plate } from '../../config/kitchen.ts';
import { OBSIDIAN, isLava } from './blocks.ts';
import { CELLS, SIDES, SIZE, columnOf, disc, rowOf } from './ground.ts';
import type { Ground } from './ground.ts';
import type { Coder } from './rangeCoder.ts';
import { findRivers } from './rivers.ts';

/** A shorter river is only a few blocks of water, so it is not worth a place in the link. */
const SHORTEST = 24;
/** Streams this close to a river are a part of it. */
const NEAR = disc(4);
const SPRING_STEP = 4;
const MOST_SPRINGS = 48;
/** Rivers that carry at most this much water, from a thin stream to a river that grows as it wants. */
const WIDTHS = [300, 3000, CELLS];
const SMALLEST_LAKE = 60;
const BIGGEST_LAKE = 12_000;
const LAKE_STEP = 2;
const MOST_LAKES = 16;
/** A lake that does not hold in the simplified ground may be this much lower. */
const LAKE_DROP = 6;

type Plate = Pick<Ground, 'height' | 'water' | 'block' | 'stream' | 'next' | 'isPlate' | 'isRim'>;

/** Where the water of a world begins. The ground itself leads it down, so its way does not have to be written. */
export interface Springs {
    /** Starts of the rivers, the longest river first, with an index in `WIDTHS`. */
    rivers: { x: number; z: number; width: number }[];
    /** Lakes over the sea, the biggest first: a place inside and the level of the water. */
    lakes: { x: number; z: number; level: number }[];
}

/** How many cells every stream still runs, counted from its end. */
function measureStreams({ stream, next }: Plate) {
    const lengths = new Int32Array(CELLS);
    for (let start = 0; start < CELLS; start += 1) {
        const way: number[] = [];
        for (let cell = start; cell >= 0 && stream[cell] && !lengths[cell]; cell = next[cell]) {
            lengths[cell] = 1;
            way.push(cell);
        }
        const end = way.at(-1);
        if (end === undefined) continue;
        let length = stream[next[end]] ? lengths[next[end]] : 0;
        for (let cell = way.pop(); cell !== undefined; cell = way.pop()) lengths[cell] = length += 1;
    }
    return lengths;
}

function findStarts(world: Plate) {
    const { stream, next } = world;
    const lengths = measureStreams(world);
    const isTaken = new Uint8Array(CELLS);
    const starts = Array.from(lengths.keys()).filter((cell) => lengths[cell] >= SHORTEST).sort((a, b) => lengths[b] - lengths[a]);
    const rivers: Springs['rivers'] = [];
    for (const start of starts) {
        if (isTaken[start]) continue;
        const way = new Set<number>();
        for (let cell = start; cell >= 0 && stream[cell] && !isTaken[cell] && !way.has(cell); cell = next[cell]) way.add(cell);
        let covered = 0;
        for (const cell of way) {
            for (const step of NEAR) {
                if (isTaken[cell + step]) continue;
                isTaken[cell + step] = 1;
                covered += stream[cell + step] ?? 0;
            }
        }
        if (way.size < SHORTEST) continue;
        const across = covered / way.size;
        rivers.push({ x: Math.floor(columnOf(start) / SPRING_STEP), z: Math.floor(rowOf(start) / SPRING_STEP), width: across < 2 ? 0 : across < 4 ? 1 : 2 });
    }
    return rivers.slice(0, MOST_SPRINGS - 1);
}

function findLakes({ height, water }: Plate, sea: number) {
    const isSeen = new Uint8Array(CELLS);
    const lakes: (Springs['lakes'][number] & { size: number })[] = [];
    for (let start = 0; start < CELLS; start += 1) {
        const level = height[start] + water[start];
        if (!water[start] || isSeen[start] || level === sea) continue;
        const lake = [start];
        let deepest = start;
        isSeen[start] = 1;
        for (let i = 0; i < lake.length; i += 1) {
            const cell = lake[i];
            if (water[cell] > water[deepest]) deepest = cell;
            for (const side of SIDES) {
                const other = cell + side;
                if (!water[other] || isSeen[other] || height[other] + water[other] !== level) continue;
                isSeen[other] = 1;
                lake.push(other);
            }
        }
        if (lake.length < SMALLEST_LAKE) continue;
        lakes.push({ x: Math.floor(columnOf(deepest) / LAKE_STEP), z: Math.floor(rowOf(deepest) / LAKE_STEP), level, size: lake.length });
    }
    return lakes.sort((a, b) => b.size - a.size).slice(0, MOST_LAKES - 1).map(({ x, z, level }) => ({ x, z, level }));
}

/**
 * Finds where the rivers and the lakes of the world begin.
 * @param sea - level of the sea, which is not a lake
 */
export const findSprings = (world: Plate, sea: number): Springs => ({ rivers: findStarts(world), lakes: findLakes(world, sea) });

/** Cells that the lake covers at this level, or null when the ground does not hold it. */
function floodLake(from: number, level: number, { height, isPlate, isRim }: Plate) {
    const lake = new Set([from]);
    for (const cell of lake) {
        if (isRim[cell] || lake.size > BIGGEST_LAKE) return null;
        for (const side of SIDES) if (isPlate[cell + side] && height[cell + side] < level) lake.add(cell + side);
    }
    return lake;
}

/** Lets the water out of its springs on ground that has only the sea. The rivers dig their beds. */
export function openSprings({ rivers, lakes }: Springs, sea: number, world: Plate) {
    const { height, water, block, stream, next, isPlate } = world;
    const cool = (cell: number) => {
        if (isLava(block[cell])) block[cell] = OBSIDIAN;
    };
    if (rivers.length) {
        const springs = rivers.map(({ x, z, width }) => ({ cell: (z * SIZE + x) * SPRING_STEP + (SPRING_STEP / 2) * (SIZE + 1), most: WIDTHS[width] }));
        const isSea = Uint8Array.from(water, (depth) => Number(depth > 0));
        for (const [cell, depth, to] of findRivers({ plan: { springs }, sea, isSea, height, site: 0 }, isPlate).steps) {
            if (water[cell]) continue;
            cool(cell);
            water[cell] = depth;
            if (depth) continue;
            stream[cell] = 1;
            next[cell] = to;
        }
    }
    for (const { x, z, level } of lakes) {
        const from = (z * SIZE + x) * LAKE_STEP;
        if (!isPlate[from]) continue;
        for (let y = level; y > Math.max(height[from], level - LAKE_DROP); y -= 1) {
            const lake = floodLake(from, y, world);
            if (!lake) continue;
            for (const cell of lake) {
                cool(cell);
                water[cell] = Math.max(water[cell], y - height[cell]);
                stream[cell] = 0;
            }
            break;
        }
    }
}

/** Writes or reads the springs. */
export function codeSprings(coder: Coder, given?: Springs): Springs {
    const codeList = <Item>(most: number, list: Item[] | undefined, code: (item?: Item) => Item) => {
        const count = coder.pick(most, list?.length ?? 0);
        return Array.from({ length: count }, (_, i) => code(list?.[i]));
    };
    return {
        rivers: codeList(MOST_SPRINGS, given?.rivers, (river) => ({
            x: coder.pick(SIZE / SPRING_STEP, river?.x ?? 0), z: coder.pick(SIZE / SPRING_STEP, river?.z ?? 0), width: coder.pick(WIDTHS.length, river?.width ?? 0),
        })),
        lakes: codeList(MOST_LAKES, given?.lakes, (lake) => ({
            x: coder.pick(SIZE / LAKE_STEP, lake?.x ?? 0), z: coder.pick(SIZE / LAKE_STEP, lake?.z ?? 0), level: coder.pick(plate.highest * 2, lake?.level ?? 0),
        })),
    };
}
