import { jars, shapes } from '../../config/kitchen.ts';
import { TooLongError, createReader, createWriter } from './rangeCoder.ts';
import type { Coder } from './rangeCoder.ts';
import { recipes } from './recipes.ts';
import { codeSimple } from './simpleWorld.ts';
import type { SimpleWorld } from './simpleWorld.ts';
import { codeCurves, codeExactly } from './strokeCoder.ts';
import type { Curves } from './strokeCoder.ts';
import { SEEDS } from './worldLog.ts';
import type { WorldLog } from './worldLog.ts';

/** Changes when the shapes, the recipes, the brushes or the format of the strokes change, because an old code would make another world then. */
export const VERSION = 2;
/** The same for a world in big squares. */
const SQUARES_VERSION = 3;
/** How many different sums of a world there are. */
export const CHECKS = 1024;
/** What a simplified world is compared with. */
export type Base = 'recipe' | 'shape' | 'empty';
const BASES: Base[] = ['recipe', 'shape', 'empty'];

export interface Cooked {
    log: WorldLog;
    /** Kind of the water on the whole plate. */
    waterKind: number;
}

/** What a link to a world keeps: strokes that make it again, or a simplified picture of it in big squares. */
export type WorldCode =
    | (Cooked & { type: 'strokes' | 'curves'; /** Whether the strokes make exactly the world of the author. */ isExact: boolean; /** Short sum of the world that they make. */ check: number })
    | (Cooked & { type: 'squares'; base: Base; world: SimpleWorld });

/** What has to be written: a world, and how its strokes became curves. */
type Written = WorldCode & { curves?: Curves };

const usualWater = (recipe: number) => Math.max(0, jars.water.kinds.findIndex(({ name }) => name === recipes[recipe]?.water));

/** Writes or reads what every code starts with. */
function codeHead(coder: Coder, given: WorldCode | null) {
    const version = coder.pick(16, given?.type === 'squares' ? SQUARES_VERSION : VERSION);
    const check = (known: number) => {
        if (version !== known) throw new Error('The code of the world is from another version of the kitchen.');
    };
    if (version !== SQUARES_VERSION) check(VERSION);
    const shape = coder.pick(shapes.length, given?.log.shape ?? 0);
    const recipe = coder.pick(recipes.length + 1, (given?.log.recipe ?? -1) + 1) - 1;
    const flag = (value: boolean) => coder.pick(2, Number(value)) === 1;
    if (!flag(given !== null && given.type !== 'strokes') && version === VERSION) return { shape, recipe, type: 'strokes' as const, isExact: true };
    const isSquares = flag(given?.type === 'squares');
    check(isSquares ? SQUARES_VERSION : VERSION);
    if (isSquares) return { shape, recipe, type: 'squares' as const, isExact: false };
    return { shape, recipe, type: 'curves' as const, isExact: flag(given?.type === 'curves' && given.isExact) };
}

/** Writes or reads the whole code. */
function codeWorld(coder: Coder, given: Written | null): WorldCode {
    const { shape, recipe, type, isExact } = codeHead(coder, given);
    const seed = recipe < 0 ? 0 : coder.pick(SEEDS, given?.log.seed ?? 0);
    const usual = usualWater(recipe);
    const isUsual = coder.pick(2, Number(given?.waterKind === usual)) === 1;
    const waterKind = isUsual ? usual : coder.pick(jars.water.kinds.length, given?.waterKind ?? 0);
    const log: WorldLog = { shape, recipe, seed, strokes: [] };
    if (type === 'squares') {
        const simple = given?.type === 'squares' ? given : null;
        const base = BASES[coder.pick(BASES.length, simple ? BASES.indexOf(simple.base) : 0)];
        return { type, log, waterKind, base, world: codeSimple(coder, simple?.world ?? null) };
    }
    const check = coder.pick(CHECKS, given && given.type !== 'squares' ? given.check : 0);
    log.strokes = type === 'strokes' ? codeExactly(coder, given?.log.strokes) : codeCurves(coder, given?.log.strokes, given?.curves);
    return { type, log, waterKind, isExact, check };
}

/** Packs the world into letters that fit in an address. Gives null when there are more of them than `most`. */
export function writeWorld(code: Written, most?: number) {
    try {
        const writer = createWriter(most);
        codeWorld(writer, code);
        const text = writer.end();
        return most === undefined || text.length <= most ? text : null;
    } catch (error) {
        if (error instanceof TooLongError) return null;
        throw error;
    }
}

/**
 * Reads the letters back. Throws when they are not a world from this version of the kitchen.
 */
export const readWorld = (text: string) => codeWorld(createReader(text), null);

/** What the code says about the world without making it: enough for the title of its card. Gives null when it is not a world. */
export function peekWorld(text: string) {
    try {
        const { shape, recipe, isExact } = codeHead(createReader(text), null);
        return { shape, recipe, isSimple: !isExact };
    } catch {
        return null;
    }
}
