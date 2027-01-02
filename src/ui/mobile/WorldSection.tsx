import type { World } from './worlds.ts';
import styles from './WorldSection.module.css';

interface Props {
    world: World;
    onOpen: (index: number) => void;
}

export function WorldSection({ world: { id, name, story, preview, renders }, onOpen }: Props) {
    return (
        <section id={id} className={styles.world} aria-label={name}>
            <header className={styles.header}>
                <img src={preview} alt="" loading="lazy" decoding="async" />
                <h2>{name}</h2>
                <p>{renders.length} {renders.length === 1 ? 'render' : 'renders'}</p>
            </header>
            <ul className={styles.strip}>
                {renders.map(({ src, number, total, description }, index) => (
                    <li key={src}>
                        <button aria-label={`Open ${name}, render ${number} of ${total}`} onClick={() => onOpen(index)}>
                            <img src={src} alt={description} loading="lazy" decoding="async" />
                        </button>
                    </li>
                ))}
            </ul>
            <details className={styles.story}>
                <summary>Read the story<span className="sr-only"> of {name}</span></summary>
                <p>{story}</p>
            </details>
        </section>
    );
}
