import { useEffect, useState } from 'react';
import type { SolarScene } from '../scene/createSolarScene.ts';

const REFRESH_MS = 500;

/**
 * Mapped part of the followed planet, from 0 to 1. The scene changes it on every frame, so it is read only from time to time.
 */
export function useMappedPart(scene: SolarScene) {
    const [part, setPart] = useState(() => scene.mappedPart() ?? 0);

    useEffect(() => {
        const timer = setInterval(() => setPart(scene.mappedPart() ?? 0), REFRESH_MS);
        return () => clearInterval(timer);
    }, [scene]);

    return part;
}
