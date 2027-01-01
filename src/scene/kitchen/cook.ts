import { jars, plate, shapes } from '../../config/kitchen.ts';
import { blockNumber } from './blocks.ts';
import { CELLS, HALF, SIDES, SIZE, columnOf, disc, hash, lowestAtEdge, pick, rowOf } from './ground.ts';
import type { Random } from './random.ts';
import { cos, lengthOf, sin } from './steadyMath.ts';
import type { Ground } from './ground.ts';
import type { PropKind } from './trees.ts';
import { recipes } from './recipes.ts';
import type { Recipe, Spot } from './recipes.ts';
import type { RiverSearch, RiverSteps } from './rivers.ts';

/** Something that falls on the plate: a block, a tree or an amount of water. */
export type Serving =
    | { type: 'block'; cell: number; block: number }
    | { type: 'water'; cell: number; volume: number }
    | { type: 'tree'; cell: number; kind: PropKind };

/** Steps of a recipe: servings, a moment when it waits for the rivers, or steps that can be known only later. */
export type Step = Serving | { type: 'wait' } | { type: 'later'; make: () => Step[] };

const { detail, radius } = plate;

const placeOf = (cell: number) => [(columnOf(cell) - HALF) / detail, (rowOf(cell) - HALF) / detail];
const patchAt = (x: number, z: number) => sin(x * 0.05 + sin(z * 0.04) * 2) * cos(z * 0.045 + sin(x * 0.03) * 2);
const isGrove = (x: number, z: number) => sin(x * 0.09 + sin(z * 0.07) * 2) + cos(z * 0.1 - x * 0.03) > 0.1;

/** Ground without holes: an empty cell that the sea around the shape does not reach becomes one block high. */
function closeHoles({ height, isPlate }: Ground) {
    const isOutside = new Uint8Array(CELLS);
    const start = HALF * SIZE + HALF + radius - 6;
    const queue = [start];
    isOutside[start] = 1;
    for (let cell = queue.pop(); cell !== undefined; cell = queue.pop()) {
        for (const side of SIDES) {
            const other = cell + side;
            if (!isPlate[other] || isOutside[other] || height[other]) continue;
            isOutside[other] = 1;
            queue.push(other);
        }
    }
    for (let cell = 0; cell < CELLS; cell += 1) {
        if (isPlate[cell] && !height[cell] && !isOutside[cell]) height[cell] = 1;
    }
}

/** Finds a high and wide place for the only tree, and makes a flat top with gentle slopes there. */
function prepareHill({ height, isPlate }: Ground) {
    const probe = disc(12).filter((_, i) => i % 9 === 0);
    let site = -1;
    let best = -1;
    for (let cell = 13 * SIZE; cell < CELLS - 13 * SIZE; cell += 3) {
        const x = columnOf(cell);
        if (!isPlate[cell] || height[cell] <= best || x < 13 || x > SIZE - 14) continue;
        let lowest = 999;
        for (const step of probe) {
            lowest = Math.min(lowest, height[cell + step]);
            if (lowest <= best) break;
        }
        if (lowest <= best) continue;
        best = lowest;
        site = cell;
    }
    const middle = disc(6);
    const top = Math.round(middle.reduce((sum, step) => sum + height[site + step], 0) / middle.length);
    for (const step of disc(60)) {
        const z = Math.round(step / SIZE);
        const x = step - z * SIZE;
        const column = columnOf(site) + x;
        const cell = site + step;
        if (column < 0 || column >= SIZE || !isPlate[cell] || !height[cell]) continue;
        const far = lengthOf(x, z);
        const slope = 1.05 + 0.35 * hash(column >> 3, 4, (rowOf(site) + z) >> 3);
        height[cell] = far < 7 ? top : Math.max(height[cell], Math.round(top - (far - 7) * slope));
    }
    return site;
}

/** Digs a hollow for one lake, in a low place near the middle. Returns its cell. */
function digLake({ height, isPlate }: Ground) {
    let pond = -1;
    let best = Infinity;
    for (let cell = 0; cell < CELLS; cell += 1) {
        if (!isPlate[cell] || !height[cell]) continue;
        const [x, z] = placeOf(cell);
        const score = lengthOf(x - 6, z - 14) + (height[cell] * 3) / detail;
        if (score >= best) continue;
        best = score;
        pond = cell;
    }
    const level = height[pond];
    for (let cell = 0; cell < CELLS; cell += 1) {
        if (!isPlate[cell]) continue;
        const column = columnOf(cell);
        const row = rowOf(cell);
        const waves = 2 * sin(column * 0.2) * cos(row * 0.17);
        const far = lengthOf((column - columnOf(pond)) / 1.35, row - rowOf(pond)) / detail + waves;
        if (far < 15) height[cell] = Math.max(1, Math.min(height[cell], level - Math.round((15 - far) * 0.8)));
        else if (far < 22) height[cell] = Math.max(Math.min(height[cell], (level + 2 + (far - 15) * 4) | 0), level + 1);
    }
    return pond;
}

