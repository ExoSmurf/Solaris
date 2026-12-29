import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import styles from './Footer.module.css';

export function Footer({ scene }: { scene: SolarScene }) {
    const { lowQuality } = useSolar(scene);

    return (
        <footer className={styles.footer}>
            <p>Not an official Minecraft product.</p>
            <p className={styles.keys}>
                <kbd>&lt;</kbd> <kbd>&gt;</kbd> next world <kbd>Enter</kbd> renders <kbd>Esc</kbd> back
            </p>
            <button className="link" onClick={() => scene.setLowQuality(!lowQuality)}>
                Graphics: {lowQuality ? 'low' : 'high'}
            </button>
        </footer>
    );
}
