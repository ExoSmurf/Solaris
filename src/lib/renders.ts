import { bodyInfo } from '../config/info.ts';
import { renderPlaces } from '../config/renders.ts';
import { imageUrl } from './images.ts';

/** One render from the portfolio, with its place among the renders of the same planet. */
export interface Render {
    /** Address without the first slash: `planet-id/file-name`. */
    address: string;
    src: string;
    planet: string;
    number: number;
    total: number;
    /** Width divided by height. */
    ratio: number;
    description: string;
}

/**
 * Renders of one planet, in the order from config/info.ts.
 */
export function rendersOf(bodyId: string): Render[] {
    const { name, images = [] } = bodyInfo[bodyId] ?? {};
    return images.map((image, i) => {
        const { ratio, description } = renderPlaces[image];
        const address = `${bodyId}/${image}`;
        return { address, src: imageUrl(address), planet: name, number: i + 1, total: images.length, ratio, description };
    });
}

/**
 * Renders of all planets.
 */
export const allRenders = () => Object.keys(bodyInfo).flatMap(rendersOf);

/**
 * Render that has this address, or undefined when there is none any more.
 */
export const renderAt = (address: string) => rendersOf(address.split('/')[0]).find((render) => render.address === address);

/**
 * Name of a render in the brief.
 */
export const renderName = ({ planet, number, total }: Render) => `${planet}, render ${number} of ${total}`;

/**
 * The list with this render at the end, or the same list when it is already there.
 */
export function addRender(list: Render[], render: Render) {
    return list.some(({ src }) => src === render.src) ? list : [...list, render];
}

/**
 * The list without this render.
 */
export const removeRender = (list: Render[], render: Render) => list.filter(({ src }) => src !== render.src);
