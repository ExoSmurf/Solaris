import { shapes } from '../../config/kitchen.ts';
import { CELLS, SIZE } from './ground.ts';
import type { Ground } from './ground.ts';

/**
 * Restores the heights: the file keeps only how much every cell differs from what its neighbors suggest, because that packs well.
 */
export function readHeights(bytes: Uint8Array) {
    const heights = new Uint8Array(bytes);
    for (let i = 0; i < heights.length; i += 1) {
        const cell = i % CELLS;
        const isFirstColumn = cell % SIZE === 0;
        const isFirstRow = cell < SIZE;
        const left = isFirstColumn ? 0 : heights[i - 1];
        const above = isFirstRow ? 0 : heights[i - SIZE];
        const corner = isFirstColumn || isFirstRow ? 0 : heights[i - SIZE - 1];
        heights[i] += left + above - corner;
    }
    return shapes.map((_, i) => heights.subarray(i * CELLS, (i + 1) * CELLS));
}

/** Heights of a clean shape, in blocks. */
export function heightsOf(shape: number, { ground, heights }: { ground: Pick<Ground, 'isPlate'>; heights: Uint8Array[] }) {
    return Int16Array.from(heights[shape], (height, cell) => (ground.isPlate[cell] ? Math.round((height / 255) * shapes[shape].top) : 0));
}
