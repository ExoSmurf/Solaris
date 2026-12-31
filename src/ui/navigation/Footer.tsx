import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { openDialogWithHistory } from '../dialog/dialogHistory.ts';
import { releaseFocus } from './keyboard.ts';
import { keyHints } from './levels.ts';
import { SHORTCUTS_DIALOG } from './Shortcuts.tsx';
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
            <div className={styles.buttons}>
                <button className="link" onClick={() => openDialogWithHistory(SHORTCUTS_DIALOG)}>? Keys</button>
                <button className="link" onClick={() => scene.setLowQuality(!lowQuality)}>
                    Graphics: {lowQuality ? 'low' : 'high'}
                </button>
            </div>
        </footer>
    );
}
