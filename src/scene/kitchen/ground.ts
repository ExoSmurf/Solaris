import { plate } from '../../config/kitchen.ts';
import { STONE } from './blocks.ts';
import type { Random } from './random.ts';
import { cos, lengthOf, sin } from './steadyMath.ts';

export const SIZE = plate.size;
export const HALF = SIZE / 2;
export const CELLS = SIZE * SIZE;
export const TILES = SIZE / plate.chunk;
/** The four neighbors of a cell. */
export const SIDES = [-1, 1, -SIZE, SIZE];

/** Distance from a river of the cells that no river comes close to. */
export const NO_RIVER = 99;

export type Ground = ReturnType<typeof createGround>;

/**
 * Always the same random number from 0 to 1 for the same place.
 */
export function hash(x: number, y: number, z: number) {
    let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A random item of the list. */
export const pick = <T>(list: readonly T[], random: Random) => list[Math.floor(random() * list.length)];

/** Column of the cell, from 0. */
export const columnOf = (cell: number) => cell % SIZE;
/** Row of the cell, from 0. */
export const rowOf = (cell: number) => (cell / SIZE) | 0;

/** Distance between two cells on the grid. */
export const distanceBetween = (a: number, b: number) => lengthOf(columnOf(a) - columnOf(b), rowOf(a) - rowOf(b));

/** Steps from a cell to all the cells of a disc around it. */
export function disc(radius: number) {
    const steps: number[] = [];
    for (let z = -radius; z <= radius; z += 1) {
        for (let x = -radius; x <= radius; x += 1) {
            if (x * x + z * z <= radius * radius + 0.5) steps.push(z * SIZE + x);
        }
    }
    return steps;
}

/**
 * The ground on the plate: every cell of the grid is a column of blocks with water on it.
 * The arrays are changed in place, and `mark` remembers which tiles have to be drawn again.
 */
export function createGround() {
    const height = new Int16Array(CELLS);
    const water = new Int16Array(CELLS);
    const block = new Uint8Array(CELLS);
    /** 1 where a stream runs over the ground, and `next` is the cell to which it runs. */
    const stream = new Uint8Array(CELLS);
    const next = new Int32Array(CELLS).fill(-1);
    const isPlate = new Uint8Array(CELLS);
    const isRim = new Uint8Array(CELLS);
    /** Distance to the nearest river of the recipe. */
    const bank = new Uint8Array(CELLS).fill(NO_RIVER);
    const dirty = new Uint8Array(TILES * TILES).fill(1);

    for (let cell = 0; cell < CELLS; cell += 1) {
        const x = columnOf(cell);
        const z = rowOf(cell);
        const far = lengthOf(x - HALF + 0.5, z - HALF + 0.5);
        const isInside = x > 0 && z > 0 && x < SIZE - 1 && z < SIZE - 1;
        isPlate[cell] = far < plate.radius && isInside ? 1 : 0;
        isRim[cell] = far < plate.radius && far > plate.radius - 1.6 ? 1 : 0;
    }

    const surface = (cell: number) => height[cell] + water[cell];

    return {
        height,
        water,
        block,
        stream,
        next,
        isPlate,
        isRim,
        bank,
        dirty,
        /** Kind of the water, as an index in the jar. */
        waterKind: 0,
        /** Block deep under the surface. */
        under: STONE,

        /** Height of the ground together with the water on it. */
        surface,

        /** The cell in this column and row, or -1 when it is out of the plate. */
        cellAt(x: number, z: number) {
            const cell = z * SIZE + x;
            return x >= 0 && z >= 0 && x < SIZE && z < SIZE && isPlate[cell] ? cell : -1;
        },

        /** Remembers that the tiles around this cell look different now. */
        mark(cell: number) {
            const x = columnOf(cell);
            const z = rowOf(cell);
            for (let a = -1; a < 2; a += 2) {
                for (let b = -1; b < 2; b += 2) {
                    const column = x + a;
                    const row = z + b;
                    if (column < 0 || row < 0 || column >= SIZE || row >= SIZE) continue;
                    dirty[((row / plate.chunk) | 0) * TILES + ((column / plate.chunk) | 0)] = 1;
                }
            }
        },

        /** The biggest difference of heights between the cell and its neighbors. */
        steepness(cell: number) {
            let most = 0;
            for (const side of SIDES) {
                if (isPlate[cell + side]) most = Math.max(most, Math.abs(height[cell + side] - height[cell]));
            }
            return most;
        },

        /** Whether there is water at most this far from the cell. It checks every fourth cell. */
        isNearWater(cell: number, distance: number) {
            const x = columnOf(cell);
            const z = rowOf(cell);
            for (let a = -distance; a <= distance; a += 4) {
                for (let b = -distance; b <= distance; b += 4) {
                    const column = x + a;
                    const row = z + b;
                    if (column >= 0 && row >= 0 && column < SIZE && row < SIZE && water[row * SIZE + column]) return true;
                }
            }
            return false;
        },

        /** Height of the tallest place, with its water. */
        tallest() {
            let most = 0;
            for (let cell = 0; cell < CELLS; cell += 1) most = Math.max(most, surface(cell));
            return most;
        },
    };
}

/** The lowest cell at the edge of the plate. */
export function lowestAtEdge(height: Int16Array, isPlate: Uint8Array) {
    let lowest = -1;
    for (let angle = 0; angle < 360; angle += 1) {
        const z = (HALF + sin(angle / 57.3) * (plate.radius - 6)) | 0;
        const x = (HALF + cos(angle / 57.3) * (plate.radius - 6)) | 0;
        const cell = z * SIZE + x;
        if (isPlate[cell] && (lowest < 0 || height[cell] < height[lowest])) lowest = cell;
    }
    return lowest;
}
