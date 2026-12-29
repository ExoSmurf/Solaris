import { bodyInfo } from '../../config/info.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';

export function PlanetDescription({ scene }: { scene: SolarScene }) {
    const { bodyId } = useSolar(scene);

    return <p className='inspekcja' id='informacje'>{bodyId && bodyInfo[bodyId].text}</p>;

}
