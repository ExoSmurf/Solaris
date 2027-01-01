import { plate } from '../../config/kitchen.ts';
import { CELLS, NO_RIVER, SIDES, SIZE, columnOf, disc, distanceBetween, hash, lowestAtEdge, rowOf } from './ground.ts';
import { cos, lengthOf, sin } from './steadyMath.ts';

export interface RiverPlan {
    /** How many rivers there can be. */
    rivers?: number;
    /** How much water a stream has to collect to be seen. A smaller number gives more side streams. */
    thin?: number;
    /** The streams come out of one place instead, like from under a tree. */
    isSpring?: boolean;
    /** Places where the rivers start instead, and the most water that each of them carries. */
    springs?: { cell: number; most: number }[];
}

export interface RiverSearch {
    plan: RiverPlan;
    /** Height of the sea. */
    sea: number;
    /** 1 where the sea will be. */
    isSea: Uint8Array;
    height: Int16Array;
    /** The cell with the spring. */
    site: number;
}

/** Water of the rivers in the order in which it appears: the cell, the depth, and the cell to which a stream runs. */
export type RiverSteps = [cell: number, depth: number, to: number][];

const BANK = 15;
const LOW_DROP = 6;

/** Makes the rivers wind also on an even slope. */
function bend(cell: number) {
    const x = columnOf(cell);
    const z = rowOf(cell);
    return 4 + 2 * sin(x * 0.06 + sin(z * 0.045) * 2) + 2 * cos(z * 0.07 + sin(x * 0.05) * 2);
}

const RING = disc(16)
    .map((step) => {
        const z = Math.round(step / SIZE);
        const x = step - z * SIZE;
        return { x, z, far: lengthOf(x, z) };
    })
    .sort((a, b) => a.far - b.far);

/**
 * Finds rivers that follow the ground. Water goes from every cell to the sea, and the streams that collect enough of it become rivers.
 * They get a bed and soft banks, and the hollows on their way turn into lakes. It takes longer than a frame, so it runs in a worker.
 * It changes `height`, and `bank` gets the distance to the nearest river.
 */
