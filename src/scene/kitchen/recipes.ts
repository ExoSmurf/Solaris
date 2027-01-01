import { cooking } from '../../config/kitchen.ts';
import { hash } from './ground.ts';
import type { PropKind } from './trees.ts';
import type { RiverPlan } from './rivers.ts';
import { lengthOf } from './steadyMath.ts';

/** What a recipe knows about one cell. Places are counted from the middle of the plate, and lengths in units of the recipes. */
export interface Spot {
    x: number;
    z: number;
    /** Height of the ground. */
    y: number;
    /** Random number that changes slowly from place to place. It makes the borders uneven. */
    noise: number;
    /** Slow waves from -1 to 1, for patches of another color. */
    patch: number;
    cell: number;
    /** Distance to the nearest river, in blocks. */
    bank: number;
    /** Distance to the highest place. */
    peak: number;
    steepness: () => number;
    isNearWater: (distance: number) => boolean;
}

export interface Recipe extends RiverPlan {
    name: string;
    note: string;
    /** Shape for which the recipe was made. */
    shape: string;
    /** Short name, used when it is cooked on another shape. */
    mood: string;
    /** Plain recipes come up rarely. */
    isRare?: boolean;
    sea?: number;
    water?: string;
    /** Block deep under the surface. */
    rock?: string;
    /** Block at the banks of the rivers. */
    shore?: string;
    ground: (spot: Spot) => string;
    /** What grows here, or nothing. */
    tree?: (spot: Spot) => PropKind | null;
    trees?: number;
    /** Trees grow everywhere, not only in groves. */
    isScattered?: boolean;
    /** In what order the ground is painted. Without it, from the bottom to the top. */
    order?: (x: number, z: number) => number;
    hasLake?: boolean;
    hasSwamp?: boolean;
    singleTree?: PropKind;
    /** How many times lava comes out of the top. */
    lava?: number;
    /** How many lava streams start in the upper half. */
    lavaStreams?: number;
    fire?: string;
}

const oneOf = <T>(cell: number, list: T[]) => list[Math.floor(hash(cell, 11, 3) * list.length)];
const beach = (y: number, sea: number, inland: string, sand = 'Sand') => (y < sea + 1.6 ? sand : inland);

