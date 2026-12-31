import type { CookedWorld } from '../scene/kitchen/createKitchen.ts';

/** World from the kitchen that the client wants to order, with an address of its picture. */
export interface OrderedWorld extends CookedWorld {
    url: string;
}

/**
 * Lines about the cooked world for the brief.
 */
export function describeWorld({ name, shape, blocks }: OrderedWorld) {
    return `My sketch: ${name}\nShape: ${shape}${blocks && `\nMain blocks: ${blocks}`}`;
}

/**
 * Name of the file with the picture.
 */
export function fileName(name: string) {
    return `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.png`;
}
