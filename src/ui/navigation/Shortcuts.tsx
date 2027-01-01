import { useEffect } from 'react';
import { Dialog } from '../dialog/Dialog.tsx';
import { closeTopDialog, hasOpenDialog, openDialogWithHistory } from '../dialog/dialogHistory.ts';
import { isShortcut } from './keyboard.ts';
import styles from './Shortcuts.module.css';

export const SHORTCUTS_DIALOG = 'shortcutsDialog';

const groups = [
    {
        title: 'Flying',
        keys: [
            { keys: ['Left', 'Right'], action: 'Next world or review' },
            { keys: ['Enter'], action: 'Closer, then full size' },
            { keys: ['Up', 'Down'], action: 'Next render of the planet' },
            { keys: ['Esc'], action: 'Back or close' },
            { keys: ['Ctrl', 'P'], action: 'Print this world as a paper cube' },
        ],
    },
    {
        title: 'Kitchen',
        keys: [
            { keys: ['Mouse'], action: 'Pour: hold it over the plate' },
            { keys: ['[', ']'], action: 'Smaller or bigger brush' },
            { keys: ['Ctrl', 'Z'], action: 'Undo' },
        ],
    },
];

/** Window with all the keys. The `?` key opens it, when no other window is open. */
export function Shortcuts() {
    useEffect(() => {
        function handleKey(event: KeyboardEvent) {
            if (event.key === '?' && !isShortcut(event) && !hasOpenDialog()) openDialogWithHistory(SHORTCUTS_DIALOG);
        }

        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, []);

    return (
        <Dialog id={SHORTCUTS_DIALOG} label="Keyboard shortcuts" className={styles.dialog}>
            <header>
                <h2>Keyboard</h2>
                <button className="btn" onClick={closeTopDialog}>Close</button>
            </header>
            {groups.map(({ title, keys }) => (
                <section key={title}>
                    <h3>{title}</h3>
                    <dl>
                        {keys.map((row) => (
                            <div key={row.action}>
                                <dt>{row.keys.map((key) => <kbd key={key}>{key}</kbd>)}</dt>
                                <dd>{row.action}</dd>
                            </div>
                        ))}
                    </dl>
                </section>
            ))}
        </Dialog>
    );
}
