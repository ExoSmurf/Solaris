import { brushes, plate } from '../../config/kitchen.ts';
import type { ShapingTool } from '../../config/kitchen.ts';
import { ASH, OBSIDIAN, blocks, isLava } from './blocks.ts';
import { CELLS, SIDES, SIZE, columnOf, disc, hash, pick, rowOf } from './ground.ts';
import type { Ground } from './ground.ts';
import type { Random } from './random.ts';
import type { Water } from './water.ts';

const BLOB = disc(2);
const HIGHEST = plate.highest - 20;
const LAVA_RUN = 170;

/** How much of the brush works here: all of it in the middle, and nothing at the edge. `far` is the distance squared, from 0 to 1. */
function softness(far: number) {
    const t = Math.min(1, Math.max(0, (Math.sqrt(far) - 0.25) / 0.75));
    return 1 - t * t * (3 - 2 * t);
}

/**
 * Everything that changes the ground: painting, piling rocks, flowing lava and the brushes that raise, dig and smooth.
 * @param onSteam - called with the cell where something hot meets water or snow
 */
export function createBrushes(ground: Ground, waterFlow: Water, onSteam: (cell: number) => void, random: Random = Math.random) {
    const { height, water, block, stream, next, isPlate, surface, mark, steepness } = ground;
    /** Parts of a block that wait until they add up to a whole one, so the ground changes evenly. */
    const waiting = new Float32Array(CELLS);

    /** Paints one cell with this block, unless the water or lava there takes it away. */
    function paint(cell: number, paintedBlock: number) {
        if (!isPlate[cell]) return;
        const { family } = blocks[paintedBlock];
        stream[cell] = 0;
        if (water[cell]) {
            if (family === 'lava') return;
            if (family === 'sand' && water[cell] > 1) {
                water[cell] -= 1;
                height[cell] += 1;
                waterFlow.splash(cell, 1);
            }
            block[cell] = paintedBlock;
        } else if (isLava(block[cell])) {
            if (family === 'snow') {
                block[cell] = OBSIDIAN;
                if (random() < 0.1) onSteam(cell);
            } else if (random() < 0.2) {
                block[cell] = ASH;
            } else {
                return;
            }
        } else if (steepness(cell) > (family === 'snow' ? 4 : 3) + hash(cell, 3, 1) * 2) {
            if (block[cell]) return;
            block[cell] = ground.under;
        } else {
            block[cell] = paintedBlock;
        }
        mark(cell);
    }

    /** One rock rolls down to a lower place and stays there. */
    function pile(from: number, rock: number) {
        let cell = from;
        for (let n = 0; n < 40; n += 1) {
            let lowest = cell;
            for (const side of SIDES) {
                if (isPlate[cell + side] && height[cell + side] < height[lowest]) lowest = cell + side;
            }
            if (height[cell] - height[lowest] < 2 + (hash(cell, 9, 9) > 0.55 ? 1 : 0)) break;
            cell = lowest;
        }
        if (!isPlate[cell] || height[cell] >= HIGHEST) return;
        if (water[cell]) {
            water[cell] -= 1;
            waterFlow.splash(cell, 1);
        }
        stream[cell] = 0;
        height[cell] += 1;
        block[cell] = rock;
        mark(cell);
    }

    function burn(cell: number, lava: number) {
        if (water[cell] || stream[cell]) {
            height[cell] += water[cell];
            water[cell] = 0;
            stream[cell] = 0;
            block[cell] = OBSIDIAN;
            if (random() < 0.1) onSteam(cell);
        } else {
            if (blocks[block[cell]].family === 'snow' && random() < 0.1) onSteam(cell);
            block[cell] = lava;
        }
        mark(cell);
    }

    function flow(from: number, lava: number) {
        let cell = from;
        for (let n = 0; n < LAVA_RUN; n += 1) {
            for (const step of BLOB) {
                if (isPlate[cell + step] && (!step || random() >= 0.62)) burn(cell + step, lava);
            }
            if (block[cell] === OBSIDIAN) return;
            const lower = SIDES.map((side) => cell + side).filter((other) => isPlate[other] && surface(other) < surface(cell));
            if (!lower.length) return;
            const lowest = lower.reduce((best, other) => (surface(other) < surface(best) ? other : best));
            cell = random() < 0.75 ? lowest : pick(lower, random);
        }
    }

    /** Calls `change` for every cell under a round brush, with the distance squared from its middle, from 0 to 1. */
    function eachUnder(middle: number, radius: number, change: (cell: number, far: number) => void) {
        const column = columnOf(middle);
        const row = rowOf(middle);
        for (let v = -radius; v <= radius; v += 1) {
            for (let u = -radius; u <= radius; u += 1) {
                const far = (u * u + v * v) / (radius * radius);
                const x = column + u;
                const z = row + v;
                if (far > 1 || x < 1 || z < 1 || x >= SIZE - 1 || z >= SIZE - 1) continue;
                if (isPlate[z * SIZE + x]) change(z * SIZE + x, far);
            }
        }
    }

    /** How far the cell is from the average of the ground around it. */
    function bumpAt(cell: number, gap: number) {
        let sum = 0;
        let count = 0;
        for (let v = -2; v <= 2; v += 1) {
            for (let u = -2; u <= 2; u += 1) {
                const other = cell + (v * SIZE + u) * gap;
                if (!isPlate[other] || !height[other]) continue;
                sum += height[other];
                count += 1;
            }
        }
        return count ? sum / count - height[cell] : 0;
    }

    function setHeight(cell: number, to: number) {
        if (water[cell] && to > height[cell]) to = Math.min(to, height[cell] + water[cell]);
        const change = to - height[cell];
        if (water[cell]) water[cell] = Math.max(0, water[cell] - change);
        height[cell] = to;
        stream[cell] = 0;
        mark(cell);
    }

    /** Clears the streams that would now run uphill or into dry ground, and the ones that feed them. */
    function mendStreams(cells: number[]) {
        const queue = [...cells];
        for (let i = 0; i < queue.length; i += 1) {
            const cell = queue[i];
            for (const side of SIDES) {
                const up = cell + side;
                if (!isPlate[up] || !stream[up] || next[up] !== cell) continue;
                const level = surface(up);
                const below = surface(cell);
                if (below < level || (below === level && (stream[cell] > 0 || water[cell] > 0))) continue;
                stream[up] = 0;
                next[up] = -1;
                mark(up);
                queue.push(up);
            }
        }
    }

    return {
        paint,

        /** Paints only what is under the ring. The edge is loose, and under water the paint sinks slowly. */
        paintUnder(middle: number, radius: number, paintedBlock: number) {
            const isRock = blocks[paintedBlock].family === 'rock';
            eachUnder(middle, radius, (cell, far) => {
                if (block[cell] === paintedBlock && !water[cell] && !stream[cell]) return;
                if (far > 0.72 && random() > 0.08) return;
                if (water[cell] && random() > 0.12) return;
                if (!isRock || water[cell]) {
                    paint(cell, paintedBlock);
                    return;
                }
                stream[cell] = 0;
                block[cell] = paintedBlock;
                mark(cell);
            });
        },

        /** What a falling block does when it lands. `isPainting` keeps rocks from making piles. */
        land(cell: number, landed: number, isPainting: boolean) {
            const { family } = blocks[landed];
            if (family === 'lava') {
                flow(cell, landed);
            } else if (family === 'rock' && !isPainting) {
                for (let n = 0; n < 7; n += 1) pile(cell + pick(BLOB, random), landed);
            } else {
                for (const step of BLOB) {
                    if (random() < 0.85) paint(cell + step, landed);
                }
            }
        },

        /** Raises, digs or smooths the ground a little. The edge of the brush is soft. */
        shape(middle: number, size: number, tool: ShapingTool, dt: number) {
            const radius = brushes.radius[size];
            const gap = Math.max(1, Math.round(radius / 14));
            const changes: [cell: number, height: number][] = [];
            eachUnder(middle, radius, (cell, far) => {
                if (tool === 'smooth') waiting[cell] += bumpAt(cell, gap) * Math.min(1, 9 * dt * (1 - far * far));
                else waiting[cell] += (tool === 'raise' ? 1 : -1) * brushes.shapingSpeed[size] * softness(far) * dt;
                const whole = Math.trunc(waiting[cell]);
                waiting[cell] -= whole;
                const to = Math.max(1, Math.min(HIGHEST, height[cell] + whole));
                if (whole && to !== height[cell]) changes.push([cell, to]);
            });
            for (const [cell, to] of changes) setHeight(cell, to);
            mendStreams(changes.map(([cell]) => cell));
            if (tool !== 'raise') waterFlow.leak(changes.flatMap(([cell]) => [cell, ...SIDES.map((side) => cell + side)]));
        },

        /** Forgets the parts of blocks that still wait. */
        clear() {
            waiting.fill(0);
        },
    };
}
