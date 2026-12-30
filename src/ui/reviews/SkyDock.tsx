import { reviewGroups } from '../../config/reviews.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import styles from './SkyDock.module.css';

export function SkyDock({ scene }: { scene: SolarScene }) {
    const { mode, skyIndex, isBusy, isWarping } = useSolar(scene);
    const isStowed = mode !== 'stars' || isWarping;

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
