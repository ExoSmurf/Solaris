import { useEffect, useState } from 'react';
import { issPhotos } from '../../lib/issPhotos.ts';
import type { IssPhoto } from '../../lib/issPhotos.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { isShortcut, releaseFocus } from '../navigation/keyboard.ts';
import styles from './PlanetPanel.module.css';

/** The last photos from the International Space Station, in place of the renders of Earth. */
export function StationPanel({ scene }: { scene: SolarScene }) {
    const [photos, setPhotos] = useState<IssPhoto[] | null>(null);
    const [hasFailed, setHasFailed] = useState(false);
    const [index, setIndex] = useState(0);
    const photo = photos?.[index];

    useEffect(() => {
        if (hasFailed) return;
        issPhotos().then(setPhotos, (error) => {
            console.error(error);
            setHasFailed(true);
        });
    }, [hasFailed]);

    useEffect(() => {
        const total = photos?.length;
        if (!total) return;

        function handleKey(event: KeyboardEvent) {
            const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            if (!step || isShortcut(event) || document.querySelector('dialog[open]')) return;
            event.preventDefault();
            setIndex((current) => (current + step + total!) % total!);
        }

        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [photos]);

    return (
        <>
            <svg className={styles.wire} aria-hidden="true"><path id="stationLine" /></svg>
            <section id="stationPanel" className={styles.panel} aria-label="International Space Station" onClick={releaseFocus}>
                <ol className={styles.core} aria-label="Last photos from the station" style={{ gridTemplateRows: 'repeat(3, minmax(0, 1fr))' }}>
                    {photos?.map(({ id, title, small }, i) => (
                        <li key={id}>
                            <button
                                aria-label={title}
                                aria-current={i === index ? 'true' : undefined}
                                style={{ backgroundImage: `url("${small}")` }}
                                onClick={() => setIndex(i)}
                            />
                        </li>
                    ))}
                </ol>
                <div className={styles.main}>
                    {photo ? (
                        <a
                            className={`${styles.photo} ${styles.link}`}
                            href={photo.page}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Open the photo at NASA: ${photo.title}`}
                            style={{ backgroundImage: `url("${photo.medium}"), url("${photo.small}")` }}
                        >
                            <span>{photo.day}</span>
                        </a>
                    ) : (
                        <div className={styles.signal} role="status">
                            <p>{hasFailed ? 'No signal from the station.' : 'Receiving photos from the station...'}</p>
                            {hasFailed && <button className="btn" onClick={() => setHasFailed(false)}>Try again</button>}
                        </div>
                    )}
                    <div className={styles.name}>
                        <h2>ISS</h2>
                        <span>Real photos by NASA</span>
                    </div>
                    {photo && (
                        <div>
                            <p>{photo.title}</p>
                            <p className={styles.lead}>{photo.text}</p>
                        </div>
                    )}
                    <div className={styles.actions}>
                        <button className="btn btn-main" onClick={() => scene.showVisitor(false)}>Back to Earth</button>
                        {photo && <a className="btn" href={photo.page} target="_blank" rel="noreferrer">Open at NASA</a>}
                    </div>
                </div>
            </section>
        </>
    );
}
