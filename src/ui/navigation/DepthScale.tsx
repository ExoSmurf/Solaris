import { bodyInfo } from '../../config/info.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { releaseFocus } from './keyboard.ts';
import { levelOf, renderCount, visibleBodies } from './levels.ts';
import styles from './DepthScale.module.css';

export function DepthScale({ scene }: { scene: SolarScene }) {
    const snapshot = useSolar(scene);
    const { bodyId, isBusy, solarNo } = snapshot;
    const current = levelOf(snapshot);
    const hasPlanet = (current === 'planet' || current === 'renders') && bodyId !== null;

    const isUnexplored = hasPlanet && !bodyInfo[bodyId].images?.length;

    function goToPlanet() {
        if (current === 'renders') scene.setFocus(false);
        if (!hasPlanet) scene.next();
    }

    const levels = [
        { id: 'stars', label: 'Stars', detail: 'Reviews', go: () => scene.showStars() },
        { id: 'system', label: 'System', detail: `${visibleBodies(solarNo).length - 1} worlds`, go: () => scene.showOverview() },
        { id: 'planet', label: 'Planet', detail: hasPlanet ? bodyInfo[bodyId].name : 'Next world', go: goToPlanet },
        { id: 'renders', label: isUnexplored ? 'Close up' : 'Renders', detail: hasPlanet ? renderCount(bodyId) : '', go: () => scene.setFocus(true) },
    ];

    return (
        <nav className={styles.scale} aria-label="Zoom level" onClick={releaseFocus}>
            <ol>
                {levels.map(({ id, label, detail, go }) => (
                    <li key={id}>
                        <button
                            aria-current={id === current ? 'step' : undefined}
                            aria-disabled={isBusy}
                            disabled={id === 'renders' && !hasPlanet}
                            onClick={go}
                        >
                            {label}
                            <span>{detail}</span>
                        </button>
                    </li>
                ))}
            </ol>
        </nav>
    );
}
