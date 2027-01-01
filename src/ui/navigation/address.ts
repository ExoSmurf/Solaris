import { bodyInfo } from '../../config/info.ts';
import { isMoon, solarSystems, systems } from '../../config/systems.ts';
import type { SolarSnapshot } from '../../scene/createSolarScene.ts';

/** Address of the sky with reviews. */
const REVIEWS = 'reviews';
const bodies = Object.values(systems).flatMap((system) => system.bodies);

/**
 * The planet with this visitor: `iss` flies around Earth.
 */
export function hostOf(place: string) {
    return bodies.find(({ visitor }) => visitor?.model === place);
}

/** Dialogs that have their own address. */
export const dialogAddresses: Record<string, string> = {
    galleryDialog: 'gallery',
    commissionDialog: 'commission',
};

/**
 * What the address of the page names: `earth`, or `earth/tropical-archipelago` for a render. Older links have it after `#`.
 */
export function currentAddress() {
    return (location.hash.slice(1) || location.pathname).split('/').filter(Boolean).join('/');
}

/**
 * Address of a place, together with the current search part. The first system has an empty name.
 */
export function addressOf(name: string) {
    return `/${name}${location.search}`;
}

/**
 * What a name like `earth` or `earth/tropical-archipelago` leads to; `render` is the index among the renders of the planet.
 * An unknown name leads nowhere, and an unknown render only to its planet.
 */
export function readAddress(address: string): { dialogId?: string; place?: string; render?: number } {
    const [name, image] = address.toLowerCase().split('/');
    const dialogId = Object.keys(dialogAddresses).find((id) => dialogAddresses[id] === name);
    if (dialogId) return { dialogId };
    const isPlace = name === '' || name === REVIEWS || hostOf(name) || bodies.some((body) => body.id === name && !isMoon(body));
    if (!isPlace) return {};
    const render = bodyInfo[name]?.images?.indexOf(image) ?? -1;
    return render < 0 ? { place: name } : { place: name, render };
}

/**
 * Name of the place that the page shows. The first system has an empty one, and a moon has the one of its planet.
 */
export function placeOf({ mode, bodyId, targetIndex, solarNo, isVisitorShown }: SolarSnapshot) {
    if (mode === 'toStars' || mode === 'stars') return REVIEWS;
    if (targetIndex === 0 && solarNo === 1) return '';
    const body = bodies.find(({ id }) => id === bodyId);
    return (isVisitorShown && body?.visitor?.model) || (body?.parent ?? bodyId ?? '');
}

/**
 * Name of the whole system that the camera is in. Back from its planets and from the reviews leads there.
 */
export const homeOf = ({ solarNo }: Pick<SolarSnapshot, 'solarNo'>) => (solarNo === 1 ? '' : solarSystems[solarNo].bodies[0].id);

/**
 * Code of the cooked world to which the address leads: `/world/<code>`. Null when it leads somewhere else.
 */
export function linkedWorldCode() {
    return currentAddress().match(/^world\/([\w-]+)$/)?.[1] ?? null;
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