/** Low ground full of small hollows. */
function digSwamp({ height }: Ground) {
    for (let cell = 0; cell < CELLS; cell += 1) {
        if (!height[cell]) continue;
        const [x, z] = placeOf(cell);
        const waves = sin(x * 0.11 + sin(z * 0.06) * 2.4) + cos(z * 0.12 + sin(x * 0.05) * 2);
        const rough = hash(columnOf(cell) >> 1, 3, rowOf(cell) >> 1) * 1.4;
        height[cell] = Math.max(1, Math.round((6.3 + waves * 1.5) * detail * Math.min(1, height[cell] / 14) + rough));
    }
}

function highestCell({ height }: Ground) {
    let top = 0;
    for (let cell = 0; cell < CELLS; cell += 1) {
        if (height[cell] > height[top]) top = cell;
    }
    return top;
}

/** Cells under the sea of this height that the sea can reach from the edge. */
function floodFrom({ height, isPlate }: Ground, sea: number) {
    const isSea = new Uint8Array(CELLS);
    const shore = lowestAtEdge(height, isPlate);
    if (!sea || height[shore] >= sea) return { isSea, shore, volume: 0 };
    const queue = [shore];
    let volume = 0;
    isSea[shore] = 1;
    for (let cell = queue.pop(); cell !== undefined; cell = queue.pop()) {
        volume += sea - height[cell];
        for (const side of SIDES) {
            const other = cell + side;
            if (!isPlate[other] || isSea[other] || height[other] >= sea) continue;
            isSea[other] = 1;
            queue.push(other);
        }
    }
    return { isSea, shore, volume };
}

interface Deps {
    ground: Ground;
    /** Looks for rivers. The returned function gives their steps once they are known. */
    findRivers: (search: RiverSearch) => () => RiverSteps;
    /** Lets the water of the rivers run. */
    startRivers: (steps: RiverSteps) => void;
    random?: Random;
}

/** Fits a recipe to a shape for which it was not made: its heights are stretched to the shape. */
export function adaptRecipe(recipe: Recipe, shape: number) {
    const { name, sea: ownSea } = shapes[shape];
    if (recipe.shape === name) return { recipe, stretch: undefined };
    const madeFor = shapes.find((other) => other.name === recipe.shape)!.top / detail;
    const hasOwnSea = ownSea !== undefined && !recipe.hasLake;
    return {
        recipe: { ...recipe, name: `${recipe.mood}, ${name} style`, sea: hasOwnSea ? Math.max(recipe.sea ?? 0, ownSea) : recipe.sea },
        stretch: { from: madeFor, base: hasOwnSea ? recipe.sea ?? 0 : undefined },
    };
}

/** The recipe with this number as it fits the shape, or null when the world has no recipe. */
export const recipeFor = (number: number, shape: number) => (recipes[number] ? adaptRecipe(recipes[number], shape).recipe : null);

export type AdaptedRecipe = ReturnType<typeof adaptRecipe>;

/**
 * Prepares the ground for a recipe and returns everything that has to fall on it, in order.
 */
export function writeSteps({ recipe, stretch }: AdaptedRecipe, { ground, findRivers, startRivers, random = Math.random }: Deps): Step[] {
    const { height, water, bank, isPlate } = ground;
    const steps: Step[] = [];
    closeHoles(ground);
    const site = recipe.singleTree ? prepareHill(ground) : -1;
    const pond = recipe.hasLake ? digLake(ground) : -1;
    if (recipe.hasSwamp) digSwamp(ground);
    if (recipe.rock) ground.under = blockNumber(recipe.rock);
    ground.waterKind = Math.max(0, jars.water.kinds.findIndex(({ name }) => name === recipe.water));

    const top = site >= 0 ? site : highestCell(ground);
    const sea = Math.round((recipe.sea ?? 0) * detail);
    const spotAt = createSpots(recipe, stretch, ground, top);
    const { isSea, shore, volume } = floodFrom(ground, sea);

    if (volume > 0) {
        for (let n = 0; n < 240; n += 1) steps.push({ type: 'water', cell: shore, volume: volume / 240 + 2 });
        if (recipe.hasSwamp) {
            for (let cell = 0; cell < CELLS; cell += 7) {
                if (!isPlate[cell] || isSea[cell] || !height[cell] || height[cell] >= sea) continue;
                steps.push({ type: 'water', cell, volume: 14 * (sea - height[cell]) });
            }
        }
    }
    const { rivers, thin, isSpring } = recipe;
    const hasRivers = Boolean(rivers || isSpring);
    const riversFound = hasRivers ? findRivers({ plan: { rivers, thin, isSpring }, sea, isSea, height, site }) : () => [];
    if (hasRivers) steps.push({ type: 'wait' });
    if (pond >= 0) {
        for (let n = 0; n < 120; n += 1) steps.push({ type: 'water', cell: pond, volume: 95 });
    }

    const painted = paintingOrder(recipe, ground, isSea);
    steps.push({
        type: 'later',
        make: () => painted.map((cell) => {
            const name = bank[cell] < 3 && recipe.shore ? recipe.shore : recipe.ground(spotAt(cell));
            return { type: 'block', cell, block: blockNumber(name) };
        }),
    });
    steps.push({
        type: 'later',
        make() {
            startRivers(riversFound());
            return [];
        },
    });
    if (recipe.singleTree) steps.push({ type: 'tree', cell: top, kind: recipe.singleTree });
    if (recipe.tree) steps.push({ type: 'later', make: () => growTrees(recipe, painted) });
    steps.push(...pourLava(recipe, ground, top, random));
    return steps;

    function growTrees({ tree, trees = 0, isScattered }: Recipe, cells: number[]) {
        const free = cells.filter((cell) => {
            const [x, z] = placeOf(cell);
            return !water[cell] && ground.steepness(cell) < 4 && bank[cell] > 1 && (isScattered || isGrove(x + 96, z + 96));
        });
        const grown: Step[] = [];
        for (let n = 0; n < trees && free.length; n += 1) {
            const cell = pick(free, random);
            const kind = tree?.(spotAt(cell));
            if (kind) grown.push({ type: 'tree', cell, kind });
        }
        return grown;
    }
}

