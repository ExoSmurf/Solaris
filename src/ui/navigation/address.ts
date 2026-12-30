import { isMoon, systems } from '../../config/systems.ts';
import type { SolarSnapshot } from '../../scene/createSolarScene.ts';

/** Address of the sky with reviews. */
const REVIEWS = 'reviews';
const bodies = Object.values(systems).flatMap((system) => system.bodies);

/** Dialogs that have their own address. */
export const dialogAddresses: Record<string, string> = {
    galleryDialog: 'gallery',
    commissionDialog: 'commission',
};

/**
 * What an address like `#earth` leads to. An unknown address leads nowhere.
 */
export function readAddress(hash: string): { dialogId?: string; place?: string } {
    const name = hash.replace('#', '').toLowerCase();
    const dialogId = Object.keys(dialogAddresses).find((id) => dialogAddresses[id] === name);
    if (dialogId) return { dialogId };
    const isPlace = name === '' || name === REVIEWS || bodies.some((body) => body.id === name && !isMoon(body));
    return isPlace ? { place: name } : {};
}

/**
 * Address of the place that the camera shows. The first system has an empty one.
 */
export function placeOf({ mode, bodyId, targetIndex, solarNo }: SolarSnapshot) {
    if (mode === 'toStars' || mode === 'stars') return REVIEWS;
    if (targetIndex === 0 && solarNo === 1) return '';
    return bodyId ?? '';
}
