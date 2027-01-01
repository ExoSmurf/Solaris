import { brushes, jars } from '../../config/kitchen.ts';
import type { Tool } from '../../config/kitchen.ts';
import { blockNumber, blocks } from './blocks.ts';
import { mix } from './random.ts';

/** Place of the brush, counted in pairs of cells. */
export type Point = [x: number, z: number];

/** One move of the brush over the plate, with the button held. */
export interface Stroke {
    /** What the brush does, as one number. */
    brush: number;
    size: number;
    points: Point[];
}

/** How a world was made: a shape, maybe a recipe on it, and strokes. The same log always gives the same world. */
export interface WorldLog {
    shape: number;
    /** Index of the recipe, or -1 for the clean shape. */
    recipe: number;
    /** Chooses the places of everything that the recipe scatters. */
    seed: number;
    strokes: Stroke[];
}

const HAND_TOOLS = ['raise', 'dig', 'smooth', 'clear', 'water'] as const;
const FIRST_TREE = HAND_TOOLS.length;
const FIRST_BLOCK = FIRST_TREE + jars.trees.kinds.length;

/** How many different brushes there are. */
export const BRUSHES = FIRST_BLOCK + blocks.length;
export const SEEDS = 1024;
/** Ticks of the kitchen between two points of a stroke. */
export const POINT_EVERY = 3;

/** The number of this tool with this kind from its jar. */
export function brushNumber(tool: Tool, kind: number) {
    if (tool === 'trees') return FIRST_TREE + kind;
    const hand = HAND_TOOLS.findIndex((name) => name === tool);
    return hand >= 0 ? hand : FIRST_BLOCK + blockNumber(jars[tool as keyof typeof jars].kinds[kind].name);
}

export type Brush = { tool: typeof HAND_TOOLS[number] } | { tool: 'trees'; kind: number } | { tool: 'block'; block: number; pour?: number[] };

/** What the brush with this number does. */
export function readBrush(number: number): Brush {
    if (number < FIRST_TREE) return { tool: HAND_TOOLS[number] };
    if (number < FIRST_BLOCK) return { tool: 'trees', kind: number - FIRST_TREE };
    const block = number - FIRST_BLOCK;
    return { tool: 'block', block, pour: blocks[block].family === 'lava' ? brushes.pour.lava : undefined };
}

/** Every stroke has its own luck, which does not depend on the other strokes. */
export const luckOf = ({ seed }: WorldLog, { brush, size, points: [[x, z]] }: Stroke) => mix(seed, brush, size, x, z);
