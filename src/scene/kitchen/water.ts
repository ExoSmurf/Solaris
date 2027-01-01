import { plate } from '../../config/kitchen.ts';
import { OBSIDIAN, isLava } from './blocks.ts';
import { CELLS, SIDES } from './ground.ts';
import type { Ground } from './ground.ts';
import type { Random } from './random.ts';

interface Runner {
    cell: number;
    volume: number;
    age: number;
}

type Volumes = Map<number, number>;

export type Water = ReturnType<typeof createWater>;

const RUNNER_SPEED = 200;
const LONGEST_RUN = 1500;
/** A hollow that needs more water than this does not fill at once. The water runs there as a stream. */
const BIGGEST_HOLLOW = 12_000;

function add(volumes: Volumes, cell: number, volume: number) {
    volumes.set(cell, (volumes.get(cell) ?? 0) + volume);
}

/**
 * Water that looks for its way: a drop runs down the slope and leaves a stream. Where it stops, it adds its volume to that pool,
 * and a full pool spills over its lowest edge as a new stream.
 * @param onSteam - called with the cell where water meets lava
 */
export function createWater(ground: Ground, onSteam: (cell: number) => void, random: Random = Math.random) {
    const { height, water, block, stream, next, isPlate, isRim, surface, mark } = ground;
    const seen = new Uint32Array(CELLS);
    const body = new Int32Array(CELLS);
    /** Cells to visit, in one list for every height. */
    const first = new Int32Array(plate.highest * 2 + 40);
    const nextInList = new Int32Array(CELLS);
    const found = new Uint32Array(CELLS);
    const previous = new Int32Array(CELLS);
    const rim = Array.from(isRim.keys()).filter((cell) => isRim[cell]);
    const runners: Runner[] = [];
    const splashes: Volumes = new Map();
    const leftovers: Volumes = new Map();
    let stamp = 0;
    let search = 0;
    /** The sea as it came to rest the last time. Less water than it has cells cannot raise it, so it only waits in `cell` for more. */
    let sea: { stamp: number; level: number; cells: number; cell: number } | null = null;
    let levels: number[] = [];
    let owners: number[] = [];

    function fill(cell: number, depth: number) {
        if (isLava(block[cell])) {
            block[cell] = OBSIDIAN;
            if (random() < 0.05) onSteam(cell);
        }
        water[cell] = depth;
        stream[cell] = 0;
        mark(cell);
    }

    function link(cell: number, to: number) {
        if (isLava(block[cell])) {
            block[cell] = OBSIDIAN;
            onSteam(cell);
        }
        stream[cell] = 1;
        next[cell] = to;
        mark(cell);
    }

    function rollDown(from: number) {
        let cell = from;
        for (let n = 0; n < 900; n += 1) {
            let lowest = cell;
            for (const side of SIDES) {
                if (isPlate[cell + side] && surface(cell + side) < surface(lowest)) lowest = cell + side;
            }
            if (lowest === cell) return cell;
            cell = lowest;
        }
        return cell;
    }

    /** Covers flat dry ground with one layer. Returns the lower cell found at its edge, or -1, and the volume that is left. */
    function spread(cell: number, volume: number) {
        const level = height[cell];
        let left = volume;
        let count = 1;
        stamp += 1;
        seen[cell] = stamp;
        body[0] = cell;
        for (let i = 0; i < count && left >= 1; i += 1) {
            const at = body[i];
            if (!water[at]) {
                fill(at, 1);
                left -= 1;
            }
            for (const side of SIDES) {
                const other = at + side;
                if (!isPlate[other] || seen[other] === stamp) continue;
                if (surface(other) < level) return { exit: other, left };
                if (height[other] === level && water[other] <= 1) {
                    seen[other] = stamp;
                    body[count] = other;
                    count += 1;
                }
            }
        }
        return { exit: -1, left };
    }

    /** Raises the pool around the cell until the volume ends or it finds a way out. */
    function raise(cell: number, volume: number, isCalm: boolean) {
        let left = volume;
        let exit = -1;
        let count = 0;
        let level = surface(cell);
        let lowest = level;
        let isAtEdge = false;
        const visit = (at: number) => {
            const y = surface(at);
            seen[at] = stamp;
            nextInList[at] = first[y];
            first[y] = at;
        };
        stamp += 1;
        first.fill(-1);
        visit(cell);
        for (;;) {
            while (lowest < first.length && first[lowest] < 0) lowest += 1;
            if (exit >= 0 && lowest > level) break;
            if (lowest >= first.length) {
                const rise = Math.min(isAtEdge ? plate.seaLimit - level : 20, (left / count) | 0);
                if (rise > 0) {
                    level += rise;
                    left -= rise * count;
                }
                break;
            }
            if (lowest > level) {
                if (isAtEdge && lowest > plate.seaLimit) {
                    const rise = Math.max(0, Math.min(plate.seaLimit - level, (left / count) | 0));
                    level += rise;
                    left = level >= plate.seaLimit ? 0 : left - rise * count;
                    break;
                }
                const cost = (lowest - level) * count;
                if (cost > left) {
                    const rise = (left / count) | 0;
                    level += rise;
                    left -= rise * count;
                    break;
                }
                left -= cost;
                level = lowest;
            }
            const at = first[lowest];
            first[lowest] = nextInList[at];
            body[count] = at;
            count += 1;
            if (isRim[at]) isAtEdge = true;
            for (const side of SIDES) {
                const other = at + side;
                if (!isPlate[other] || seen[other] === stamp) continue;
                if (surface(other) >= level) visit(other);
                else if (exit < 0 || stream[other]) exit = other;
            }
            if (exit >= 0 && (isCalm || stream[exit] || count > 4000)) break;
        }
        for (let i = 0; i < count; i += 1) {
            const depth = level - height[body[i]];
            if (depth > 0 && depth !== water[body[i]]) fill(body[i], depth);
        }
        if (isAtEdge && level >= plate.seaLimit) left = 0;
        if (isAtEdge && exit < 0) sea = { stamp, level, cells: count, cell };
        levels[stamp] = level;
        owners[stamp] = cell;
        return { exit, left };
    }

    function pour(from: number, volume: number, isCalm: boolean) {
        let cell = from;
        let left = volume;
        for (let hop = 0; hop < 30; hop += 1) {
            cell = rollDown(cell);
            if (sea && seen[cell] === sea.stamp && water[cell] && surface(cell) === sea.level && left < sea.cells) {
                if (sea.level < plate.seaLimit) add(leftovers, sea.cell, left);
                return;
            }
            let exit = -1;
            if (water[cell] <= 1) ({ exit, left } = spread(cell, left));
            if (exit < 0) ({ exit, left } = raise(cell, left, isCalm));
            if (left < 1) return;
            if (exit < 0) break;
            if (!isCalm) {
                runners.push({ cell: exit, volume: left, age: 0 });
                return;
            }
            cell = exit;
        }
        add(leftovers, cell, left);
    }

    /** On flat ground water looks for the nearest edge or pool. The way comes back from its end to its start. */
    function wayOut(from: number) {
        const level = surface(from);
        const queue = [from];
        search += 1;
        found[from] = search;
        for (let i = 0; i < queue.length && i < 5000; i += 1) {
            for (const side of SIDES) {
                const cell = queue[i] + side;
                if (!isPlate[cell] || found[cell] === search) continue;
                found[cell] = search;
                previous[cell] = queue[i];
                const y = surface(cell);
                if (y < level || (y === level && water[cell])) {
                    const way: number[] = [];
                    for (let at = cell; at !== from; at = previous[at]) way.push(at);
                    return way;
                }
                if (y === level) queue.push(cell);
            }
        }
        return [];
    }

    function leadsDown(cell: number) {
        const to = next[cell];
        if (!stream[cell] || to < 0) return false;
        return surface(to) < surface(cell) || (surface(to) === surface(cell) && (stream[to] > 0 || water[to] > 0));
    }

    /** Dry cells next to the stream, not much higher than it. */
    function widen(cell: number, chance: number, share: number) {
        for (const side of SIDES) {
            const other = cell + side;
            if (!isPlate[other] || water[other] || stream[other] || height[other] < height[cell] || height[other] - height[cell] >= 3) continue;
            if (random() >= chance) continue;
            link(other, cell);
            if (share > 0) widen(other, share, 0);
        }
    }

    /** Every cell of a stream points at the next one, and a flat stretch is written as a whole, so a stream always ends lower. */
    function lead(cell: number, share: number) {
        let lowest = cell;
        for (const side of SIDES) {
            const other = cell + side;
            if (!isPlate[other]) continue;
            if (surface(other) < surface(lowest) || (lowest !== cell && surface(other) === surface(lowest) && stream[other])) lowest = other;
        }
        if (lowest !== cell) {
            link(cell, lowest);
        } else {
            const way = wayOut(cell);
            if (!way.length) return false;
            const level = surface(cell);
            let at = cell;
            for (let to = way.pop(); to !== undefined; to = way.pop()) {
                const isEnd = surface(to) < level || water[to] > 0 || leadsDown(to);
                link(at, to);
                if (isEnd) break;
                at = to;
            }
        }
        widen(cell, 0.8, share);
        return true;
    }

    /** Level of the water around the plate, or 0 when its edge is dry. */
    function seaLevel() {
        const counts = new Uint16Array(plate.seaLimit + 1);
        for (const cell of rim) {
            if (water[cell] && surface(cell) <= plate.seaLimit) counts[surface(cell)] += 1;
        }
        return counts.indexOf(Math.max(...counts));
    }

    /** The lowest place next to the cell, if it is lower. Over the edge of the plate it is the level that the sea may have. */
    function wayDown(cell: number) {
        const lowest = { cell: -1, level: surface(cell) };
        for (const side of SIDES) {
            const level = isPlate[cell + side] ? surface(cell + side) : plate.seaLimit;
            if (level >= lowest.level) continue;
            lowest.cell = cell + side;
            lowest.level = level;
        }
        return lowest;
    }

    /** Fills the low ground at this cell up to the level of the water next to it, when something holds it there. The sea always gets in. */
    function fillHollow(from: number, level: number, isSea: boolean) {
        const hollow = [from];
        let volume = 0;
        search += 1;
        found[from] = search;
        for (let i = 0; i < hollow.length; i += 1) {
            const cell = hollow[i];
            volume += level - surface(cell);
            if (!isSea && (volume > BIGGEST_HOLLOW || (isRim[cell] && level > plate.seaLimit))) return false;
            for (const side of SIDES) {
                const other = cell + side;
                if (!isPlate[other] || found[other] === search || surface(other) >= level) continue;
                found[other] = search;
                hollow.push(other);
            }
        }
        for (const cell of hollow) fill(cell, level - height[cell]);
        return true;
    }

    return {
        /** Puts still water of this depth on the cell. */
        fill,

        /** Makes the cell a part of a stream that runs to the cell `to`. */
        link,

        /** Adds water that comes to rest at the next `settle`. */
        splash(cell: number, volume: number) {
            add(splashes, cell, volume);
        },

        /** Adds water that first runs down as a stream. */
        run(cell: number, volume: number) {
            runners.push({ cell, volume, age: 0 });
        },

        /**
         * Lets the water out after the ground around these cells got lower, so it never stands higher than what holds it.
         * A lake drops to its new edge, and what was over it runs away as a stream.
         * @param allowed - how much higher than its neighbor the water may stand before it starts to run out
         */
        leak(cells: number[], allowed = 0) {
            const queue = cells.filter((cell) => water[cell] && surface(cell) - wayDown(cell).level > allowed);
            if (!queue.length) return;
            const shore = seaLevel();
            let outlet = -1;
            let volume = 0;
            for (let i = 0; i < queue.length; i += 1) {
                const cell = queue[i];
                const level = surface(cell);
                const exit = wayDown(cell);
                if (!water[cell] || exit.cell < 0) continue;
                const isSea = level === shore;
                if ((isSea || !volume) && isPlate[exit.cell] && fillHollow(exit.cell, level, isSea)) {
                    queue.push(cell);
                    continue;
                }
                if (!volume) outlet = exit.cell;
                const left = Math.max(height[cell], exit.level);
                volume += level - left;
                fill(cell, left - height[cell]);
                for (const side of SIDES) if (water[cell + side] && surface(cell + side) > left) queue.push(cell + side);
            }
            if (volume && isPlate[outlet]) runners.push({ cell: outlet, volume, age: 0 });
        },

        /** Whether some water still has to come to rest. */
        get hasSplashes() { return splashes.size > 0; },

        /** Whether any stream is still on its way. */
        get isRunning() { return runners.length > 0; },

        /** Moves the heads of the streams. */
        trickle(dt: number) {
            const steps = Math.max(1, Math.round(dt * RUNNER_SPEED));
            for (let i = runners.length - 1; i >= 0; i -= 1) {
                const runner = runners[i];
                for (let n = 0; n < steps; n += 1) {
                    const { cell } = runner;
                    const isStopped = water[cell] > 0 || !height[cell] || runner.age > LONGEST_RUN
                        || (!leadsDown(cell) && !lead(cell, runner.volume > 900 ? 0.75 : 0.3));
                    runner.age += 1;
                    if (isStopped) {
                        add(splashes, cell, runner.volume);
                        runners[i] = runners[runners.length - 1];
                        runners.pop();
                        break;
                    }
                    runner.cell = next[cell];
                }
            }
        },

        /** Lets the waiting water come to rest in pools. `isCalm` fills them without new streams. */
        settle(isCalm: boolean) {
            const start = stamp + 1;
            let list: Volumes = new Map(leftovers);
            levels = [];
            owners = [];
            leftovers.clear();
            for (const [cell, volume] of splashes) add(list, cell, volume);
            splashes.clear();
            for (let pass = 0; pass < 3 && list.size; pass += 1) {
                const later: Volumes = new Map();
                for (const [cell, volume] of list) {
                    const pool = seen[cell];
                    if (pool >= start && surface(cell) <= levels[pool]) add(later, owners[pool], volume);
                    else pour(cell, volume, isCalm);
                }
                if (!later.size) return;
                for (const [cell, volume] of leftovers) add(later, cell, volume);
                leftovers.clear();
                list = later;
                stamp += 1;
                for (const cell of list.keys()) seen[cell] = 0;
                levels = [];
                owners = [];
            }
            for (const [cell, volume] of list) add(leftovers, cell, volume);
        },

        /** Forgets the water that is still moving. */
        clear() {
            runners.length = 0;
            splashes.clear();
            leftovers.clear();
            sea = null;
        },
    };
}
