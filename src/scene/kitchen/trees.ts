import { cooking } from '../../config/kitchen.ts';
import { blocks, isLava } from './blocks.ts';
import type { Family } from './blocks.ts';
import { distanceBetween, pick } from './ground.ts';
import type { Ground } from './ground.ts';
import type { Random } from './random.ts';

/** Kinds in the order of the jar with trees. The first item of the jar picks what fits the ground. */
export const propKinds = ['oak', 'autumn', 'cherry', 'snowy', 'palm', 'swamp', 'strange', 'boulder', 'redBoulder', 'birch', 'spruce', 'acacia', 'giant', 'cactus', 'dead', 'log', 'bush', 'mushroom', 'crystal', 'ice'] as const;
export type PropKind = typeof propKinds[number];

/** One tree or rock as blocks. `blocks` has five numbers for each: the place, the color and the faces that can be seen. */
export interface PropModel {
    size: [number, number, number];
    colors: string[];
    blocks: number[];
    middle: [number, number];
    /** How deep the roots go. */
    sink: number;
}

export type PropModels = Record<PropKind, PropModel[]>;

export interface Prop {
    kind: PropKind;
    model: number;
    cell: number;
    y: number;
    /** How high above its place it still is. */
    fall: number;
    speed: number;
    turn: number;
    isBurnt: boolean;
}

const FITS_BLOCK: Record<string, PropKind[]> = {
    savanna: ['acacia', 'acacia', 'bush', 'dead'],
    jungle: ['giant', 'oak', 'bush', 'oak'],
    'forest floor': ['autumn', 'spruce', 'log', 'birch'],
    mycelium: ['mushroom'],
    moss: ['oak', 'log', 'bush', 'spruce'],
    'soul sand': ['dead'],
    'red sand': ['redBoulder', 'cactus', 'dead'],
    'blue ice': ['ice'],
    ice: ['ice'],
    amethyst: ['crystal'],
};
const DROP_HEIGHT = 110;
const GRAVITY = 300;

/** Moves something that falls and bounces once. Returns whether it has moved. */
export function drop(body: Pick<Prop, 'fall' | 'speed'>, dt: number) {
    if (body.fall <= 0 && !body.speed) return false;
    body.speed += GRAVITY * dt;
    body.fall -= body.speed * dt;
    if (body.fall <= 0) {
        body.fall = 0;
        body.speed = body.speed > 60 ? -body.speed * 0.16 : 0;
    }
    return true;
}

export type Trees = ReturnType<typeof createTrees>;

/**
 * Trees and rocks on the plate, without their look.
 * @param onBurn - called with the cell where a tree catches fire
 */
export function createTrees(models: PropModels, ground: Ground, onBurn: (cell: number) => void, random: Random = Math.random) {
    const { height, water, stream, block, isPlate } = ground;
    let placed: Prop[] = [];
    let isChanged = true;

    const modelOf = ({ kind, model }: Pick<Prop, 'kind' | 'model'>) => models[kind][model];
    const reach = ({ size }: PropModel) => Math.max(4, Math.max(size[0], size[2]) * 0.42);

    function whatFits(cell: number): PropKind {
        const { name, family } = blocks[block[cell]];
        if (name in FITS_BLOCK) return pick(FITS_BLOCK[name], random);
        const onBurntGround = () => pick<PropKind>(['dead', 'strange', 'strange'], random);
        const byFamily: Partial<Record<Family, () => PropKind>> = {
            grass: () => (ground.isNearWater(cell, 12) && random() < 0.4 ? 'swamp' : pick(['oak', 'oak', 'birch', 'bush', 'boulder'], random)),
            sand: () => (ground.isNearWater(cell, 14) || random() < 0.3 ? 'palm' : pick(['cactus', 'cactus', 'redBoulder'], random)),
            snow: () => 'snowy',
            lava: onBurntGround,
            ash: onBurntGround,
            obsidian: onBurntGround,
        };
        return byFamily[family]?.() ?? 'boulder';
    }

    return {
        /** All planted trees and rocks. */
        get placed() { return placed; },

        /** Whether some of them are still in the air. */
        get isFalling() { return placed.some(({ fall, speed }) => fall > 0 || speed !== 0); },

        /** Replaces all trees, for example with the ones from before the last stroke. */
        replace(props: Prop[]) {
            placed = props;
            isChanged = true;
        },

        /** Whether something has changed since the last call. */
        takeChange() {
            const wasChanged = isChanged;
            isChanged = false;
            return wasChanged;
        },

        /** Takes away the trees and rocks at most this far from the cell. */
        clearAround(cell: number, radius: number) {
            const left = placed.filter((prop) => distanceBetween(prop.cell, cell) > radius);
            if (left.length !== placed.length) this.replace(left);
        },

        /** Plants a tree that falls from above. Without a kind it picks one that fits the ground. */
        plant(cell: number, wanted?: PropKind) {
            if (!isPlate[cell] || water[cell] || stream[cell] || placed.length >= cooking.maxProps || ground.steepness(cell) > 3) return;
            const kind = wanted ?? whatFits(cell);
            const model = Math.floor(random() * models[kind].length);
            const size = reach(models[kind][model]);
            if (placed.some((other) => distanceBetween(other.cell, cell) < (reach(modelOf(other)) + size) * 0.8)) return;
            placed.push({ kind, model, cell, y: height[cell], fall: DROP_HEIGHT, speed: 0, turn: Math.floor(random() * 4), isBurnt: isLava(block[cell]) && kind !== 'strange' });
            isChanged = true;
        },

        /** Puts the trees near the brush back on the ground after it moved. */
        followGround(cell: number, radius: number) {
            for (const prop of placed) {
                if (prop.fall || prop.y === height[prop.cell] || distanceBetween(prop.cell, cell) >= radius + 3) continue;
                prop.y = height[prop.cell];
                isChanged = true;
            }
        },

        /** Lets the trees fall, drown and burn. */
        update(dt: number) {
            for (const prop of placed) {
                if (drop(prop, dt)) isChanged = true;
            }
            const alive = placed.filter(({ cell }) => water[cell] < 5);
            if (alive.length !== placed.length) isChanged = true;
            placed = alive;
            for (const prop of placed) {
                if (prop.isBurnt || prop.kind === 'strange' || !isLava(block[prop.cell])) continue;
                prop.isBurnt = true;
                isChanged = true;
                onBurn(prop.cell);
            }
        },

        /** The usual color of this tree and how high it stands over the ground, for a view from far away. */
        crownOf(prop: Prop) {
            const { colors, blocks: list, size, sink } = modelOf(prop);
            const counts = colors.map(() => 0);
            for (let i = 3; i < list.length; i += 5) counts[list[i]] += 1;
            return { color: prop.isBurnt ? '#211c1c' : colors[counts.indexOf(Math.max(...counts))], height: size[1] - sink };
        },

        /** How many different models there are of this kind. */
        countOf: (kind: Prop['kind']) => models[kind].length,

        /** Height of the highest block of this tree. */
        topOf: (prop: Prop) => prop.y + modelOf(prop).size[1],
    };
}
