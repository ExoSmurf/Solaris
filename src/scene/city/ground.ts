import type { BakedBlocks } from './bake.ts';
import { worldHeight } from './clientWorld.ts';

const ROWS = worldHeight.top - worldHeight.bottom + 1;
const SECTORS = 64;
const CORNERS_OF_BLOCK = 24;
const FULL_TURN = 2 * Math.PI;

/**
 * Measures how far the ground reaches from the middle, at every height and in every direction.
 * Trees and water do not count, because they come last. It is slow, so it runs in the worker of the city.
 * @returns distances to the outer wall of the blocks, for `reachAt`; 0 where there are none
 */
export function measureGround({ attributes: { cell } }: BakedBlocks) {
    const reach = new Float32Array(ROWS * SECTORS);
    for (let i = 0; i < cell.array.length; i += cell.size * CORNERS_OF_BLOCK) {
        const [x, y, z, order] = cell.array.subarray(i, i + 4);
        if (order >= 1) continue;
        const row = (y - worldHeight.bottom) * SECTORS;
        for (let sector = 0; sector < SECTORS; sector += 1) {
            const angle = (sector / SECTORS) * FULL_TURN;
            const far = wallDistance(x, z, Math.cos(angle), Math.sin(angle));
            reach[row + sector] = Math.max(reach[row + sector], far);
        }
    }
    return reach;
}

/**
 * How far the measured ground reaches at this height and in this direction.
 */
export function reachAt(ground: Float32Array, height: number, angle: number) {
    const row = Math.round(height) - worldHeight.bottom;
    if (row < 0 || row >= ROWS) return 0;
    return ground[row * SECTORS + (Math.round((angle / FULL_TURN) * SECTORS + SECTORS * 4) % SECTORS)];
}

/** Where a ray from the middle leaves the square of one block; 0 when it misses the block or only touches its corner. */
function wallDistance(x: number, z: number, wayX: number, wayZ: number) {
    const crossings = [[x, wayX], [z, wayZ]].map(([at, way]) => {
        const near = (at - 0.5) / (way || 1e-6);
        const far = (at + 0.5) / (way || 1e-6);
        return [Math.min(near, far), Math.max(near, far)];
    });
    const start = Math.max(crossings[0][0], crossings[1][0]);
    const end = Math.min(crossings[0][1], crossings[1][1]);
    return end > 0 && end - start > 0.05 ? end : 0;
}