/** Every fifth or sixth cell of the land, in the order in which it gets painted. */
function paintingOrder({ order }: Recipe, { height, isPlate }: Ground, isSea: Uint8Array) {
    const cells: number[] = [];
    const key = new Float32Array(CELLS);
    for (let cell = 0; cell < CELLS; cell += 1) {
        if (!isPlate[cell] || !height[cell] || isSea[cell] || hash(cell, 7, 1) >= 0.17) continue;
        const [x, z] = placeOf(cell);
        key[cell] = order ? order(x, z) + hash(cell, 1, 2) * 14 : height[cell] / detail + hash(cell, 1, 2) * 7;
        cells.push(cell);
    }
    return cells.sort((a, b) => key[a] - key[b]);
}

function pourLava({ lava = 0, lavaStreams = 0, fire = 'Lava' }: Recipe, { height, isPlate }: Ground, top: number, random: Random) {
    const block = blockNumber(fire);
    const servings: Serving[] = [];
    const pourAbove = (count: number, lowest: number) => {
        const cells: number[] = [];
        for (let cell = 0; cell < CELLS; cell += 1) {
            if (isPlate[cell] && height[cell] >= lowest) cells.push(cell);
        }
        for (let n = 0; n < count; n += 1) servings.push({ type: 'block', cell: pick(cells, random), block });
    };
    const nearMiddle = () => Math.floor(HALF + random() * 34 - 17);
    if (lava) {
        pourAbove(lava, height[top] - 9);
        for (let n = 0; n < 70; n += 1) servings.push({ type: 'block', cell: nearMiddle() * SIZE + nearMiddle(), block });
    }
    if (lavaStreams) pourAbove(lavaStreams, height[top] * 0.6);
    return servings;
}

/** Describes cells for the recipe. It is always the same object, filled again for every cell. */
function createSpots(recipe: Recipe, stretch: AdaptedRecipe['stretch'], ground: Ground, top: number) {
    const [topX, topZ] = placeOf(top);
    const tallest = ground.height[top] / detail;
    const low = recipe.sea ?? 0;

    function levelOf(y: number) {
        if (!stretch || y <= low) return y;
        const base = stretch.base ?? low;
        const lift = stretch.base === undefined ? 0 : Math.min(1.6, (y - low) * 2);
        return base + ((y - low) * (stretch.from - base)) / Math.max(1, tallest - low) + lift;
    }

    const spot: Spot = {
        x: 0, z: 0, y: 0, noise: 0, patch: 0, cell: 0, bank: 0, peak: 0,
        steepness: () => ground.steepness(spot.cell),
        isNearWater: (distance) => ground.isNearWater(spot.cell, distance),
    };
    return (cell: number) => {
        const column = columnOf(cell);
        const row = rowOf(cell);
        const [x, z] = placeOf(cell);
        spot.x = x;
        spot.z = z;
        spot.y = levelOf(ground.height[cell] / detail);
        spot.noise = sin((column * 0.21) / detail) * cos((row * 0.17) / detail) + hash(column >> 2, 8, row >> 2) - 0.5;
        spot.patch = patchAt(x, z);
        spot.cell = cell;
        spot.bank = ground.bank[cell];
        spot.peak = lengthOf(x - topX, z - topZ);
        return spot;
    };
}
