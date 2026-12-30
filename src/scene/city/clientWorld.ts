import { cityLight } from '../../config/city.ts';
import type { BakeLight } from './bake.ts';
import { KIND, createGrid, hash } from './blockGrid.ts';
import type { Place } from './blockGrid.ts';

const HALF = 9;
const LAKE = { x: 2.5, z: 4, radius: 3.6, shore: 4.7 };
const TREES = [[-6, 4], [-3, 6], [7, 0], [-7, 1], [5, -1], [-1, 4], [-8, -2], [8, 3], [2, -1], [-4, 2], [6, -3]];
const FLOWERS = [[-5, 6], [-2, 3], [0, 7], [-8, 3], [7, -2], [4, 0], [-6, 1], [1, 1]];

/** Lowest and highest block of the world. The steps of its building go up between them. */
export const worldHeight = { bottom: -12, top: 14 };

/**
 * World of the client: an island with a mountain, a lake, a waterfall and trees.
 * `bare` is the same island without the things that come last: trees, water, flowers and lamps.
 */
export function planClientWorld() {
    const min: Place = [-HALF, worldHeight.bottom, -HALF];
    const max: Place = [HALF, worldHeight.top, HALF];
    const grid = createGrid(min, max);
    const grass = grid.add(0x5f9e3c);
    const lightGrass = grid.add(0x78b84c);
    const dirt = grid.add(0x7a5638);
    const stone = grid.add(0x7a7880);
    const rock = grid.add(0x5f5d68);
    const snow = grid.add(0xcfd8e6);
    const sand = grid.add(0xd9c78c);
    const water = grid.add(0x2f6fd0, { light: 0x1c55c0, power: 0.35 });
    const red = grid.add(0xc8443c);
    const yellow = grid.add(0xe8c040);
    const wood = grid.add(0x5a3d24);
    const leaf = grid.add(0x3f7d2f);
    const lamp = grid.add(0x8a5a20, { kind: KIND.glow, light: 0xffb050, power: 1.8 });
    const tops = new Map<string, number>();
    const topAt = (x: number, z: number) => tops.get(`${x},${z}`);

    function paintGround(x: number, y: number, z: number, top: number, shore: number) {
        const isTop = y === top;
        const isLake = shore < LAKE.radius;
        if (isLake && y >= -1) return water;
        if (isTop && !isLake && shore < LAKE.shore) return sand;
        if (top > 7 && y > top - 2) return snow;
        if (top > 5) return hash(x, y, z) < 0.3 ? rock : stone;
        if (isTop) return hash(x, z, 9) < 0.35 ? lightGrass : grass;
        if (y >= top - 2) return dirt;
        return hash(x, y, z) < 0.25 ? rock : stone;
    }

    for (let x = -HALF; x <= HALF; x += 1) {
        for (let z = -HALF; z <= HALF; z += 1) {
            const far = Math.hypot(x, z) + 1.1 * Math.sin(x * 0.9) + 1.1 * Math.cos(z * 1.1);
            if (far > HALF + 0.6) continue;
            const shore = Math.hypot(x - LAKE.x, z - LAKE.z);
            const peaks = Math.max(0, 11 - Math.hypot(x + 3, z + 3) * 1.75) + Math.max(0, 5 - Math.hypot(x - 4, z + 5) * 1.3);
            const hill = Math.max(1, Math.round(1.2 + 0.7 * Math.sin(x * 0.7) * Math.cos(z * 0.6) + peaks));
            const top = shore < LAKE.radius ? 0 : hill;
            const bottom = -Math.round(Math.max(1, (HALF + 1 - far) * 1.05 + hash(x, z, 4) * 2.4));
            if (top > 0) tops.set(`${x},${z}`, top);
            for (let y = bottom; y <= top; y += 1) grid.set(x, y, z, paintGround(x, y, z, top, shore));
        }
    }
    for (const [x, z] of TREES) {
        const top = topAt(x, z);
        if (!top || top > 4) continue;
        grid.box(x, x, top + 1, top + 2, z, z, wood);
        grid.box(x - 1, x + 1, top + 3, top + 3, z - 1, z + 1, leaf);
        grid.set(x, top + 4, z, leaf);
    }
    for (const [x, z] of FLOWERS) {
        const top = topAt(x, z);
        if (top && top < 5 && !grid.get(x, top + 1, z)) grid.set(x, top + 1, z, hash(x, z) < 0.5 ? red : yellow);
    }
    grid.box(3, 3, -7, -1, 8, 8, water);
    for (const [x, z] of [[-4, 3], [1, -1]]) grid.set(x, 1 + (topAt(x, z) ?? 1), z, lamp);

    const late = new Set([water, wood, leaf, lamp, red, yellow]);
    const isLate = (x: number, y: number, z: number) => late.has(grid.get(x, y, z));
    const bare = createGrid(min, max);
    bare.box(min[0], max[0], min[1], max[1], min[2], max[2], (x, y, z) => Number(grid.get(x, y, z) > 0 && !isLate(x, y, z)));
    const height = worldHeight.top - worldHeight.bottom + 1;
    const order = (x: number, y: number, z: number) => ((y - worldHeight.bottom) / height) * 0.82 + hash(x, y, z) * 0.16 + Number(isLate(x, y, z));
    const light: BakeLight = {
        sun: [0.5, 0.85, 0.5],
        sunColor: { ...cityLight.sunColor, power: 1.6 },
        above: 0x4a5270,
        below: 0x7a58c0,
        lamps: [],
    };
    return { grid, bare, order, light };
}
