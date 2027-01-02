import { useState } from 'react';
import type { Review } from '../../config/reviews.ts';
import styles from './ReviewStrip.module.css';

/** One client review at a time, turning like a strip that can be paused. */
export function ReviewStrip({ reviews }: { reviews: Review[] }) {
    const [index, setIndex] = useState(0);
    const [isPaused, setIsPaused] = useState(false);
    if (reviews.length === 0) return null;

    const { quote, author, year } = reviews[index];

    return (
        <button
            className={styles.strip}
            aria-label={`Client review: ${quote} ${author}, ${year}. Pause`}
            aria-pressed={isPaused}
            onClick={() => setIsPaused(!isPaused)}
        >
            <span key={index} className={styles.review} onAnimationEnd={() => setIndex((index + 1) % reviews.length)}>
                <span>{quote}</span>
                <span className={styles.author}>{author}, {year}</span>
            </span>
            {isPaused && <span className={styles.paused}>Paused</span>}
        </button>
    );
}
