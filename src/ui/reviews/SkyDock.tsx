import { reviewGroups } from '../../config/reviews.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { levelOf } from '../navigation/levels.ts';
import styles from './SkyDock.module.css';

export function SkyDock({ scene }: { scene: SolarScene }) {
    const snapshot = useSolar(scene);
    const { skyIndex, isBusy, isBetweenSystems } = snapshot;
    const isStowed = isBetweenSystems || levelOf(snapshot) !== 'stars';

    return (
        <nav className={styles.dock} aria-label="Review topics" data-stowed={isStowed} inert={isStowed}>
            {reviewGroups.map(({ title, reviews }, i) => (
                <button
                    key={title}
                    className={styles.topic}
                    aria-label={`${title}, ${reviews.length} reviews`}
                    aria-current={i === skyIndex ? 'true' : undefined}
                    aria-disabled={isBusy}
                    onClick={() => scene.showStars(i)}
                >
                    {title} <span>{reviews.length}</span>
                </button>
            ))}
        </nav>
    );
}
