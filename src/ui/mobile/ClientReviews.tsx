import { discord } from '../../config/commission.ts';
import { reviewGroups, reviews } from '../../config/reviews.ts';
import type { Review } from '../../config/reviews.ts';
import { Dialog } from '../dialog/Dialog.tsx';
import { closeTopDialog, openDialogWithHistory } from '../dialog/dialogHistory.ts';
import styles from './ClientReviews.module.css';

const DIALOG_ID = 'reviewsDialog';
const SHOWN_ON_PAGE = 3;

function ReviewList({ list }: { list: Review[] }) {
    return (
        <ul className={styles.list}>
            {list.map(({ quote, author, year }) => (
                <li key={author}>
                    <blockquote>{quote}</blockquote>
                    <p>{author}, {year}</p>
                </li>
            ))}
        </ul>
    );
}

export function ClientReviews() {
    return (
        <section id="reviews" className={styles.section} aria-labelledby="reviewsTitle">
            <h2 id="reviewsTitle">What clients say</h2>
            <p className={styles.source}>Copied from Discord, word for word.</p>
            <ReviewList list={reviews.slice(0, SHOWN_ON_PAGE)} />
            <button className="btn" onClick={() => openDialogWithHistory(DIALOG_ID)}>More reviews</button>

            <Dialog id={DIALOG_ID} label="Selected reviews" className={styles.dialog}>
                <header className={styles.header}>
                    <h2>Selected reviews</h2>
                    <button className="btn" onClick={closeTopDialog}>Close</button>
                </header>
                <div className={styles.groups} tabIndex={0} role="group" aria-label="Reviews by topic">
                    {reviewGroups.map(({ title, reviews: list }) => (
                        <section key={title} aria-label={title}>
                            <h3>{title}</h3>
                            <ReviewList list={list} />
                        </section>
                    ))}
                    <a className="btn" href={discord.server} target="_blank" rel="noreferrer">All reviews on Discord</a>
                </div>
            </Dialog>
        </section>
    );
}
