import { closeTopDialog, openDialogWithHistory, swapTopDialog } from '../dialog/dialogHistory.ts';
import styles from './TopBar.module.css';

/**
 * Name of the page and the main buttons. An open dialog blocks everything behind it, so the commission window, which leaves this bar
 * uncovered, puts its own copy of the buttons over it.
 */
export function TopBar({ isOverDialog = false }: { isOverDialog?: boolean }) {
    return (
        <header className={isOverDialog ? `${styles.bar} ${styles.over}` : styles.bar}>
            <div>
                <h1>SOLARIS</h1>
                <p>Exo - Minecraft terrain &amp; renders</p>
            </div>
            <nav aria-label="Main">
                <button className="btn" onClick={() => (isOverDialog ? swapTopDialog : openDialogWithHistory)('galleryDialog')}>Gallery</button>
                <button className={`btn ${styles.commission}`} onClick={() => (isOverDialog ? closeTopDialog() : openDialogWithHistory('commissionDialog'))}>Commission</button>
            </nav>
        </header>
    );
}
