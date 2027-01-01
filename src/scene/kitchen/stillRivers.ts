import { OBSIDIAN, isLava } from './blocks.ts';
import { CELLS, SIDES, SIZE, columnOf, disc, rowOf } from './ground.ts';
import type { Ground } from './ground.ts';
import type { Point, Stroke } from './worldLog.ts';

/** A shorter river is only a few blocks of water, so it is not worth a place in the link. */
const SHORTEST = 24;
/** Streams this close to a river are a part of it. */
const NEAR = disc(4);
/** Cells next to the middle of a river for every width. */
const SPREAD = [[], [1], SIDES];

type Plate = Pick<Ground, 'height' | 'water' | 'block' | 'stream' | 'next' | 'isPlate'>;

/** The way of the water from the cell to the end of its stream or to another river. */
function follow(from: number, { stream, next }: Plate, isTaken: Uint8Array) {
    const way = [from];
    const seen = new Set(way);
    for (let cell = from; stream[cell] && !isTaken[cell] && next[cell] >= 0 && !seen.has(next[cell]);) {
        cell = next[cell];
        seen.add(cell);
        way.push(cell);
    }
    return way;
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

/**
 * Finds the rivers of the world as strokes of water, the longest first. They keep only where the water runs, not how deep it is.
 */
export function findStillRivers(plate: Plate): Stroke[] {
    const lengths = measureStreams(plate);
    const isTaken = new Uint8Array(CELLS);
    const sources = Array.from(lengths.keys()).filter((cell) => lengths[cell] >= SHORTEST).sort((a, b) => lengths[b] - lengths[a]);
    const rivers: Stroke[] = [];
    for (const source of sources) {
        if (isTaken[source]) continue;
        const way = follow(source, plate, isTaken);
        let covered = 0;
        for (const cell of way) {
            for (const step of NEAR) {
                if (isTaken[cell + step]) continue;
                isTaken[cell + step] = 1;
                covered += plate.stream[cell + step];
            }
        }
        if (way.length < SHORTEST) continue;
        const points = way.filter((_, i) => i % 2 === 0 || i === way.length - 1).map((cell): Point => [columnOf(cell) >> 1, rowOf(cell) >> 1]);
        rivers.push({ brush: 0, size: Math.max(0, Math.min(SPREAD.length - 1, Math.round(covered / way.length / 1.5) - 1)), points });
    }
    return rivers;
}

/** Cells between the points, so that every one is a neighbor of the last one. */
function walk(points: Point[]) {
    const cells: number[] = [];
    let [x, z] = points[0].map((place) => place * 2);
    cells.push(z * SIZE + x);
    for (const point of points) {
        const [toX, toZ] = point.map((place) => place * 2);
        while (x !== toX || z !== toZ) {
            if (Math.abs(toX - x) > Math.abs(toZ - z)) x += Math.sign(toX - x);
            else z += Math.sign(toZ - z);
            cells.push(z * SIZE + x);
        }
    }
    return cells;
}

/** Lays shallow rivers on the ground. They never run up, so a hill on the way gets a bed, and they end where they reach other water. */
export function layRivers({ height, water, block, stream, next, isPlate }: Plate, rivers: Stroke[]) {
    const lay = (cell: number, to: number, level: number) => {
        height[cell] = level;
        stream[cell] = 1;
        next[cell] = to;
        if (isLava(block[cell])) block[cell] = OBSIDIAN;
    };
    for (const { size, points } of rivers) {
        const cells = walk(points);
        const own = new Set<number>();
        let level = Infinity;
        for (let i = 0; i < cells.length - 1; i += 1) {
            const cell = cells[i];
            if (!isPlate[cell] || water[cell] || (stream[cell] && !own.has(cell))) break;
            level = Math.max(1, Math.min(level, height[cell]));
            own.add(cell);
            lay(cell, cells[i + 1], level);
            for (const side of SPREAD[size]) {
                const other = cell + side;
                if (isPlate[other] && !water[other] && !stream[other] && other !== cells[i + 1] && height[other] >= level) {
                    own.add(other);
                    lay(other, cell, level);
                }
            }
        }
    }
}
