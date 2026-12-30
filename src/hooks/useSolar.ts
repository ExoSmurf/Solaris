import { useSyncExternalStore } from 'react';
import type { SolarScene } from '../scene/createSolarScene.ts';

/**
 * Current state of the 3D scene. The component renders again only when the state changes.
 */
export function useSolar(scene: SolarScene) {
    return useSyncExternalStore(scene.subscribe, scene.getSnapshot);
}
