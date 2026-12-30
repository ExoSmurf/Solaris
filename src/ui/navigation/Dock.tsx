import { bodyInfo } from '../../config/info.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import { previewUrl } from '../../lib/images.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { releaseFocus } from './keyboard.ts';
import { levelOf, renderCount, visibleBodies } from './levels.ts';
import styles from './Dock.module.css';

export function Dock({ scene }: { scene: SolarScene }) {
    const snapshot = useSolar(scene);
    const { solarNo, targetIndex, isBusy, isBetweenSystems } = snapshot;
    const isStowed = isBetweenSystems || levelOf(snapshot) === 'stars';

    return (
        <nav className={styles.dock} aria-label="Worlds" data-stowed={isStowed} inert={isStowed} onClick={releaseFocus}>
            {visibleBodies(solarNo).map(({ id, index }) => {
                const { name, images = [] } = bodyInfo[id];
                const isCenter = index === 0;
                const kind = isCenter ? styles.center : images.length === 0 && styles.unmapped;

                return (
                    <button
                        key={id}
                        className={`${styles.world} ${kind || ''}`}
                        aria-label={isCenter ? `${name}, whole system` : `${name}, ${renderCount(id).toLowerCase()}`}
                        aria-current={index === targetIndex ? 'true' : undefined}
                        aria-disabled={isBusy}
                        onClick={() => scene.select(index, { fast: true })}
                    >
                        <img src={previewUrl(id)} alt="" draggable={false} />
                        <span>{name}</span>
                        {!isCenter && <span className={styles.count}>{images.length || ''}</span>}
                    </button>
                );
            })}
            <button className={`btn ${styles.other}`} aria-disabled={isBusy} onClick={() => scene.nextSolar()}>
                {solarNo === 1 ? 'Black hole' : 'Sun'}<br />system
            </button>
        </nav>
    );
}