export function findRivers({ plan, sea, isSea, height, site }: RiverSearch, isPlate: Uint8Array) {
    const bank = new Uint8Array(CELLS).fill(NO_RIVER);
    const lowest = Math.max(1, sea);
    const isDry = (cell: number) => cell >= 0 && height[cell] > 0 && !isSea[cell];
    const { down, filled, order } = routeWater(height, isSea, isPlate);
    const amount = new Float32Array(CELLS).fill(1);
    for (let i = order.length - 1; i >= 0; i -= 1) {
        const cell = order[i];
        if (down[cell] >= 0) amount[down[cell]] += amount[cell];
    }

    const isRiver = new Uint8Array(CELLS);
    if (plan.springs) startAtSprings(plan.springs);
    else if (plan.isSpring) startAtSpring();
    else startAtMouths();

    /** Distance to the mouth, along the river. */
    const way = new Int32Array(CELLS);
    const line: number[] = [];
    const thin = plan.thin ?? 700;
    for (const cell of order) {
        if (!isDry(cell)) continue;
        const to = down[cell];
        if (!plan.isSpring && !plan.springs && !isRiver[cell] && to >= 0 && isRiver[to] && amount[cell] > thin) isRiver[cell] = 1;
        if (!isRiver[cell]) continue;
        way[cell] = to >= 0 ? way[to] + 1 : 1;
        line.push(cell);
    }

    const level = levelRivers();
    const steps = new Map<number, { depth: number; at: number; to: number }>();
    const isLake = new Uint8Array(CELLS);
    fillLakes();
    digBeds();
    return { bank, steps: [...steps].sort((a, b) => b[1].at - a[1].at).map(([cell, { depth, to }]): RiverSteps[number] => [cell, depth, to]) };

    function startAtSpring() {
        for (let k = 0; k < 5; k += 1) {
            const angle = k * 1.257 + 0.6;
            let cell = site + Math.round(sin(angle) * 13) * SIZE + Math.round(cos(angle) * 13);
            for (; isDry(cell) && !isRiver[cell]; cell = down[cell]) {
                isRiver[cell] = 1;
                amount[cell] = 2500;
            }
        }
    }

    function startAtSprings(springs: { cell: number; most: number }[]) {
        const carried = new Float32Array(CELLS);
        for (const { cell: start, most } of springs) {
            for (let cell = start; isDry(cell); cell = down[cell]) {
                isRiver[cell] = 1;
                carried[cell] = Math.max(carried[cell], Math.min(most, amount[cell]));
            }
        }
        amount.set(carried);
    }

    function startAtMouths() {
        const least = Math.min(1200, (plan.thin ?? 900) * 1.4);
        const mouths = order.filter((cell) => isDry(cell) && !isDry(down[cell]) && amount[cell] > least).sort((a, b) => amount[b] - amount[a]);
        const picked: number[] = [];
        for (const cell of mouths) {
            if (picked.length >= (plan.rivers ?? 0)) break;
            if (picked.some((other) => distanceBetween(other, cell) <= 26)) continue;
            picked.push(cell);
            isRiver[cell] = 1;
        }
    }

    /** Height of the water in every cell of a river. It never goes up on the way to the sea. */
    function levelRivers() {
        const levels = new Int16Array(CELLS);
        const most = new Int16Array(CELLS).fill(999);
        for (let i = line.length - 1; i >= 0; i -= 1) {
            const cell = line[i];
            const to = down[cell];
            levels[cell] = Math.max(Math.min(most[cell], height[cell] - 1), filled[cell] - LOW_DROP, lowest);
            if (to >= 0) most[to] = Math.min(most[to], levels[cell]);
        }
        return levels;
    }

    function fillLakes() {
        const visited = new Uint32Array(CELLS);
        const failed = new Int16Array(CELLS).fill(-1);
        let turn = 0;
        for (const start of line) {
            const y = level[start];
            if (isLake[start] || y < height[start] + 2 || (failed[start] >= 0 && y >= failed[start])) continue;
            const lake = [start];
            let isLeaking = false;
            turn += 1;
            visited[start] = turn;
            for (let i = 0; i < lake.length && !isLeaking; i += 1) {
                for (const side of SIDES) {
                    const cell = lake[i] + side;
                    if (!isPlate[cell] || visited[cell] === turn || height[cell] >= y) continue;
                    if (!isDry(cell) || lake.length > 9000) {
                        isLeaking = true;
                        break;
                    }
                    visited[cell] = turn;
                    lake.push(cell);
                }
            }
            for (const cell of lake) {
                if (isLeaking) {
                    failed[cell] = failed[cell] < 0 ? y : Math.min(failed[cell], y);
                } else {
                    isLake[cell] = 1;
                    steps.set(cell, { depth: y - height[cell], at: way[start] + distanceBetween(cell, start) * 0.2, to: -1 });
                }
            }
        }
    }

    function digBeds() {
        const gap = new Float32Array(CELLS).fill(NO_RIVER);
        const owner = new Int32Array(CELLS);
        const spread = (cell: number, width: number) => {
            const column = columnOf(cell);
            const row = rowOf(cell);
            for (const { x, z, far } of RING) {
                if (far > width + BANK) break;
                const u = column + x;
                const v = row + z;
                if (u < 1 || v < 1 || u >= SIZE - 1 || v >= SIZE - 1) continue;
                const other = v * SIZE + u;
                if (!isPlate[other] || far - width >= gap[other]) continue;
                gap[other] = far - width;
                owner[other] = cell;
            }
        };
        for (const cell of line) {
            if (!isLake[cell]) spread(cell, Math.min(plan.isSpring ? 1.6 : 5, 0.7 + Math.sqrt(amount[cell] / 900) * 0.6));
        }
        for (const [cell, { depth }] of steps) {
            if (SIDES.every((side) => !isPlate[cell + side] || isLake[cell + side])) continue;
            level[cell] = height[cell] + depth;
            spread(cell, 0.5);
        }
        for (let cell = 0; cell < CELLS; cell += 1) {
            if (gap[cell] > BANK) continue;
            bank[cell] = Math.max(0, Math.round(gap[cell]));
            if (!isDry(cell) || isLake[cell]) continue;
            const river = owner[cell];
            const y = level[river];
            if (gap[cell] > 0) {
                const slope = 0.8 + 0.5 * hash(columnOf(cell) >> 3, 5, rowOf(cell) >> 3);
                height[cell] = Math.min(height[cell], Math.max(lowest, Math.round(y + 1 + Math.max(0, gap[cell] - 1.5) * slope)));
            } else if (height[cell] >= y - 1) {
                height[cell] = y;
                steps.set(cell, { depth: 0, at: way[river], to: isRiver[cell] && down[cell] >= 0 ? down[cell] : river });
            }
        }
    }
}

/**
 * Finds for every cell the neighbor to which its water runs. It starts at the sea and always takes the lowest place next.
 */
function routeWater(height: Int16Array, isSea: Uint8Array, isPlate: Uint8Array) {
    const down = new Int32Array(CELLS).fill(-2);
    /** Height of the ground with the hollows filled. */
    const filled = new Int16Array(CELLS);
    const order: number[] = [];
    const buckets: number[][] = Array.from({ length: (plate.highest + 20) * 2 }, () => []);
    const start = (cell: number) => {
        down[cell] = -1;
        filled[cell] = height[cell];
        buckets[Math.max(0, height[cell] * 2)].push(cell);
    };
    for (let cell = 0; cell < CELLS; cell += 1) {
        if (isPlate[cell] && (isSea[cell] || !height[cell])) start(cell);
    }
    if (buckets.every((bucket) => !bucket.length)) start(lowestAtEdge(height, isPlate));

    for (let k = 0; k < buckets.length; k += 1) {
        for (let i = 0; i < buckets[k].length; i += 1) {
            const cell = buckets[k][i];
            order.push(cell);
            for (const side of SIDES) {
                const other = cell + side;
                if (!isPlate[other] || down[other] !== -2) continue;
                down[other] = cell;
                filled[other] = Math.max(height[other], filled[cell]);
                buckets[Math.min(buckets.length - 1, Math.max(k, ((height[other] + bend(other)) * 2) | 0))].push(other);
            }
        }
    }
    return { down, filled, order };
}

