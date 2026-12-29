import { bodyInfo } from '../../config/info.js';
import { useSolar } from '../../hooks/useSolar.js';
import type { SolarScene } from '../../scene/createSolarScene.js';

export function PlanetDescription({ scene }: { scene: SolarScene }) {
    const { bodyId } = useSolar(scene);

    return <p className='inspekcja' id='informacje'>{bodyId && bodyInfo[bodyId].text}</p>;

}
