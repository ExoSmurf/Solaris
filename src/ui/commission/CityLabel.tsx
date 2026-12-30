import { worldSteps } from '../../config/commission.ts';
import styles from './CityLabel.module.css';

/** What the city shows now, and a line from the world of the client to the window. The scene moves it by `--x`, `--y` and `--shown`. */
export function CityLabel({ step }: { step: number }) {
    const { title, text } = worldSteps[step];

    return (
        <div id="cityLabel" className={styles.label} aria-hidden="true">
            <span className={styles.spot} />
            <span className={styles.wire} />
            <p key={step} className={styles.caption}>{title}<br /><span>{text}</span></p>
        </div>
    );
}
