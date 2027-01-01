import type { Ref } from 'react';
import { closeTopDialog, openDialogWithHistory, swapTopDialog } from '../dialog/dialogHistory.ts';
import styles from './TopBar.module.css';

interface Props {
    /** How many renders the client has chosen for the brief. */
    referenceCount: number;
    onReviews: () => void;
    commissionButton?: Ref<HTMLButtonElement>;
    isOverDialog?: boolean;
}

/**
 * Name of the page and the main buttons. An open dialog blocks everything behind it, so the commission window, which leaves this bar
 * uncovered, puts its own copy of the buttons over it.
 */
export function TopBar({ referenceCount, onReviews, commissionButton, isOverDialog = false }: Props) {
    return (
        <header className={isOverDialog ? `${styles.bar} ${styles.over}` : styles.bar}>
            <div>
                <h1>SOLARIS</h1>
                <p>Exo - Minecraft terrain &amp; renders</p>
            </div>
            <nav aria-label="Main">
                <button className="btn" onClick={onReviews}>Reviews</button>
                <button className="btn" onClick={() => (isOverDialog ? swapTopDialog : openDialogWithHistory)('galleryDialog')}>Gallery</button>
                <button ref={commissionButton} className={`btn ${styles.commission}`} onClick={() => (isOverDialog ? closeTopDialog() : openDialogWithHistory('commissionDialog'))}>
                    Commission
                    {referenceCount > 0 && <span key={referenceCount} className={styles.count}>{referenceCount}<span className="sr-only"> chosen</span></span>}
                </button>
            </nav>
        </header>
    );
}
