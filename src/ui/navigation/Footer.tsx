import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { releaseFocus } from './keyboard.ts';
import { keyHints } from './levels.ts';
import styles from './Footer.module.css';

export function Footer({ scene }: { scene: SolarScene }) {
    const snapshot = useSolar(scene);
    const { lowQuality } = snapshot;

    return (
        <footer className={styles.footer} onClick={releaseFocus}>
            <p>Not an official Minecraft product.</p>
            <p className={styles.keys}>
                {keyHints(snapshot).map(({ keys, action }) => (
                    <span key={action}>{keys.map((key) => <kbd key={key}>{key}</kbd>)} {action}</span>
                ))}
            </p>
            <button className="link" onClick={() => scene.setLowQuality(!lowQuality)}>
                Graphics: {lowQuality ? 'low' : 'high'}
            </button>
        </footer>
    );
}
