import { cooking } from '../../config/kitchen.ts';
import type { AdaptedRecipe } from './cook.ts';
import type { Ground } from './ground.ts';
import type { Prop, Props } from './props.ts';

/** What was cooked at that moment. */
interface Dish {
    shape: number;
    recipe: AdaptedRecipe['recipe'] | null;
}

type Memory = Dish & Pick<Ground, 'height' | 'water' | 'block' | 'stream' | 'next' | 'waterKind' | 'under'> & { props: Prop[] };

/**
 * Remembers the plate from before the last strokes and recipes, so they can be undone.
 */
export function createHistory(ground: Ground, props: Props) {
    const past: Memory[] = [];

    return {
        get isEmpty() { return past.length === 0; },

        /** Saves the plate as it is now, with trees already on the ground. The oldest state is forgotten when there are too many. */
        remember(dish: Dish) {
            const { height, water, block, stream, next, waterKind, under } = ground;
            past.push({
                ...dish, waterKind, under,
                height: height.slice(), water: water.slice(), block: block.slice(), stream: stream.slice(), next: next.slice(),
                props: props.placed.map((prop) => ({ ...prop, fall: 0, speed: 0 })),
            });
            if (past.length > cooking.maxUndo) past.shift();
        },

        /** Puts the last saved state back on the plate. Returns what was cooked then, or null when there is nothing to undo. */
        undo(): Dish | null {
            const memory = past.pop();
            if (!memory) return null;
            for (const name of ['height', 'water', 'block', 'stream', 'next'] as const) ground[name].set(memory[name]);
            ground.waterKind = memory.waterKind;
            ground.under = memory.under;
            ground.dirty.fill(1);
            props.replace(memory.props);
            return memory;
        },
    };
}
