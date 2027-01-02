import { cooking } from '../../config/kitchen.ts';
import type { Ground } from './ground.ts';
import { LAYERS } from './plateCopy.ts';
import type { Prop, Trees } from './trees.ts';
import type { WorldLog } from './worldLog.ts';
import type { Recipe } from './recipes.ts';

/** What was cooked at that moment. */
export interface Dish {
    shape: number;
    recipe: Recipe | null;
    /** How it was made, or null when nobody knows, for example after a simplified link. */
    log: WorldLog | null;
}

type Plate = Pick<Ground, 'height' | 'water' | 'block' | 'stream' | 'next' | 'under'> & { props: Prop[] };

interface Memory {
    dish: Dish;
    waterKind: number;
    /** Null for a recipe that was still cooking. */
    plate: Plate | null;
}

/** Whether both lists have the same numbers. A plain loop, because the lists are long and a stroke waits for it. */
function areSame(a: ArrayLike<number>, b: ArrayLike<number>) {
    for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
    return true;
}

/**
 * Remembers the plate from before the last strokes and recipes, so they can be undone.
 */
export function createHistory(ground: Ground, trees: Pick<Trees, 'placed' | 'replace'>) {
    const past: Memory[] = [];

    return {
        /** Whether there is anything to undo. */
        get isEmpty() { return past.length === 0; },

        /**
         * Saves the plate as it is now, with trees already on the ground. The oldest state is forgotten when there are too many.
         * A recipe that is still cooking is not copied, because it can be cooked again from its log.
         */
        remember(dish: Dish, isCooking = false) {
            const { height, water, block, stream, next, waterKind, under } = ground;
            const copy = (): Plate => ({
                under,
                height: height.slice(), water: water.slice(), block: block.slice(), stream: stream.slice(), next: next.slice(),
                props: trees.placed.map((prop) => ({ ...prop, fall: 0, speed: 0 })),
            });
            past.push({ dish, waterKind, plate: isCooking ? null : copy() });
            if (past.length > cooking.maxUndo) past.shift();
        },

        /**
         * The log without its last stroke when the plate is still the same as before it, for example after clearing trees where none stood.
         * A link then does not have to keep a stroke that nobody can see.
         */
        withoutEmptyStroke(log: WorldLog | null) {
            const { dish, plate } = past.at(-1) ?? {};
            if (!log || !plate || dish?.log?.strokes.length !== log.strokes.length - 1) return log;
            const areTreesSame = trees.placed.length === plate.props.length
                && trees.placed.every(({ cell, kind, y, isBurnt }, i) => cell === plate.props[i].cell && kind === plate.props[i].kind && y === plate.props[i].y && isBurnt === plate.props[i].isBurnt);
            const isSame = areTreesSame && LAYERS.every((name) => areSame(plate[name], ground[name]));
            return isSame ? dish.log : log;
        },

        /** Puts the last saved state back on the plate. Returns what was cooked then and whether it has to be cooked again, or null when there is nothing to undo. */
        undo(): Dish & { isCooking: boolean } | null {
            const memory = past.pop();
            if (!memory) return null;
            const { dish, waterKind, plate } = memory;
            ground.waterKind = waterKind;
            if (!plate) return { ...dish, isCooking: true };
            for (const name of LAYERS) ground[name].set(plate[name]);
            ground.under = plate.under;
            ground.dirty.fill(1);
            trees.replace(plate.props);
            return { ...dish, isCooking: false };
        },
    };
}
