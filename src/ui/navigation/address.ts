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
 * Name of the place in the address of the page: `/earth`, or `/#earth` from older links.
 */
export function currentAddress() {
    return location.hash.slice(1) || location.pathname.split('/').filter(Boolean).at(-1) || '';
}

/**
 * Address of a place, together with the current search part. The first system has an empty name.
 */
export function addressOf(name: string) {
    return `/${name}${location.search}`;
}

/**
 * What a name like `earth` leads to. An unknown name leads nowhere.
 */
export function readAddress(address: string): { dialogId?: string; place?: string } {
    const name = address.toLowerCase();
    const dialogId = Object.keys(dialogAddresses).find((id) => dialogAddresses[id] === name);
    if (dialogId) return { dialogId };
    const isPlace = name === '' || name === REVIEWS || bodies.some((body) => body.id === name && !isMoon(body));
    return isPlace ? { place: name } : {};
}

/**
 * Name of the place that the camera shows. The first system has an empty one, and a moon has the one of its planet.
 */
export function placeOf({ mode, bodyId, targetIndex, solarNo }: SolarSnapshot) {
    if (mode === 'toStars' || mode === 'stars') return REVIEWS;
    if (targetIndex === 0 && solarNo === 1) return '';
    return bodies.find(({ id }) => id === bodyId)?.parent ?? bodyId ?? '';
}

/**
 * Whether the address is a link to the kitchen: `/commission?kitchen`.
 */
export function isKitchenLink() {
    const kitchen = new URLSearchParams(location.search).get('kitchen');
    return kitchen !== null && kitchen !== 'false' && readAddress(currentAddress()).dialogId === 'commissionDialog';
}

/**
 * Adds the kitchen to the address or takes it away, without a new entry in the history.
 */
export function markKitchen(isOpen: boolean) {
    const rest = location.search.slice(1).split('&').filter((part) => part && part.split('=')[0] !== 'kitchen');
    const search = (isOpen ? [...rest, 'kitchen'] : rest).join('&');
    history.replaceState(history.state, '', `${location.pathname}${search && `?${search}`}${location.hash}`);
}
