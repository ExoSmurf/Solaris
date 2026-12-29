import { useSolar } from '../../hooks/useSolar.ts';
import { SolarScene } from '../../scene/createSolarScene.ts';

export function NavButtons({ scene }: { scene: SolarScene }) {
    const { isBusy } = useSolar(scene);

    return (
        <>
            <button id='next' disabled={isBusy} onClick={() => scene.next()}>Next</button><br />
            <button id='solar' disabled={isBusy} onClick={() => scene.showOverview()}>Solar View</button><br />
            <button id='nextSolar' onClick={() => scene.nextSolar()}>Next Solar System</button>
        </>
    );
}