import { useSyncExternalStore } from 'react';
import type { SolarScene } from '../scene/createSolarScene.ts';

/**
 * Aktualny stan sceny 3D. Komponent renderuje się ponownie tylko wtedy, gdy stan się zmieni.
 */
export function useSolar(scene: SolarScene) {
    return useSyncExternalStore(scene.subscribe, scene.getSnapshot);
}
