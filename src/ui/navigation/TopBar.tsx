import { openDialogWithHistory } from '../dialog/dialogHistory.ts';
import styles from './TopBar.module.css';

export function TopBar() {
    return (
        <header className={styles.bar}>
            <div>
                <h1>SOLARIS</h1>
                <p>Exo - Minecraft terrain &amp; renders</p>
            </div>
            <nav aria-label="Main">
                <button className="btn" onClick={() => openDialogWithHistory('masterGalleryDialog')}>Gallery</button>
                <button className={`btn ${styles.commission}`} onClick={() => openDialogWithHistory('commissionDialog')}>Commission</button>
            </nav>
        </header>
    );
}