export const recipes: Recipe[] = [
    {
        name: 'Four seasons',
        note: 'One island, the whole year at once. Turn the plate to change the month.',
        shape: 'Atoll', mood: 'Four seasons', isRare: true, sea: 5, rivers: 7, trees: 330,
        order: (x, z) => Math.atan2(z, x) * 30,
        ground: ({ x, z, y }) => {
            if (y < 7) return 'Sand';
            if (x > 0) return z < 0 ? 'Snow' : 'Jungle';
            return x < 0 && z < 0 ? 'Forest floor' : 'Meadow';
        },
        tree: ({ x, z, y, cell }) => {
            if (y < 7) return null;
            if (x > 0) return z < 0 ? 'snowy' : oneOf(cell, ['oak', 'giant', 'oak', 'bush']);
            return z < 0 ? 'autumn' : 'cherry';
        },
    },
    {
        name: 'Winter moved in next door',
        note: 'Summer kept the left side. Winter took the right one, and nobody is talking.',
        shape: 'Alps', mood: 'Half winter', isRare: true, sea: 4, rivers: 9, trees: 300,
        order: (x) => x,
        ground: ({ x, y, noise }) => {
            if (x + noise * 5 <= 0) return beach(y, 4, 'Meadow');
            return y < 7 ? 'Ice' : 'Snow';
        },
        tree: ({ x, noise, cell }) => {
            if (x + noise * 5 > 0) return hash(cell, 8, 8) > 0.93 ? 'ice' : 'snowy';
            return oneOf(cell, ['oak', 'birch', 'oak', 'bush']);
        },
    },
    {
        name: 'The last oasis',
        note: 'Everything dried up, except one lake. Every palm in the desert lives here now.',
        shape: 'Canyon', mood: 'Last oasis', isRare: true, rock: 'Sandstone', hasLake: true, isScattered: true, trees: 2600,
        ground: ({ isNearWater }) => (isNearWater(14) ? 'Meadow' : 'Sand'),
        tree: ({ cell, isNearWater }) => {
            if (isNearWater(34)) return 'palm';
            return hash(cell, 5, 5) > 0.965 ? oneOf(cell, ['redBoulder', 'cactus', 'dead', 'cactus']) : null;
        },
    },
    {
        name: 'Volcano with a temper',
        note: 'It was a green island this morning. The trees did not see it coming.',
        shape: 'Volcano', mood: 'Bad temper', rock: 'Basalt', sea: 4, trees: 330, lava: 46,
        ground: ({ y, noise }) => (y > 34 + noise * 5 ? 'Ash' : beach(y, 4, 'Jungle', 'Soul sand')),
        tree: ({ y, cell }) => {
            if (y < 38) return oneOf(cell, ['oak', 'giant', 'oak', 'bush']);
            return y < 44 ? 'dead' : null;
        },
    },
    {
        name: 'Fire under the ice',
        note: 'Snow on the outside, blue fire in the middle. Do not eat it in one bite.',
        shape: 'Volcano', mood: 'Fire under ice', rock: 'Deepslate', sea: 3, trees: 200, lava: 36, fire: 'Blue fire',
        ground: ({ y, noise }) => {
            if (noise > 0.45) return 'Blue ice';
            return y < 6 ? 'Ice' : 'Snow';
        },
        tree: ({ y, cell }) => {
            if (y >= 26) return null;
            return hash(cell, 8, 8) > 0.8 ? 'ice' : 'snowy';
        },
    },
    {
        name: 'The last tree',
        note: 'A whole mountain of sand, one spring, and one tree that refused to leave.',
        shape: 'Mesa', mood: 'Lonely tree', isRare: true, rock: 'Terracotta', sea: 1.5, isSpring: true, singleTree: 'oak',
        ground: ({ noise, patch, peak, bank }) => {
            if (bank < 5 + noise * 2 || peak < 9 + noise * 2) return 'Meadow';
            if (bank < 8 + noise * 2) return 'Savanna';
            return patch > 0.45 ? 'Sand' : 'Red sand';
        },
    },
    {
        name: 'High tide',
        note: 'The valleys are gone. What you see used to be the mountain tops.',
        shape: 'Mesa', mood: 'High tide', rock: 'Sandstone', sea: 6.6, rivers: 5, trees: 330,
        ground: ({ y }) => beach(y, 7, y > 28 ? 'Jungle' : 'Sand'),
        tree: ({ y, cell }) => {
            if (y > 28) return oneOf(cell, ['oak', 'giant', 'bush']);
            if (y >= 13) return null;
            return hash(cell, 5, 5) > 0.8 ? 'cactus' : 'palm';
        },
    },
    {
        name: 'Cherry season',
        note: 'It lasts one week a year. We froze it at the best moment.',
        shape: 'Islands', mood: 'Cherry season', rock: 'Calcite', sea: 4, rivers: 8, thin: 200, shore: 'White sand', trees: 380,
        ground: ({ y }) => beach(y, 4, 'Meadow', 'White sand'),
        tree: ({ y, cell }) => {
            if (y < 7) return null;
            return hash(cell, 4, 4) > 0.1 ? 'cherry' : 'boulder';
        },
    },
    {
        name: 'After the eruption',
        note: 'Black ground, purple growth. Something likes it here.',
        shape: 'Atoll', mood: 'After the eruption', rock: 'Basalt', sea: 4, trees: 240, lavaStreams: 18,
        ground: ({ noise }) => (noise > 0.7 ? 'Obsidian' : 'Ash'),
        tree: ({ cell }) => oneOf(cell, ['strange', 'strange', 'dead', 'crystal']),
    },
    {
        name: 'Autumn in the canyon',
        note: 'Best walked slowly, with both hands in your pockets.',
        shape: 'Canyon', mood: 'Autumn walk', rock: 'Granite', sea: 4, rivers: 5, shore: 'Gravel', trees: 380,
        ground: ({ y, noise }) => {
            if (y < 6) return 'Gravel';
            return noise > 0.35 ? 'Forest floor' : 'Meadow';
        },
        tree: ({ cell }) => (hash(cell, 6, 6) > 0.2 ? 'autumn' : oneOf(cell, ['log', 'boulder', 'spruce'])),
    },
    {
        name: 'Painted hills',
        note: 'Rain washed the grass away and left all the colors underneath.',
        shape: 'Canyon', mood: 'Painted hills', rock: 'Terracotta', sea: 1.5, rivers: 5, isScattered: true, trees: 900,
        ground: ({ y, noise, patch, bank }) => {
            if (bank < 4) return 'Savanna';
            const layers = ['Red sand', 'Sand', 'White sand', 'Red sand', 'Clay', 'Savanna'];
            return layers[Math.floor((y + patch * 5 + noise * 0.6) / 3.2 + 6) % layers.length];
        },
        tree: ({ cell, bank }) => {
            if (bank < 6 && hash(cell, 4, 6) > 0.6) return 'acacia';
            return hash(cell, 6, 6) > 0.93 ? oneOf(cell, ['redBoulder', 'dead', 'cactus']) : null;
        },
    },
    {
        name: 'Bad swamp, good fog',
        note: 'The map says there is a path. The map was drawn by a frog.',
        shape: 'River bend', mood: 'Bad swamp', isRare: true, water: 'Swamp', hasSwamp: true, sea: 6, trees: 420,
        ground: ({ noise }) => (noise > 0.2 ? 'Moss' : 'Forest floor'),
        tree: ({ cell }) => (hash(cell, 6, 6) > 0.25 ? 'swamp' : oneOf(cell, ['mushroom', 'log', 'dead'])),
    },
    {
        name: 'Lazy river',
        note: 'It could have gone straight to the sea. It had nowhere to be.',
        shape: 'River bend', mood: 'Lazy river', isRare: true, sea: 6.2, rivers: 3, thin: 1500, trees: 330,
        ground: ({ y, noise, patch }) => beach(y, 5.4 + noise * 0.35, noise + patch > 0.5 ? 'Savanna' : 'Meadow'),
        tree: ({ y, cell }) => {
            if (y < 8) return null;
            return hash(cell, 6, 6) > 0.12 ? oneOf(cell, ['oak', 'birch', 'birch', 'bush']) : 'boulder';
        },
    },
    {
        name: 'Candy coast',
        note: 'Pink water, white sand. Dentists hate this place.',
        shape: 'Islands', mood: 'Candy coast', rock: 'Amethyst', water: 'Pink lake', sea: 4, rivers: 8, thin: 200, shore: 'White sand', trees: 330,
        ground: ({ y }) => beach(y, 5, 'Frosted grass', 'White sand'),
        tree: ({ y, cell }) => {
            if (y < 7) return null;
            return hash(cell, 4, 4) > 0.5 ? 'cherry' : oneOf(cell, ['strange', 'crystal']);
        },
    },
    {
        name: 'Roof of the world',
        note: 'No sea, no beach, no excuses. Bring a jacket.',
        shape: 'Highlands', mood: 'Roof of the world', rock: 'Granite', rivers: 3, thin: 3200, shore: 'Gravel', trees: 420,
        ground: ({ y, noise }) => {
            if (y > 33 + noise * 4) return 'Snow';
            if (y > 25 + noise * 4) return 'Savanna';
            return noise > 0.4 ? 'Forest floor' : 'Meadow';
        },
        tree: ({ y, cell }) => {
            if (y > 31) return 'snowy';
            if (hash(cell, 6, 6) <= 0.2) return null;
            return y > 20 ? oneOf(cell, ['autumn', 'spruce']) : oneOf(cell, ['oak', 'birch', 'spruce', 'bush']);
        },
    },
    {
        name: 'The long way down',
        note: 'Every stream here started as one snowflake with big plans.',
        shape: 'Alps', mood: 'Snowmelt', sea: 5, rivers: 16, thin: 300, shore: 'Gravel', trees: 420,
        ground: ({ y, noise, patch }) => {
            if (y > 32 + noise * 4) return 'Snow';
            if (y > 22 + noise * 4) return 'Frosted grass';
            return noise + patch > 0.6 ? 'Moss' : 'Meadow';
        },
        tree: ({ y, cell }) => {
            if (y > 24) return 'snowy';
            if (hash(cell, 6, 6) <= 0.15) return oneOf(cell, ['boulder', 'log']);
            return y > 15 ? 'spruce' : oneOf(cell, ['oak', 'birch', 'bush']);
        },
    },
    {
        name: 'One green line',
        note: 'Everything alive in this desert is standing in the same queue.',
        shape: 'Highlands', mood: 'Green line', rock: 'Sandstone', rivers: 2, thin: 9000, isScattered: true, trees: 2600,
        ground: ({ y, noise, patch, bank }) => {
            if (bank < 6 + noise * 2) return 'Meadow';
            if (bank < 9 + noise * 2) return 'Savanna';
            return y + patch * 6 > 27 ? 'Red sand' : 'Sand';
        },
        tree: ({ cell, bank }) => {
            if (bank < 9) return 'palm';
            return hash(cell, 5, 5) > 0.985 ? oneOf(cell, ['redBoulder', 'cactus', 'dead']) : null;
        },
    },
    {
        name: 'It rained for a year',
        note: 'Nobody here owns an umbrella. Everybody owns a boat.',
        shape: 'Highlands', mood: 'Rainy year', rock: 'Deepslate', rivers: 3, thin: 1100, trees: 420,
        ground: ({ noise, patch }) => (patch + noise * 0.3 > 0.35 ? 'Moss' : 'Jungle'),
        tree: ({ cell, bank }) => {
            if (bank < 7 && hash(cell, 6, 6) > 0.5) return 'swamp';
            return hash(cell, 7, 6) > 0.1 ? oneOf(cell, ['oak', 'giant', 'oak', 'bush']) : oneOf(cell, ['boulder', 'log', 'mushroom']);
        },
    },
    {
        name: 'Cold mirror',
        note: 'The mountain comes down every morning to check how it looks.',
        shape: 'Lake cliff', mood: 'Cold mirror', rock: 'Calcite', sea: 6.2, rivers: 4, thin: 1200, shore: 'Gravel', trees: 480,
        ground: ({ y, noise, steepness }) => {
            if (y < 6.9 + noise * 0.4) return 'White sand';
            if (y > 74 + noise * 6 && steepness() < 4) return 'Snow';
            if (steepness() > 1 || y > 44 + noise * 8) return 'Calcite';
            if (y > 24) return 'Moss';
            return noise > 0.45 ? 'Forest floor' : 'Meadow';
        },
        tree: ({ y, cell }) => {
            if (y < 8) return null;
            return y > 17 || hash(cell, 6, 6) > 0.55 ? 'spruce' : oneOf(cell, ['birch', 'oak', 'bush', 'boulder']);
        },
    },
    {
        name: 'Winter won',
        note: 'It asked politely for a hundred years. Then it stopped asking.',
        shape: 'Long ridge', mood: 'Deep winter', rock: 'Deepslate', rivers: 5, thin: 1500, shore: 'Ice', trees: 460,
        ground: ({ noise, patch, steepness }) => {
            if (steepness() > 3) return 'Deepslate';
            return noise + patch > 0.95 ? 'Blue ice' : 'Snow';
        },
        tree: ({ y, cell }) => {
            if (hash(cell, 8, 8) > 0.95) return 'ice';
            return y < 46 ? 'snowy' : null;
        },
    },
    {
        name: 'High noon',
        note: 'Two cactuses are looking at each other. Neither will move first.',
        shape: 'West wall', mood: 'High noon', rock: 'Terracotta', rivers: 2, thin: 2600, isScattered: true, trees: 2400,
        ground: ({ noise, patch, bank, steepness }) => {
            if (bank < 6 + noise * 2) return 'Savanna';
            if (steepness() > 2) return 'Terracotta';
            return patch + noise * 0.4 > 0.5 ? 'Sand' : 'Red sand';
        },
        tree: ({ cell, bank }) => {
            if (bank < 14) return 'acacia';
            return hash(cell, 5, 5) > 0.95 ? oneOf(cell, ['cactus', 'cactus', 'dead', 'redBoulder']) : null;
        },
    },
    {
        name: 'The secret meadow',
        note: 'The mountains stood in a half circle so nobody would find out.',
        shape: 'Crescent', mood: 'Secret meadow', rock: 'Granite', rivers: 3, thin: 1500, shore: 'Moss', trees: 460,
        ground: ({ y, steepness }) => {
            if (steepness() > 2) return y > 26 ? 'Calcite' : 'Granite';
            return y > 24 ? 'Forest floor' : 'Meadow';
        },
        tree: ({ x, z, y, cell }) => {
            if (lengthOf(x + 2, z - 22) < 42 && y < 16) return 'cherry';
            return y > 14 || hash(cell, 6, 6) > 0.5 ? oneOf(cell, ['spruce', 'autumn']) : oneOf(cell, ['oak', 'birch', 'bush', 'log']);
        },
    },
];

