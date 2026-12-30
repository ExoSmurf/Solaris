import { useEffect, useRef, useState } from 'react';
import { discord } from '../../config/commission.ts';
import { reviewGroups } from '../../config/reviews.ts';
import { useSolar } from '../../hooks/useSolar.ts';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { openDialogWithHistory } from '../dialog/dialogHistory.ts';
import { isShortcut } from '../navigation/keyboard.ts';
import styles from './ReviewSky.module.css';

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

interface Props {
    scene: SolarScene;
    group: number;
    index: number;
    onChoose: (group: number, index: number) => void;
}

function Reviews({ scene, group, index, onChoose }: Props) {
    const sky = useRef<HTMLDivElement>(null);
    const { reviews } = reviewGroups[group];
    const { quote, author, year } = reviews[index];

    function move(step: number) {
        if (reviews[index + step]) {
            onChoose(group, index + step);
            return;
        }
        const next = (group + step + reviewGroups.length) % reviewGroups.length;
        onChoose(next, step > 0 ? 0 : reviewGroups[next].reviews.length - 1);
    }

    useEffect(() => {
        function handleKey(event: KeyboardEvent) {
            const step = STEPS[event.key];
            if (!step || isShortcut(event) || document.querySelector('dialog[open]')) return;
            move(step);
        }

        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    });

    useEffect(() => {
        scene.showReview(index);
        if (sky.current?.contains(document.activeElement)) {
            sky.current.querySelector<HTMLElement>('[aria-current]')?.focus();
        }
    }, [scene, index]);

    return (
        <section aria-label="Selected reviews">
            <div ref={sky} id="reviewStars" className={styles.stars}>
                {reviews.map((review, i) => (
                    <button
                        key={review.author}
                        aria-label={`Review by ${review.author}`}
                        aria-current={i === index ? 'true' : undefined}
                        onClick={() => onChoose(group, i)}
                    />
                ))}
            </div>

            <div className={styles.review}>
                <h2>Selected reviews</h2>
                <div aria-live="polite">
                    <figure key={index}>
                        <blockquote>{quote}</blockquote>
                        <figcaption>{author} <span>{year}, Discord</span></figcaption>
                    </figure>
                </div>
                <div className={styles.actions}>
                    <button className="btn" onClick={() => move(-1)}>Previous</button>
                    <button className="btn" onClick={() => move(1)}>Next</button>
                    <button className="btn btn-main" onClick={() => openDialogWithHistory('commissionDialog')}>Commission a world</button>
                </div>
                <a className="link" href={discord.server} target="_blank" rel="noreferrer">All reviews on Discord</a>
            </div>
        </section>
    );
}

export function ReviewSky({ scene }: { scene: SolarScene }) {
    const { mode, isWarping, skyIndex } = useSolar(scene);
    const [chosen, setChosen] = useState({ group: 0, index: 0 });
    if (mode !== 'stars' || isWarping) return null;

    function choose(group: number, index: number) {
        setChosen({ group, index });
        if (group !== skyIndex) scene.showStars(group);
    }

    return <Reviews scene={scene} group={skyIndex} index={chosen.group === skyIndex ? chosen.index : 0} onChoose={choose} />;
}
