import { bodyInfo } from '../config/info.ts';
import { renderPlaces } from '../config/renders.ts';
import { imageUrl } from './images.ts';

/** One render from the portfolio, with its place among the renders of the same planet. */
export interface Render {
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
    const { name, images = [] } = bodyInfo[bodyId];
    return images.map((image, i) => {
        const { ratio, description } = renderPlaces[image];
        return { src: imageUrl(`${bodyId}/${image}`), planet: name, number: i + 1, total: images.length, ratio, description };
    });
}