/**
 * Whether the recipe makes sense on another shape than its own.
 * @param hasShore - whether the sea of the recipe reaches the edge of this shape
 */
export function fitsShape(recipe: Recipe, shape: string, hasShore: boolean) {
    const isFlat = shape === 'River bend';
    if (recipe.hasSwamp) return isFlat;
    if (recipe.lava) return !isFlat;
    if (recipe.lavaStreams || recipe.name === 'High tide') return !isFlat && hasShore;
    if (recipe.hasLake) return !isFlat && shape !== 'Islands';
    return recipe.name !== 'Candy coast' || hasShore;
}

function shuffle<T>(list: T[]) {
    const mixed = [...list];
    for (let i = mixed.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
    }
    return mixed;
}

/** Deals the list in a random order, again and again, and never the same recipe twice in a row. */
function createDeck(list: Recipe[]) {
    let left: Recipe[] = [];
    let last: Recipe | undefined;
    return () => {
        if (!left.length) {
            left = shuffle(list);
            if (left.at(-1) === last) left.reverse();
        }
        last = left.pop()!;
        return last;
    };
}

/**
 * Draws recipes like cards from a bag, so they do not repeat too soon. The best looking ones come first,
 * and the plain ones come up rarely and never as the first one.
 */
export function createBag(list: Recipe[]) {
    const good = list.filter(({ isRare }) => !isRare);
    const rare = list.filter(({ isRare }) => isRare);
    let isFirst = true;
    const drawGood = createDeck(good);
    const drawRare = createDeck(rare);

    return () => {
        const isRare = !good.length || (!isFirst && rare.length > 0 && Math.random() < cooking.rareShare);
        isFirst = false;
        return (isRare ? drawRare : drawGood)();
    };
}
