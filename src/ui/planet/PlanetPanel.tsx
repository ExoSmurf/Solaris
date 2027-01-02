import { useEffect } from 'react';
import { bodyInfo } from '../../config/info.ts';
import { solarSystems } from '../../config/systems.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import { preloadImages } from '../../lib/images.ts';
import { rendersOf } from '../../lib/renders.ts';
import type { Render } from '../../lib/renders.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { RendersPanel } from './RendersPanel.tsx';
import { UnmappedPanel } from './UnmappedPanel.tsx';
import styles from './PlanetPanel.module.css';

const bodies = Object.values(solarSystems).flatMap((system) => system.bodies);

interface Props {
    scene: SolarScene;
    references: Render[];
    onLike: (render: Render) => void;
    onCommission: () => void;
    onVisit: (place: string) => void;
    /** Opens the kitchen. Missing when the city is not ready. */
    onCook?: () => void;
}

export function PlanetPanel({ scene, onVisit, onCook, ...likes }: Props) {
    const { bodyId, mode, isVisitorShown } = useSolar(scene);
    const visitor = bodies.find(({ id }) => id === bodyId)?.visitor?.model;

    useEffect(() => {
        if (mode === 'focusLock' && bodyId) preloadImages(rendersOf(bodyId).map(({ src }) => src));
    }, [mode, bodyId]);

    if (mode !== 'focused' || !bodyId) return null;

    const spot = visitor && (
        <button
            id="stationSpot"
            className={`${styles.stationSpot} ${styles.visitorSpot}`}
            aria-label="International Space Station"
            aria-pressed={isVisitorShown}
            onClick={() => onVisit(visitor)}
            onContextMenu={() => scene.setFocus(false)}
        />
    );

    const planet = bodyInfo[bodyId];
    const renders = rendersOf(bodyId);
    if (renders.length === 0) return <UnmappedPanel scene={scene} planet={planet} bodyId={bodyId} onCook={onCook} />;
    return (
        <>
            {spot}
            <RendersPanel scene={scene} bodyId={bodyId} planet={planet} renders={renders} isStationShown={isVisitorShown} {...likes} />
        </>
    );
}
