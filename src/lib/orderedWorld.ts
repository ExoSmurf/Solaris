import type { CookedWorld } from '../scene/kitchen/createKitchen.ts';

/** World from the kitchen that the client wants to order, with an address of its picture. */
export interface OrderedWorld extends CookedWorld {
    url: string;
}

/**
 * Address that opens the world with this code in the kitchen.
 */
export const worldUrl = (code: string) => new URL(`/world/${code}`, location.origin).href;

/** Letters of the code that are seen in a shortened link. */
const SEEN = 8;

/** Link that is seen in the brief. A long code would fill the whole field. */
const seenLink = (code: string) => (code.length > SEEN ? `${location.host}/world/${code.slice(0, SEEN)}...` : worldUrl(code));

/**
 * The part of the brief from `start` to `end`, ready to paste on Discord: the shortened link gets its full address,
 * and Discord still shows only the short one. A link that is selected only in part is copied whole, because a piece of it leads nowhere.
 */
export function briefToCopy(brief: string, world: OrderedWorld | null, start = 0, end = brief.length) {
    const link = world ? seenLink(world.link.code) : '';
    const at = link.endsWith('...') ? brief.indexOf(link) : -1;
    if (!world || at < 0 || end <= at || start >= at + link.length) return brief.slice(start, end);
    return `${brief.slice(start, at)}[${link}](${worldUrl(world.link.code)})${brief.slice(at + link.length, end)}`;
}

/**
 * Lines about the cooked world for the brief.
 */
export function describeWorld({ name, shape, blocks, link }: OrderedWorld) {
    return `My sketch: ${name}\nShape: ${shape}${blocks && `\nMain blocks: ${blocks}`}\n${link.isExact ? 'In 3D' : 'In 3D, simplified'}: ${seenLink(link.code)}`;
}

/**
 * Name of the file with the picture.
 */
export function fileName(name: string) {
    return `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.png`;
}
