import { Color } from 'three';
import { jars, otherBlocks } from '../../config/kitchen.ts';
import type { Ingredient, JarName } from '../../config/kitchen.ts';

export type Rgb = [number, number, number];
export type Family = Exclude<JarName, 'water' | 'trees'> | 'raw' | 'obsidian' | 'ash';

export interface Block {
    name: string;
    family: Family;
    top: Rgb;
    side: Rgb;
    bands?: Rgb[];
}

/** Color as three numbers, ready for the attributes of a geometry. */
export function toRgb(color: string): Rgb {
    const { r, g, b } = new Color(color);
    return [r, g, b];
}

const toBlock = (family: Family, { name, top, side, bands }: Ingredient): Block =>
    ({ name: name.toLowerCase(), family, top: toRgb(top), side: toRgb(side), bands: bands?.map(toRgb) });

/** All kinds of blocks. The ground keeps their numbers, and 0 is the raw ground. */
export const blocks: Block[] = [
    toBlock('raw', otherBlocks.raw),
    ...(['grass', 'sand', 'snow', 'rock', 'lava'] as const).flatMap((family) => jars[family].kinds.map((kind) => toBlock(family, kind))),
    toBlock('obsidian', otherBlocks.obsidian),
    toBlock('ash', otherBlocks.ash),
];

const numbers = new Map(blocks.map(({ name }, i) => [name, i]));

/** Number of the block with this name. */
export function blockNumber(name: string) {
    const number = numbers.get(name.toLowerCase());
    if (number === undefined) throw new Error(`There is no block called ${name}`);
    return number;
}

export const OBSIDIAN = blockNumber('obsidian');
export const ASH = blockNumber('ash');
export const STONE = blockNumber('stone');

/** Whether the block is hot. */
export const isLava = (block: number) => blocks[block].family === 'lava';

/** Colors of every kind of water: at the shore, usual and deep. */
export const waters = jars.water.kinds.map(({ top, side, deep = top }) => ({ shore: toRgb(side), usual: toRgb(top), deep: toRgb(deep) }));
