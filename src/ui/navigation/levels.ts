import { bodyInfo } from '../../config/info.ts';
import { isMoon, solarSystems } from '../../config/systems.ts';
import type { SolarNo } from '../../config/systems.ts';
import type { SolarSnapshot } from '../../scene/createSolarScene.ts';

export type Level = 'stars' | 'system' | 'planet' | 'renders';

const STARS_MODES = ['toStars', 'stars'];
const CLOSE_MODES = ['focusLock', 'focusHold', 'focusZoom', 'focused'];

/**
 * How deep the camera is: the sky above the system, the whole system, one planet, or its renders.
 */
export function levelOf({ mode, targetIndex }: Pick<SolarSnapshot, 'mode' | 'targetIndex'>): Level {
    if (STARS_MODES.includes(mode)) return 'stars';
    if (targetIndex === 0) return 'system';
    return CLOSE_MODES.includes(mode) ? 'renders' : 'planet';
}

/**
 * Number of renders as text, e.g. "1 render".
 */
export function renderCount(bodyId: string) {
    const count = bodyInfo[bodyId].images?.length ?? 0;
    if (count === 0) return 'No renders yet';
    return count === 1 ? '1 render' : `${count} renders`;
}

/**
 * Bodies the user can fly to, with their index in the scene. The first one is the center of the system.
 */
export function visibleBodies(solarNo: SolarNo) {
    return solarSystems[solarNo].bodies
        .map((body, index) => ({ id: body.id, index, isMoon: isMoon(body) }))
        .filter((body) => !body.isMoon);
}
