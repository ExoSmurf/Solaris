import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { levelOf } from './levels.ts';
import styles from './Footer.module.css';

export function Footer({ scene }: { scene: SolarScene }) {
    const snapshot = useSolar(scene);
    const { lowQuality } = snapshot;
    const isAtStars = levelOf(snapshot) === 'stars';

    return (
        <footer className={styles.footer}>
            <p>Not an official Minecraft product.</p>
            <p className={styles.keys}>
                <kbd>&lt;</kbd> <kbd>&gt;</kbd> next {isAtStars ? 'review' : 'world'}
                {!isAtStars && <> <kbd>Enter</kbd> renders</>} <kbd>Esc</kbd> back
            </p>
            <button className="link" onClick={() => scene.setLowQuality(!lowQuality)}>
                Graphics: {lowQuality ? 'low' : 'high'}
            </button>
        </footer>
    );
}
