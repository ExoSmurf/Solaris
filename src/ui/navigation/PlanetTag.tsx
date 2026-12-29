import { bodyInfo } from '../../config/info.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { renderCount } from './levels.ts';
import styles from './PlanetTag.module.css';

export function PlanetTag({ scene }: { scene: SolarScene }) {
    const { bodyId, mode, isWarping } = useSolar(scene);
    if (mode !== 'follow' || !bodyId || isWarping) return null;

    const { name, images = [] } = bodyInfo[bodyId];

    return (
        <section className={styles.tag} aria-label={name} onContextMenu={() => scene.setFocus(true)}>
            <h2>{name}</h2>
            <p>{renderCount(bodyId)}</p>
            <button className="btn btn-main" onClick={() => scene.setFocus(true)}>
                {images.length > 0 ? 'View renders' : 'Take a closer look'}
            </button>
        </section>
    );
}
