import { bodyInfo } from '../config/info.ts';
import { imageUrl } from './images.ts';

/** One render from the portfolio, with its place among the renders of the same planet. */
export interface Render {
    src: string;
    planet: string;
    number: number;
    total: number;
}

/**
 * Renders of one planet, in the order from config/info.ts.
 */
export function rendersOf(bodyId: string): Render[] {
    const { name, images = [] } = bodyInfo[bodyId];
    return images.map((image, i) => ({ src: imageUrl(image), planet: name, number: i + 1, total: images.length }));
}

export const allRenders = Object.keys(bodyInfo).flatMap(rendersOf);
